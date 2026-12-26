// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import specification from "../../../indexer/api/openapi.json";
import ApiDocsPage from "./ApiDocsPage";
import { deferred } from "../test/deferred";

const settings = vi.hoisted(() => ({ base: "", scope: null as { chainId: number; deploymentId: string } | null }));
vi.mock("../chain/config", () => ({ get apiBaseUrl() { return settings.base; }, get apiScope() { return settings.scope; } }));
let root: Root;
let container: HTMLDivElement;
const fetchRequest = vi.fn();
const walletRequest = vi.fn();
const NativeURL = URL;
const createObjectURL = vi.fn();
const revokeObjectURL = vi.fn();
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  settings.base = ""; settings.scope = null;
  fetchRequest.mockReset(); walletRequest.mockReset();
  vi.stubGlobal("fetch", fetchRequest);
  vi.stubGlobal("ethereum", { request: walletRequest });
  createObjectURL.mockReset().mockReturnValue("blob:api-docs-test"); revokeObjectURL.mockReset();
  vi.stubGlobal("URL", class extends NativeURL { static createObjectURL = createObjectURL; static revokeObjectURL = revokeObjectURL; });
  container = document.body.appendChild(document.createElement("div")); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
async function render() { await act(async () => root.render(<ApiDocsPage />)); }
function endpoint(path: string) { return [...container.querySelectorAll<HTMLDetailsElement>(".api-docs-endpoint")].find(element => element.dataset.path === path)!; }
async function toggle(path: string, open: boolean) {
  await act(async () => { const element = endpoint(path); element.open = open; element.dispatchEvent(new Event("toggle")); });
}
function button(label: string) { return [...container.querySelectorAll<HTMLButtonElement>("button")].find(element => element.getAttribute("aria-label") === label || element.textContent === label)!; }
const text = () => container.textContent ?? "";

