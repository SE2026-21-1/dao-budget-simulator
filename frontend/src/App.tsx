import { useEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Link, NavLink, Route, Routes, useMatch, useLocation } from "react-router";
import DashboardPage from "./pages/DashboardPage";
import ProposalListPage from "./pages/ProposalListPage";
import ProposalDetailPage from "./pages/ProposalDetailPage";
import CreateProposalPage from "./pages/CreateProposalPage";
import { TransactionProvider, useTransaction } from "./chain/useTransaction";
import { CreateProposalDraftProvider } from "./pages/createProposalDraft";
import WalletAccountMenu from "./components/WalletAccountMenu";
import TransactionStatus from "./components/TransactionStatus";
import { useWallet } from "./chain/wallet";
import { apiBaseUrl, configurationError, deployment } from "./chain/config";
import ApiHealth from "./components/ApiHealth";
import TreasuryPage from "./pages/TreasuryPage";
import GovernancePage from "./pages/GovernancePage";
import ApiDocsPage from "./pages/ApiDocsPage";
import WhatIfPage from "./pages/WhatIfPage";
import daoLogo from "./assets/dao-logo.png";

const navigation = [
  { to: "/", label: "Tổng quan", end: true, icon: "m3 10 9-7 9 7v10H15v-8H9v8H3z" },
  { to: "/proposals", label: "Đề xuất", end: true, icon: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" },
  { to: "/proposals/new", label: "Tạo đề xuất", end: true, icon: "M12 5v14M5 12h14" },
  { to: "/treasury", label: "Ngân quỹ", end: true, icon: "M5 5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 8V5l13-3v3M21 11h-6v5h6" },
  { to: "/governance", label: "Quản trị", end: true, icon: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11zM9 12l2 2 4-4" },
];

function AppContent() {
  const wallet = useWallet();
  const delegation = useTransaction("self-delegate");
  const location = useLocation();
  const isDashboard = location.pathname === "/";
  const isApiDocs = location.pathname === "/api-docs";
  const isWhatIf = useMatch("/what-if") !== null;
  const [menuOpen, setMenuOpen] = useState(false);
  const noticeSession = useMemo(() => ({ message: wallet.notice }), [wallet.notice]);
  const [dismissedNotice, setDismissedNotice] = useState<typeof noticeSession | null>(null);
  const visibleNotice = Boolean(wallet.notice && dismissedNotice !== noticeSession);
  const offPageDelegation = location.pathname !== "/governance" && (delegation.busy || Boolean(delegation.error));
  const menuButton = useRef<HTMLButtonElement>(null);
  const layout = useRef<HTMLDivElement>(null);
  const statusSidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    const sidebar = statusSidebar.current;
    if (!sidebar || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      layout.current?.style.setProperty("--system-status-height", `${sidebar.getBoundingClientRect().height}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, [isDashboard]);
  useEffect(() => {
    if (location.pathname !== "/governance" || location.hash !== "#wallet-panel") return;
    const panel = document.getElementById("wallet-panel");
    panel?.scrollIntoView?.({ block: "start" });
    panel?.focus({ preventScroll: true });
  }, [location.key, location.pathname, location.hash]);
  return (
    <div className="editorial-app-shell">
      <a className="skip-link" href="#main-content">Đến nội dung chính</a>
      <header className="editorial-topbar" onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}>
        <div className="shell header-inner">
          <NavLink to="/" className="editorial-brand brand" aria-label="DAO Budget Simulator - Trang chủ">
            <img src={daoLogo} width="42" height="44" alt="Logo DAO Budget Simulator" />
            <div className="editorial-brand__text"><b>DAO </b><em className="editorial-brand__budget">Budget</em><span className="editorial-brand__simulator"> Simulator</span></div>
          </NavLink>
        <button ref={menuButton} className="navigation-toggle" type="button" aria-label="Menu điều hướng" aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen((open) => !open)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <nav id="primary-navigation" className={`editorial-topbar__tabs${menuOpen ? " is-open" : ""}`} aria-label="Điều hướng chính">
          {navigation.map(({ to, label, end, icon }) => (
            <NavLink key={to} to={to} end={end} onClick={() => {
              setMenuOpen(false);
              if (menuOpen) menuButton.current?.focus();
            }} className={({ isActive }) =>
              `editorial-topbar__tab nav${to === "/proposals/new" ? " nav-create-link" : ""} ${isActive ? "editorial-topbar__tab--active active" : ""}`
            }><svg className="nav-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>{label}</NavLink>
          ))}
          <Link to="/what-if" aria-current={isWhatIf ? "page" : undefined} onClick={() => {
            setMenuOpen(false);
            if (menuOpen) menuButton.current?.focus();
          }} className={`editorial-topbar__tab nav ${isWhatIf ? "editorial-topbar__tab--active active" : ""}`}>
            <svg className="nav-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 19V9M10 19V4M16 19v-6M22 19V7" /></svg>Mô phỏng
          </Link>
          <NavLink to="/api-docs" end onClick={() => {
            setMenuOpen(false);
            if (menuOpen) menuButton.current?.focus();
          }} className={({ isActive }) => `editorial-topbar__tab nav ${isActive ? "editorial-topbar__tab--active active" : ""}`}>
            <svg className="nav-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v16M12 5C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 1z" /></svg>API Docs
          </NavLink>
        </nav>
        <div className="editorial-topbar__right wallet">
          {(deployment || apiBaseUrl) && <span className="network-indicator" title={`Mạng ví: ${wallet.chainId ?? "Chưa đọc được"}`}>{deployment ? deployment.chain.name : "API · Chỉ đọc"}</span>}
          <span className={`connection-status ${wallet.account ? deployment && wallet.chainId !== deployment.chainId ? "connection-status--wrong" : "connection-status--connected" : ""}`}><span aria-hidden="true" />
            {wallet.account ? deployment && wallet.chainId !== deployment.chainId ? "Sai mạng" : "Đã kết nối" : "Chưa kết nối"}
          </span>
          <div className="wallet-control" role="group" aria-label="Tài khoản ví">
            <WalletAccountMenu />
          </div>
        </div>
        </div>
      </header>
      {(wallet.error || visibleNotice || offPageDelegation) && <section className="shell wallet-feedback" aria-label="Thông báo ví">
        {wallet.error && <p className="wallet-error" role="alert">{wallet.error}</p>}
        {visibleNotice && <div className="wallet-notice"><p className="wallet-meta" role="status">{wallet.notice}</p><button type="button" className="wallet-notice-dismiss" aria-label="Ẩn thông báo ví" onClick={() => setDismissedNotice(noticeSession)}>Ẩn thông báo</button></div>}
        {offPageDelegation && <div className="wallet-transaction-feedback"><TransactionStatus {...delegation} /><NavLink to="/governance#wallet-panel">Xem tiến trình ủy quyền</NavLink></div>}
      </section>}
      <div className="editorial-app-body">
        <main className="editorial-main-content shell" id="main-content" tabIndex={-1}>
          <div className="demo-banner warning" role="note">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7h.01" /></svg>
            {isWhatIf ? <span>Mô phỏng giả định — Không thay đổi trạng thái blockchain, không yêu cầu kết nối ví.</span> : <>
            <span><strong>Mô phỏng trên mạng thử nghiệm — không dùng tài sản thật.</strong>{" "}
            {!apiBaseUrl ? "Môi trường: Fixture ngoại tuyến." : !deployment ? "Môi trường mạng: chưa xác minh (API chỉ đọc)." : deployment.chainId === 11155111 ? "Môi trường: Sepolia testnet." : deployment.chainId === 31337 ? "Môi trường: Local testnet (31337)." : `Môi trường: mạng cấu hình ${deployment.chainId}; chưa xác minh testnet.`}{" "}</span>
            <span><strong>{isApiDocs ? "Tài liệu API" : apiBaseUrl ? "Nguồn: Dữ liệu API" : "Nguồn: Dữ liệu mô phỏng (fixture)"}</strong>{" \u00a0·\u00a0 "}
            {isApiDocs
              ? "Chỉ đọc, có thể xem ngoại tuyến. Chưa xác minh trạng thái sẵn sàng của backend."
              : apiBaseUrl
                ? configurationError ?? (deployment ? "Đang đọc API TV2 theo deployment đã cấu hình." : "Đang đọc API TV2; cấu hình RPC và địa chỉ contract để bật giao dịch ví.")
                : "Giao dịch với dữ liệu mô phỏng bị khóa."}</span></>}
          </div>
          {!isApiDocs && !isWhatIf && wallet.account && deployment && wallet.chainId !== deployment.chainId && <p className="notice" role="alert">Ví đang ở sai mạng. Chuyển sang {deployment.chain.name} trong <NavLink to="/governance#wallet-panel">Quản lý ví</NavLink> trước khi gửi giao dịch.</p>}
          {!isDashboard && !isApiDocs && !isWhatIf && location.pathname !== "/governance" && !deployment && <p className="notice" role="status">Chưa cấu hình deployment; giao dịch on-chain chưa khả dụng.</p>}
          <div ref={layout} className={`app-route-layout${isDashboard ? " app-route-layout--dashboard dashboard" : ""}`}>
          <div className="app-route-content">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/proposals" element={<ProposalListPage />} />
            <Route path="/proposals/new" element={<CreateProposalPage />} />
            <Route path="/treasury" element={<TreasuryPage />} />
            <Route path="/governance" element={<GovernancePage transaction={delegation} />} />
            <Route path="/what-if" element={<WhatIfPage />} />
            <Route path="/api-docs" element={<ApiDocsPage />} />
            <Route path="/proposals/:id" element={<ProposalDetailPage />} />
            <Route path="*" element={<div className="panel"><h1>Không tìm thấy trang</h1><p>Đường dẫn này không tồn tại.</p><NavLink to="/">Về tổng quan</NavLink></div>} />
          </Routes>
          </div>
          {isDashboard && <aside ref={statusSidebar} className="app-status-sidebar side" aria-label="Trạng thái hệ thống"><ApiHealth /></aside>}
          </div>
          <footer className="editorial-footer"><strong>DAO Budget Simulator</strong><span>Giao diện đang phát triển{deployment ? ` · ${deployment.chain.name}` : apiBaseUrl ? " · API · Chỉ đọc" : ""}</span></footer>
        </main>
      </div>
    </div>
  );
}

export default function App() { return <BrowserRouter><TransactionProvider><CreateProposalDraftProvider><AppContent /></CreateProposalDraftProvider></TransactionProvider></BrowserRouter>; }
