import { createContext, createElement, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { Hex } from "viem";
import { newRequestId } from "../chain/transactions";

export interface CreateProposalDraft {
  title: string;
  body: string;
  recipient: string;
  amount: string;
  requestId: Hex;
  identified: boolean;
  submittedId: string | null;
  refreshVersion: number;
}

export function emptyProposalDraft(): CreateProposalDraft {
  return { title: "", body: "", recipient: "", amount: "", requestId: newRequestId(), identified: false, submittedId: null, refreshVersion: 0 };
}

type Drafts = Record<string, CreateProposalDraft>;
const DraftContext = createContext<{
  drafts: Drafts;
  setDrafts: Dispatch<SetStateAction<Drafts>>;
} | null>(null);

// Data only, scoped by wallet/network/deployment. No review approval, signer,
// snapshot signal or wallet session survives a route remount here.
export function CreateProposalDraftProvider({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState<Drafts>({});
  return createElement(DraftContext.Provider, { value: { drafts, setDrafts } }, children);
}

export function useCreateProposalDraft(scope: string) {
  const context = useContext(DraftContext);
  if (!context) throw new Error("CreateProposalDraftProvider is required.");
  const [initials] = useState(() => new Map<string, CreateProposalDraft>());
  const draft = context.drafts[scope] ?? initials.get(scope) ?? emptyProposalDraft();
  initials.set(scope, draft);
  const setDrafts = context.setDrafts;
  // This setter targets retained data, not a page's state. The original intent's
  // receipt verifier can therefore publish its result after the page unmounts.
  const updateDraft = (update: (current: CreateProposalDraft) => CreateProposalDraft) => {
    setDrafts(previous => {
      const current = previous[scope] ?? draft;
      const next = update(current);
      return next === current ? previous : { ...previous, [scope]: next };
    });
  };
  return { draft, updateDraft };
}