describe("offline authoritative API documentation", () => {
  it("shows exactly the six spec endpoints, collapsed and usable without backend or wallet", async () => {
    await render();
    expect(container.querySelector("h1")?.textContent).toBe("API Documentation");
    expect(text()).toContain(`OpenAPI ${specification.openapi}`);
    expect(text()).toContain(`${Object.keys(specification.paths).length} endpoints`);
    expect([...container.querySelectorAll<HTMLDetailsElement>(".api-docs-endpoint")].map(element => element.dataset.path).sort()).toEqual(Object.keys(specification.paths).sort());
    expect(container.querySelectorAll(".api-docs-endpoint[open]")).toHaveLength(0);
    expect(text()).toContain("Chưa cấu hình");
    expect(button("Mở Swagger UI ↗").disabled).toBe(true);
    expect(text()).toContain("Ví dụ minh họa (OpenAPI)");
    expect(fetchRequest).not.toHaveBeenCalled(); expect(walletRequest).not.toHaveBeenCalled();
  });
  it("opens and closes endpoint content without requests", async () => {
    await render(); await toggle("/api/health", true);
    expect(endpoint("/api/health").open).toBe(true);
    expect(endpoint("/api/health").textContent).toContain("Parameters");
    await toggle("/api/health", false);
    expect(endpoint("/api/health").open).toBe(false);
    expect(endpoint("/api/health").querySelector("table")).toBeNull();
    expect(fetchRequest).not.toHaveBeenCalled(); expect(walletRequest).not.toHaveBeenCalled();
  });
  it("renders only supported parameters and actual OpenAPI response examples for every endpoint", async () => {
    await render();
    for (const [path, item] of Object.entries(specification.paths)) {
      await toggle(path, true);
      const card = endpoint(path);
      const expectedParameters = item.get.parameters.map(parameter => {
        const key = parameter.$ref.split("/").at(-1)! as keyof typeof specification.components.parameters;
        return specification.components.parameters[key];
      });
      expect([...card.querySelectorAll("tbody th code")].map(element => element.textContent)).toEqual(expectedParameters.map(parameter => parameter.name));
      for (const parameter of expectedParameters) expect(card.textContent).toContain(parameter.description);
      expect(JSON.parse(card.querySelector(".api-docs-response-example")!.textContent!)).toEqual(item.get.responses["200"].content["application/json"].example);
      expect(JSON.parse(card.querySelector(".api-docs-response-schema")!.textContent!)).toEqual(item.get.responses["200"].content["application/json"].schema);
      expect([...card.querySelectorAll(".api-docs-code")].map(element => element.textContent)).toEqual(Object.keys(item.get.responses));
      expect(card.textContent).toContain("Ví dụ response — OpenAPI");
      await toggle(path, false);
    }
    expect(fetchRequest).not.toHaveBeenCalled(); expect(walletRequest).not.toHaveBeenCalled();
  });
  it("exposes resolved schemas with required, nullable, enums and exact uint256 strings", async () => {
    await render(); await toggle("/api/proposals/{id}", true);
    const card = endpoint("/api/proposals/{id}");
    const schemas = [...card.querySelectorAll(".api-docs-schema pre")].map(element => JSON.parse(element.textContent!));
    expect(schemas).toContainEqual(specification.components.schemas.Proposal);
    expect(schemas).toContainEqual(specification.components.schemas.DecimalUint);
    const example = JSON.parse(card.querySelector(".api-docs-response-example")!.textContent!);
    expect(example.data.proposalId).toBe(specification.paths["/api/proposals/{id}"].get.responses["200"].content["application/json"].example.data.proposalId);
    expect(typeof example.data.proposalId).toBe("string");
    expect(BigInt(example.data.proposalId)).toBeGreaterThan(BigInt(Number.MAX_SAFE_INTEGER));
    expect(card.querySelector(".api-docs-url")!.textContent).toContain("<PROPOSAL_ID>");
  });
  it("uses endpoint-specific errors, including the health 503 envelope and no invented example", async () => {
    await render(); await toggle("/api/health", true);
    const select = endpoint("/api/health").querySelector("select")!;
    await act(async () => { select.value = "503"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(JSON.parse(endpoint("/api/health").querySelector(".api-docs-response-example")!.textContent!)).toEqual(specification.paths["/api/health"].get.responses["503"].content["application/json"].example);
    expect(endpoint("/api/health").textContent).not.toContain("409");
    await act(async () => { select.value = "403"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(endpoint("/api/health").querySelector(".api-docs-response-example")).toBeNull();
    expect(endpoint("/api/health").textContent).toContain("Specification không cung cấp ví dụ");
  });
  it("downloads the complete original JSON offline and releases the object URL", async () => {
    await render(); vi.useFakeTimers();
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await act(async () => button("Tải OpenAPI JSON đầy đủ").click());
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(JSON.parse(await blob.text())).toEqual(specification);
    expect(blob.type).toBe("application/json;charset=utf-8");
    expect((clicked.mock.instances[0] as HTMLAnchorElement).download).toBe("dao-budget-openapi.json");
    expect((clicked.mock.instances[0] as HTMLAnchorElement).href).toBe("blob:api-docs-test");
    expect(fetchRequest).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:api-docs-test");
    clicked.mockRestore();
  });
});

describe("configured links and clipboard", () => {
  it("renders and copies the supported container proxy URL without a false Swagger link", async () => {
    settings.base = "/backend";
    settings.scope = { chainId: 31337, deploymentId: "synthetic-local-v1" };
    const clipboard = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: clipboard } });
    await render(); await toggle("/api/health", true);
    const expected = "/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1";
    expect(text()).not.toContain("Cấu hình URL không hợp lệ");
    expect(endpoint("/api/health").querySelector(".api-docs-url")!.textContent).toBe(expected);
    expect(endpoint("/api/health").querySelector(".api-docs-curl")!.textContent)
      .toBe(`curl -G '${window.location.origin}${expected}'`);
    expect(text()).toContain("URL mẫu phía trên là đường dẫn tương đối dùng trong trình duyệt");
    expect(button("Mở Swagger UI ↗").disabled).toBe(true);
    expect(container.querySelector('a[href="/backend/docs/"]')).toBeNull();
    await act(async () => button("Sao chép URL — /api/health").click());
    expect(clipboard).toHaveBeenCalledWith(expected);
    await act(async () => button("Sao chép cURL — /api/health").click());
    expect(clipboard).toHaveBeenCalledWith(`curl -G '${window.location.origin}${expected}'`);
    expect(fetchRequest).not.toHaveBeenCalled();
  });

  it("preserves configured base paths and scope without claiming backend availability", async () => {
    settings.base = "https://api.example.test/gateway/dao///";
    settings.scope = { chainId: 11155111, deploymentId: "actual scope" };
    await render(); await toggle("/api/health", true);
    expect(container.querySelector<HTMLAnchorElement>('a[target="_blank"]')!.href).toBe("https://api.example.test/gateway/dao/docs/");
    expect(container.querySelector('a[target="_blank"]')!.getAttribute("rel")).toContain("noopener");
    expect(endpoint("/api/health").querySelector(".api-docs-url")!.textContent).toBe("https://api.example.test/gateway/dao/api/health?chainId=11155111&deploymentId=actual+scope");
    expect(text()).toContain("không xác nhận backend đang online");
    expect(fetchRequest).not.toHaveBeenCalled(); expect(walletRequest).not.toHaveBeenCalled();
  });
  it("copies full URL and cURL only after clipboard success", async () => {
    const pending = deferred<void>(); const clipboard = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: clipboard } });
    await render(); await toggle("/api/health", true);
    await act(async () => button("Sao chép URL — /api/health").click());
    expect(clipboard).toHaveBeenCalledWith("/api/health?chainId=31337&deploymentId=qa07-e2e");
    expect(text()).not.toContain("Đã sao chép.");
    await act(async () => pending.resolve());
    expect(text()).toContain("Đã sao chép.");
    await act(async () => button("Sao chép cURL — /api/health").click());
    const curl = clipboard.mock.calls[1][0];
    expect(curl).toBe(endpoint("/api/health").querySelector(".api-docs-curl")!.textContent);
    expect(curl).toContain("curl -G"); expect(curl).toContain("chainId=31337"); expect(curl).toContain("deploymentId=qa07-e2e");
  });
  it("reports clipboard rejection and offers manual copying", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) } });
    await render(); await toggle("/api/proposals", true);
    await act(async () => button("Sao chép cURL — /api/proposals").click());
    expect(text()).toContain("Không sao chép được. Hãy chọn nội dung và sao chép thủ công.");
    expect(text()).not.toContain("Đã sao chép.");
  });
  it.each(["javascript:alert(1)", "https://user:secret@api.example.test", "https://api.example.test?key=secret"])("never displays or opens unsafe configured URL %s", async value => {
    settings.base = value; await render();
    expect(text()).not.toContain("secret");
    expect(container.querySelector('a[target="_blank"]')).toBeNull();
    expect(button("Mở Swagger UI ↗").disabled).toBe(true);
  });
});
