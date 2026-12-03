// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SnapshotInfo from "./SnapshotInfo";
import type { FixtureContext } from "../data/proposals";

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const initial: FixtureContext = {
  chainId: "31337", deploymentId: "snapshot-consumer-full-deployment-id", dataKind: "fixture",
  asOfBlock: "9007199254740993", asOfBlockHash: `0x${"12".repeat(32)}`,
  snapshotRevision: "first-canonical-publication",
};
const next: FixtureContext = {
  ...initial, chainId: "9007199254740995", deploymentId: "next-full-deployment-id",
  dataKind: "chain", asOfBlock: "9007199254740994",
  asOfBlockHash: `0x${"ab".repeat(32)}`, snapshotRevision: "next-canonical-publication",
  sync: { status: "synced", lagSeconds: "0" },
};
const variants = ["sidebar", "wide"] as const;

it.each(variants)("preserves canonical QA07 metadata before and after refresh in the %s variant", async (variant) => {
  function Publication() {
    const [context, setContext] = useState(initial);
    return <SnapshotInfo variant={variant} context={context} onRefresh={() => setContext(next)} />;
  }
  const expectPublication = (context: FixtureContext) => {
    const info = container.querySelector<HTMLElement>('[aria-label="Thông tin snapshot"]')!;
    // This is the existing live QA07/QA05 extraction, not the abbreviated visual label.
    const codes = info.querySelectorAll<HTMLElement>("code");
    expect(codes).toHaveLength(2);
    expect(codes[0].innerText).toBe(context.asOfBlockHash);
    expect(codes[1].innerText).toBe(context.snapshotRevision);
    expect(codes[0].closest('[aria-hidden="true"], [hidden]')).toBeNull();
    expect(info.textContent).toContain(`Block ${context.asOfBlock} ·`);
    expect(info.textContent).toContain(`Revision ${context.snapshotRevision}`);
    const block = info.querySelector<HTMLElement>(".snapshot-info__block")!;
    expect(info.querySelectorAll(".snapshot-info__block")).toHaveLength(1);
    expect(block.innerText).toBe(context.asOfBlock);
    expect(block.closest('[aria-hidden="true"], [hidden]')).toBeNull();
    const hash = info.querySelector<HTMLElement>(".snapshot-info__hash")!;
    expect(hash.title).toBe(context.asOfBlockHash);
    expect(hash.getAttribute("aria-hidden")).toBe("true");
    expect(hash.textContent).toBe(`${context.asOfBlockHash.slice(0, 8)}…${context.asOfBlockHash.slice(-4)}`);
    const summary = info.querySelector(".snapshot-info__summary")!;
    expect(summary.textContent).toContain(`Chain ID: ${context.chainId}`);
    expect(summary.textContent).toContain(`Deployment ID: ${context.deploymentId}`);
    expect(summary.closest('[aria-hidden="true"], [hidden]')).toBeNull();
    expect(info.querySelector<HTMLElement>(".snapshot-info__source")!.title).toBe(context.deploymentId);
  };
  await act(async () => root.render(<Publication />));
  expectPublication(initial);
  expect(container.querySelector(".snapshot-info__source")?.textContent).toBe("Dữ liệu mô phỏng");
  await act(async () => container.querySelector<HTMLButtonElement>("button")!.click());
  expectPublication(next);
  expect(container.querySelector(".snapshot-info__source")?.textContent).toBe("API");
  expect(container.querySelector(".snapshot-info__summary")?.textContent).toContain("Đồng bộ lúc tải: synced");
});

it.each(variants)("keeps four semantic metadata groups without duplicate mobile fields in the %s variant", async (variant) => {
  await act(async () => root.render(<SnapshotInfo variant={variant} context={initial} />));
  const info = container.querySelector('[aria-label="Thông tin snapshot"]')!;
  expect(info.querySelector("h2")?.textContent).toBe("Thông tin snapshot");
  const groups = [...info.querySelectorAll("dl > div")];
  expect(groups).toHaveLength(4);
  expect(groups.map(group => group.querySelector("dt")?.textContent?.trim())).toEqual([
    "Block (H)", "Nguồn dữ liệu", "Block hash", "Revision",
  ]);
  for (const group of groups) {
    expect(group.querySelectorAll("dt")).toHaveLength(1);
    expect(group.querySelectorAll("dd")).toHaveLength(1);
    expect(group.children[0].tagName).toBe("DT");
    expect(group.children[1].tagName).toBe("DD");
  }
  expect(groups.filter(group => group.querySelector("dd")?.textContent?.includes(initial.asOfBlock))).toHaveLength(1);
  expect(info.querySelector("button")).toBeNull();
});

it.each([
  { status: "lagging", lagSeconds: "1", warning: "Indexer đang đồng bộ chậm" },
  { status: "lagging", lagSeconds: null, warning: "Indexer đang đồng bộ chậm" },
  { status: "synced", lagSeconds: "31", warning: "Độ trễ: 31 giây." },
  { status: "synced", lagSeconds: "9007199254740993", warning: "Độ trễ: 9007199254740993 giây." },
  { status: "not_ready", lagSeconds: "0", warning: "API chưa sẵn sàng" },
  { status: "not_ready", lagSeconds: "31", warning: "API chưa sẵn sàng" },
])("warns about published sync state $status with lag $lagSeconds", async ({ status, lagSeconds, warning }) => {
  await act(async () => root.render(<SnapshotInfo variant="wide" context={{ ...next, sync: { status, lagSeconds } }} />));
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(warning);
  expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1);
});

it.each([undefined, { status: "synced", lagSeconds: null }, { status: "synced", lagSeconds: "30" }])(
  "does not warn for absent or current published sync metadata: %j", async (sync) => {
    await act(async () => root.render(<SnapshotInfo variant="wide" context={{ ...next, sync }} />));
    expect(container.querySelector('[role="alert"]')).toBeNull();
  },
);

it("replaces stale publication warnings when refreshed", async () => {
  function Publication() {
    const [context, setContext] = useState({ ...next, sync: { status: "lagging", lagSeconds: "31" } });
    return <SnapshotInfo variant="sidebar" context={context} onRefresh={() => setContext({ ...next, sync: { status: "synced", lagSeconds: "0" } })} />;
  }
  await act(async () => root.render(<Publication />));
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("Indexer đang đồng bộ chậm");
  await act(async () => container.querySelector<HTMLButtonElement>("button")!.click());
  expect(container.querySelector('[role="alert"]')).toBeNull();
});
