import { afterEach, expect, it, vi } from "vitest";
import page from "../../../fixtures/api/proposals-page-1.json";
import { loadProposalDetail, loadProposals } from "./api";

vi.mock("../chain/config", () => ({
  apiBaseUrl: null, apiScope: null, configurationError: null, deployment: null,
}));

afterEach(() => vi.unstubAllGlobals());

it("uses bundled synthetic proposals only in the explicitly offline loader path", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const collection = await loadProposals();
  expect(collection.context.dataKind).toBe("synthetic");
  expect(collection.proposals[0]).toEqual(page.data[0]);
  expect(page.data[0].stateSource).toBe("synthetic");
  await expect(loadProposalDetail(page.data[0].proposalId, collection.context)).resolves.toEqual(page.data[0]);
  expect(fetch).not.toHaveBeenCalled();
});
