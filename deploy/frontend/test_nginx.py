#!/usr/bin/env python3
"""Exercise the shipped frontend server on an isolated high loopback port."""
import argparse
import contextlib
import pathlib
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request


class PreviewNginx(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory(prefix="dao-frontend-nginx-")
        cls.addClassCleanup(cls.directory.cleanup)
        cls.base = pathlib.Path(cls.directory.name)
        cls.base.chmod(0o755)
        release = cls.base / "release"
        (release / "assets").mkdir(parents=True)
        (release / ".git").mkdir()
        (cls.base / "logs").mkdir()
        for directory in (release, release / "assets", release / ".git"):
            directory.chmod(0o755)
        for name, body in {
            "index.html": "<!doctype html><title>preview fixture</title>",
            "runtime-config.js": 'globalThis.__DAO_PUBLIC_CONFIG__=Object.freeze({"VITE_DATA_SOURCE":"fixture"});\n',
            "assets/app-Ab12Cd34.js": "console.log('fixture');\n",
            "assets/app-Ab12Cd34.css": "body {color: black}\n",
            ".env": "must-not-leak",
            ".git/config": "must-not-leak",
            "state.json": '{"private":"must-not-leak"}',
        }.items():
            (release / name).write_text(body, encoding="utf-8")
            (release / name).chmod(0o644)
        (cls.base / "current").symlink_to(release, target_is_directory=True)
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            cls.port = listener.getsockname()[1]
        server = pathlib.Path(__file__).with_name("nginx.conf").read_text(encoding="utf-8")
        server = server.replace("listen 127.0.0.1:80;", f"listen 127.0.0.1:{cls.port};")
        server = server.replace("    listen [::1]:80;\n", "")
        server = server.replace("root /opt/dao-frontend/current;", f"root {cls.base}/current;")
        cls.config = cls.base / "nginx.conf"
        cls.config.write_text(
            f"pid {cls.base}/nginx.pid;\nerror_log stderr;\nevents {{ worker_connections 32; }}\n"
            f"http {{ include {MIME_TYPES}; access_log off;\n"
            "client_body_temp_path body; proxy_temp_path proxy; fastcgi_temp_path fastcgi;\n"
            "uwsgi_temp_path uwsgi; scgi_temp_path scgi;\n"
            f"{server}\n}}\n", encoding="utf-8")
        subprocess.run([NGINX, "-t", "-p", str(cls.base), "-c", str(cls.config)], check=True,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        cls.log = (cls.base / "stderr.log").open("wb")
        cls.process = subprocess.Popen(
            [NGINX, "-p", str(cls.base), "-c", str(cls.config), "-g", "daemon off; master_process off;"],
            stdout=subprocess.DEVNULL, stderr=cls.log)
        cls.addClassCleanup(cls.cleanup_server)
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            if cls.process.poll() is not None:
                raise RuntimeError((cls.base / "stderr.log").read_text())
            try:
                with socket.create_connection(("127.0.0.1", cls.port), timeout=0.1):
                    return
            except OSError:
                time.sleep(0.02)
        raise RuntimeError("Isolated Nginx did not become ready")

    @classmethod
    def cleanup_server(cls):
        if cls.process.poll() is None:
            cls.process.terminate()
            try:
                cls.process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                cls.process.kill()
                cls.process.wait()
        cls.log.close()

    def request(self, path, method="GET", host="dao-budget-simulator.xyz"):
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *args):
                return None

        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        request = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", method=method, headers={"Host": host})
        try:
            response = opener.open(request, timeout=2)
        except urllib.error.HTTPError as error:
            response = error
        with contextlib.closing(response):
            return response.status, response.headers, response.read()

    def test_canonical_redirect_and_preview(self):
        path = "/proposals/123?tab=details"
        status, headers, _ = self.request(path, host="www.dao-budget-simulator.xyz")
        self.assertEqual(status, 301)
        self.assertEqual(headers["Location"], "https://dao-budget-simulator.xyz" + path)
        self.assertEqual(self.request(path, host="fe-preview.dao-budget-simulator.xyz")[0], 200)

    def test_origin_health_is_not_the_spa(self):
        for host in ("dao-budget-simulator.xyz", "fe-preview.dao-budget-simulator.xyz"):
            with self.subTest(host=host):
                status, headers, body = self.request("/healthz", host=host)
                self.assertEqual((status, body), (200, b"ok\n"))
                self.assertIn("text/plain", headers["Content-Type"])
                self.assertEqual(headers["Cache-Control"], "no-store")

    def test_spa_route_and_no_store(self):
        for path in ("/", "/proposals/123", "/index.html"):
            with self.subTest(path=path):
                status, headers, body = self.request(path)
                self.assertEqual(status, 200)
                self.assertIn(b"preview fixture", body)
                self.assertIn("text/html", headers["Content-Type"])
                self.assertEqual(headers["Cache-Control"], "no-store, no-transform")

    def test_runtime_no_store_and_security_headers(self):
        status, headers, body = self.request("/runtime-config.js")
        self.assertEqual(status, 200)
        self.assertIn(b'"VITE_DATA_SOURCE":"fixture"', body)
        self.assertIn("javascript", headers["Content-Type"])
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(headers["X-Frame-Options"], "DENY")
        self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        self.assertEqual(headers["Strict-Transport-Security"], "max-age=31536000")
        self.assertNotIn("Content-Security-Policy", headers)

    def test_hashed_assets_are_immutable(self):
        for extension, mime in (("js", "javascript"), ("css", "text/css")):
            status, headers, _ = self.request(f"/assets/app-Ab12Cd34.{extension}")
            self.assertEqual(status, 200)
            self.assertIn(mime, headers["Content-Type"])
            self.assertEqual(headers["Cache-Control"], "public, max-age=31536000, immutable")

    def test_missing_assets_and_private_paths_are_not_spa(self):
        for path in ("/assets/missing.js", "/assets/missing-Ab12Cd34.js", "/missing.css",
                     "/runtime-missing.js", "/.env",
                     "/.git/config", "/nested/.env", "/state.json", "/previous", "/releases/test",
                     "/backend", "/backend/api/health", "/api", "/api/health", "/api/summary?chainId=11155111"):
            with self.subTest(path=path):
                status, headers, body = self.request(path)
                self.assertEqual(status, 404)
                self.assertNotIn(b"preview fixture", body)
                self.assertNotIn(b"must-not-leak", body)
                self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
                self.assertEqual(headers["Cache-Control"], "no-store")

    def test_write_methods_are_rejected(self):
        self.assertEqual(self.request("/", method="POST")[0], 405)

    def test_invalid_configuration_is_rejected_before_reload(self):
        invalid = self.base / "invalid.conf"
        invalid.write_text(self.config.read_text() + "\nnot_a_real_nginx_directive on;\n")
        result = subprocess.run([NGINX, "-t", "-p", str(self.base), "-c", str(invalid)],
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b"unknown directive", result.stderr)
        self.assertEqual(self.request("/proposals/123")[0], 200)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--nginx", default=shutil.which("nginx"))
    parser.add_argument("--mime-types", default="/etc/nginx/mime.types")
    args = parser.parse_args()
    if not args.nginx or not pathlib.Path(args.mime_types).is_file():
        parser.error("An installed nginx binary and mime.types file are required")
    NGINX, MIME_TYPES = args.nginx, args.mime_types
    unittest.main(argv=[__file__], verbosity=2)
