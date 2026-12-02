import { Link } from "react-router";
import type { TransactionController } from "../chain/useTransaction";
import WalletPanel from "../components/WalletPanel";

export default function GovernancePage({ transaction }: { transaction: TransactionController }) {
  return <div className="editorial-page-view explorer-governance-page">
    <header className="editorial-page-header"><div><p className="page-heading__eyebrow">Quản trị DAO · GOV</p><h1 className="editorial-title">Governance</h1><p className="editorial-description">Theo dõi quyền biểu quyết và quản lý ủy quyền GOV.</p></div></header>
      <section className="panel" id="wallet-panel" aria-labelledby="governance-wallet-heading" tabIndex={-1}>
        <div className="panel__header"><h2 id="governance-wallet-heading">Ví & quyền biểu quyết</h2></div>
        <WalletPanel transaction={transaction} />
        <Link className="button-secondary" to="/proposals">Xem đề xuất để bỏ phiếu</Link>
      </section>
  </div>;
}
