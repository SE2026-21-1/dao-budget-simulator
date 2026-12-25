import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "../test/synthetic-deployment.json";

const addresses = {
  VITE_GOVERNOR_ADDRESS: manifest.contracts.Governor.address,
  VITE_TIMELOCK_ADDRESS: manifest.contracts.Timelock.address,
  VITE_TREASURY_ADDRESS: manifest.contracts.Treasury.address,
  VITE_GOV_TOKEN_ADDRESS: manifest.contracts.GOV.address,
  VITE_BUD_TOKEN_ADDRESS: manifest.contracts.BUD.address,
};

// Config reads import.meta.env at module initialization; reset/re-import is
// intentional here so each case exercises that loading boundary.
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

describe("deployment mode", () => {
  it.each(["", "fixture"])("ignores stale deployment settings with fixture selection %s", async (source) => {
    vi.stubEnv("VITE_DATA_SOURCE", source);
    vi.stubEnv("VITE_API_BASE_URL", source ? "http://old-api.local" : "");
    vi.stubEnv("VITE_CHAIN_ID", "31337");
    vi.stubEnv("VITE_RPC_URL", "http://127.0.0.1:8545");
    vi.stubEnv("VITE_DEPLOYMENT_ID", "old-local-demo");
    for (const [key, value] of Object.entries(addresses)) vi.stubEnv(key, value);

    const config = await import("./config");
    expect(config.deployment).toBeNull();
    expect(config.apiScope).toBeNull();
    expect(config.configurationError).toBeNull();
  });

  it("reads an explicitly configured API without wallet RPC or addresses", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "");
    vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:3000");
    vi.stubEnv("VITE_CHAIN_ID", "31337");
    vi.stubEnv("VITE_DEPLOYMENT_ID", "local-demo");
    vi.stubEnv("VITE_RPC_URL", "");
    for (const key of Object.keys(addresses)) vi.stubEnv(key, "");

    const config = await import("./config");
    expect(config.apiBaseUrl).toBe("http://127.0.0.1:3000");
    expect(config.apiScope).toEqual({ chainId: 31337, deploymentId: "local-demo" });
    expect(config.deployment).toBeNull();
    expect(config.configurationError).toBeNull();
  });

  it("uses a complete deployment when the API is enabled", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "");
    vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:3000");
    vi.stubEnv("VITE_CHAIN_ID", "31337");
    vi.stubEnv("VITE_RPC_URL", "http://127.0.0.1:8545");
    vi.stubEnv("VITE_DEPLOYMENT_ID", "local-demo");
    for (const [key, value] of Object.entries(addresses)) vi.stubEnv(key, value);

    const config = await import("./config");
    expect(config.deployment?.chainId).toBe(31337);
    expect(config.deployment?.deploymentId).toBe("local-demo");
    expect(config.configurationError).toBeNull();
  });

  it.each(Object.keys(addresses).flatMap(role => ["", "not-an-address", `0x${"0".repeat(40)}`].map(value => [role, value])))(
    "keeps scoped API read-only when %s is absent or invalid (%s)", async (role, value) => {
      vi.stubEnv("VITE_DATA_SOURCE", "live");
      vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test");
      vi.stubEnv("VITE_CHAIN_ID", manifest.chainId);
      vi.stubEnv("VITE_DEPLOYMENT_ID", manifest.deploymentId);
      vi.stubEnv("VITE_RPC_URL", "https://rpc.example.test");
      for (const [key, address] of Object.entries(addresses)) vi.stubEnv(key, address);
      vi.stubEnv(role, value);

      const config = await import("./config");
      expect(config.deployment).toBeNull();
      expect(config.apiScope).toEqual({ chainId: Number(manifest.chainId), deploymentId: manifest.deploymentId });
      expect(config.apiBaseUrl).toBe("https://api.example.test");
      expect(config.configurationError).toBeNull();
    },
  );

  it.each(Object.keys(addresses).flatMap((role, index, roles) => roles.slice(index + 1).map(other => [role, other])))("disables wallet transactions when %s aliases %s", async (role, other) => {
    vi.stubEnv("VITE_DATA_SOURCE", "");
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test");
    vi.stubEnv("VITE_CHAIN_ID", "11155111");
    vi.stubEnv("VITE_RPC_URL", "https://rpc.example.test");
    vi.stubEnv("VITE_DEPLOYMENT_ID", "sepolia-test");
    for (const [key, value] of Object.entries(addresses)) vi.stubEnv(key, value);
    vi.stubEnv(role, addresses[other as keyof typeof addresses]);

    const config = await import("./config");
    expect(config.deployment).toBeNull();
    expect(config.apiScope).toEqual({ chainId: 11155111, deploymentId: "sepolia-test" });
    expect(config.configurationError).toBeNull();
  });

  it.each([false, true])("checks distinct addresses in Sepolia runtime config (case alias: %s)", async (duplicate) => {
    vi.stubEnv("VITE_CONTAINER_RUNTIME", "1");
    vi.stubEnv("VITE_DATA_SOURCE", "fixture");
    vi.stubGlobal("__DAO_PUBLIC_CONFIG__", {
      ...addresses,
      VITE_GOVERNOR_ADDRESS: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
      VITE_TREASURY_ADDRESS: duplicate ? "0xABCDEFABCDEFABCDEFABCDEFABCDEFABCDEFABCD" : addresses.VITE_TREASURY_ADDRESS,
      VITE_API_BASE_URL: "https://api.example.test",
      VITE_CHAIN_ID: "11155111", VITE_CHAIN_NAME: "Sepolia",
      VITE_RPC_URL: "https://rpc.example.test",
      VITE_DEPLOYMENT_ID: "sepolia-test", VITE_DATA_SOURCE: "live",
    });

    const config = await import("./config");
    expect(config.apiScope).toEqual({ chainId: 11155111, deploymentId: "sepolia-test" });
    if (duplicate) expect(config.deployment).toBeNull();
    else {
      expect(config.deployment?.chainId).toBe(11155111);
      expect(config.deployment?.chain.name).toBe("Sepolia");
      expect(config.deployment?.rpcUrl).toBe("https://rpc.example.test");
    }
  });

  it("reports incomplete API scope without silently selecting fixtures", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "");
    vi.stubEnv("VITE_API_BASE_URL", "http://api.local/");
    vi.stubEnv("VITE_CHAIN_ID", "");
    vi.stubEnv("VITE_DEPLOYMENT_ID", "");
    const config = await import("./config");
    expect(config.apiBaseUrl).toBe("http://api.local");
    expect(config.apiScope).toBeNull();
    expect(config.deployment).toBeNull();
    expect(config.configurationError).toContain("VITE_CHAIN_ID");
  });

  it("uses public runtime configuration instead of baked fixture settings", async () => {
    vi.stubEnv("VITE_CONTAINER_RUNTIME", "1");
    vi.stubEnv("VITE_DATA_SOURCE", "fixture");
    vi.stubGlobal("__DAO_PUBLIC_CONFIG__", {
      VITE_API_BASE_URL: "/backend", VITE_CHAIN_ID: "31337",
      VITE_DEPLOYMENT_ID: "1", VITE_DATA_SOURCE: "live",
    });
    const config = await import("./config");
    expect(config.apiBaseUrl).toBe("/backend");
    expect(config.apiScope).toEqual({ chainId: 31337, deploymentId: "1" });
    expect(config.configurationError).toBeNull();
  });

  it("fails closed when the deployed runtime script is missing", async () => {
    vi.stubEnv("VITE_CONTAINER_RUNTIME", "1");
    vi.stubGlobal("__DAO_PUBLIC_CONFIG__", undefined);
    await expect(import("./config")).rejects.toThrow("Missing live public runtime configuration");
  });
});
