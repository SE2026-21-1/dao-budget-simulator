import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { WalletProvider } from "./src/chain/wallet";
import { useTransaction } from "./src/chain/useTransaction";
import WalletPanel from "./src/components/WalletPanel";
import TransactionStatus from "./src/components/TransactionStatus";

function Harness() {
  const transaction = useTransaction();
  return <>
    <nav><Link to="/proposals">Leave Governance</Link></nav>
    <Routes>
      <Route path="/governance" element={<main><h1>Governance</h1><WalletPanel transaction={transaction} /></main>} />
      <Route path="/proposals" element={<main><h1>Proposal list</h1></main>} />
    </Routes>
    <TransactionStatus {...transaction} />
  </>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MemoryRouter initialEntries={["/governance"]}>
      <WalletProvider><Harness /></WalletProvider>
    </MemoryRouter>
  </StrictMode>,
);
