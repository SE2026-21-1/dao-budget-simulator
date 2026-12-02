import { Link } from "react-router";
import { deployment } from "../chain/config";
import { useWallet } from "../chain/wallet";
import TokenAmount from "../components/TokenAmount";
import WalletPanel from "../components/WalletPanel";

export default function GovernancePage() {
  const wallet = useWallet();
  const correctNetwork = Boolean(wallet.account && deployment && wallet.chainId === deployment.chainId);
  return <div className="editorial-page-view explorer-governance-page">
    <header className="editorial-page-header"><div><p className="page-heading__eyebrow">Quản trị DAO · GOV</p><h1 className="editorial-title">Governance</h1><p className="editorial-description">Theo dõi quyền biểu quyết và quản lý ủy quyền GOV.</p></div></header>
    <div className="governance-grid">
      <section className="panel"><div className="panel__header"><h2>Quyền biểu quyết</h2></div><dl className="governance-metrics">
        <div><dt>GOV balance</dt><dd><strong>{correctNetwork && wallet.balance !== null ? <TokenAmount rawAmount={wallet.balance} symbol="GOV" /> : "—"}</strong></dd></div>
        <div><dt>Voting power</dt><dd><strong>{correctNetwork && wallet.votingPower !== null ? <TokenAmount rawAmount={wallet.votingPower} symbol="GOV" /> : "—"}</strong></dd></div>
      </dl><p className="muted">Quyền biểu quyết chỉ hiển thị khi ví kết nối đúng mạng. Có thể self-delegate trong bảng ví.</p>
      <Link className="button-secondary" to="/proposals">Xem đề xuất để bỏ phiếu</Link></section>
      <section className="panel"><h2>Ví và ủy quyền</h2><WalletPanel /></section>
    </div>
  </div>;
}
