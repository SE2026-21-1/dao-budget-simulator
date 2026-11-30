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

it("preserves canonical QA07 hash and revision through abbreviated display and refresh", async () => {
  const initial: FixtureContext = {
    chainId: "31337", deploymentId: "snapshot-consumer", dataKind: "fixture",
    asOfBlock: "9007199254740993", asOfBlockHash: `0x${"12".repeat(32)}`,
    snapshotRevision: "first-canonical-publication",
  };
  const next: FixtureContext = {
    ...initial, dataKind: "chain", asOfBlock: "9007199254740994",
    asOfBlockHash: `0x${"ab".repeat(32)}`, snapshotRevision: "next-canonical-publication",
    sync: { status: "synced", lagSeconds: "0" },
  };
  function Publication() {
    const [context, setContext] = useState(initial);
    return <SnapshotInfo context={context} onRefresh={() => setContext(next)} />;
  }
  // This is the existing live QA07/QA05 consumer extraction, not the abbreviated visual label.
  const readPublication = () => {
    const codes = container.querySelectorAll<HTMLElement>(".snapshot-info code");
    return { asOfBlockHash: codes[0]?.innerText, snapshotRevision: codes[1]?.innerText };
  };
  await act(async () => root.render(<Publication />));
  expect(readPublication()).toEqual({ asOfBlockHash: initial.asOfBlockHash, snapshotRevision: initial.snapshotRevision });
  await act(async () => container.querySelector<HTMLButtonElement>("button")!.click());
  expect(readPublication()).toEqual({ asOfBlockHash: next.asOfBlockHash, snapshotRevision: next.snapshotRevision });
  expect(container.querySelector<HTMLElement>(".snapshot-info__block")?.innerText).toBe(next.asOfBlock);
  expect(container.querySelector<HTMLElement>(".snapshot-info__hash")?.title).toBe(next.asOfBlockHash);
});
