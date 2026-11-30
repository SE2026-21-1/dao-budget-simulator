import { useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from "react-router";
import DashboardPage from "./pages/DashboardPage";
import ProposalListPage from "./pages/ProposalListPage";
import ProposalDetailPage from "./pages/ProposalDetailPage";
import CreateProposalPage from "./pages/CreateProposalPage";
import WalletPanel from "./components/WalletPanel";
import { useWallet } from "./chain/wallet";
import { apiBaseUrl, configurationError, deployment } from "./chain/config";
import ApiHealth from "./components/ApiHealth";
import TreasuryPage from "./pages/TreasuryPage";
import GovernancePage from "./pages/GovernancePage";
import daoLogo from "./assets/dao-logo.png";

const navigation = [
  { to: "/", label: "Tổng quan", end: true, icon: "m3 10 9-7 9 7v10H15v-7H9v7H3Z" },
  { to: "/proposals", label: "Đề xuất", end: true, icon: "M6 3h9l4 4v14H6ZM14 3v5h5M9 12h7M9 16h7" },
  { to: "/proposals/new", label: "Tạo đề xuất", end: true, icon: "M12 5v14M5 12h14" },
  { to: "/treasury", label: "Ngân quỹ", end: true, icon: "M3 5h16v4H3ZM3 9h18v12H3ZM16 13h5v4h-5Z" },
  { to: "/governance", label: "Quản trị", end: true, icon: "m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6ZM8 12l3 3 5-6" },
];

function AppContent() {
  const wallet = useWallet();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const layout = useRef<HTMLDivElement>(null);
  const statusSidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    const sidebar = statusSidebar.current;
    if (!sidebar || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      layout.current?.style.setProperty("--system-status-height", `${sidebar.getBoundingClientRect().height}px`);
    });
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="editorial-app-shell">
      <a className="skip-link" href="#main-content">Đến nội dung chính</a>
      <header className="editorial-topbar" onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}>
        <div className="editorial-topbar__left">
          <NavLink to="/" className="editorial-brand" aria-label="DAO Budget Simulator - Trang chủ">
            <img src={daoLogo} width="48" height="48" alt="Logo DAO Budget Simulator" />
            <span className="editorial-brand__text"><b>DAO</b> <span className="editorial-brand__budget">Budget</span> <span className="editorial-brand__simulator">Simulator</span></span>
          </NavLink>
        </div>
        <button ref={menuButton} className="navigation-toggle" type="button" aria-label="Menu điều hướng" aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen((open) => !open)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <nav id="primary-navigation" className={`editorial-topbar__tabs${menuOpen ? " is-open" : ""}`} aria-label="Điều hướng chính">
          {navigation.map(({ to, label, end, icon }) => (
            <NavLink key={to} to={to} end={end} onClick={() => {
              setMenuOpen(false);
              if (menuOpen) menuButton.current?.focus();
            }} className={({ isActive }) =>
              `editorial-topbar__tab${to === "/proposals/new" ? " nav-create-link" : ""} ${isActive ? "editorial-topbar__tab--active" : ""}`
            }><svg className="nav-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>{label}</NavLink>
          ))}
          <span className="editorial-topbar__coming-soon"><svg className="nav-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 13h4v8H3ZM10 4h4v17h-4ZM17 9h4v12h-4Z" /></svg>Mô phỏng <span className="coming-soon-badge">Sắp có</span></span>
          <span className="editorial-topbar__coming-soon"><svg className="nav-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m3 4 6-1 6 2 6-1v17l-6 1-6-2-6 1ZM9 3v17M15 5v17" /></svg>API Docs <span className="coming-soon-badge">Sắp có</span></span>
        </nav>
        <div className="editorial-topbar__right">
          <span className="network-indicator" title={`Mạng ví: ${wallet.chainId ?? "Chưa đọc được"}`}>{deployment ? deployment.chain.name : apiBaseUrl ? "API · Chỉ đọc" : "Fixture BE01"}</span>
          <span className={`connection-status ${wallet.account ? deployment && wallet.chainId !== deployment.chainId ? "connection-status--wrong" : "connection-status--connected" : ""}`}><span aria-hidden="true" />
            {wallet.account ? deployment && wallet.chainId !== deployment.chainId ? "Sai mạng" : "Đã kết nối" : "Chưa kết nối"}
          </span>
          {wallet.account ? <Link className="header-wallet" to="/governance" title={`Xem ví ${wallet.account}`}>{wallet.account.slice(0, 6)}…{wallet.account.slice(-4)}</Link> :
            <button className="header-wallet" type="button" onClick={() => void (wallet.wallets.length ? wallet.connect() : wallet.discover())} disabled={wallet.busy}>{wallet.busy ? "Đang chờ ví…" : "Kết nối ví"}</button>}
        </div>
      </header>
      <div className="editorial-app-body">
        <main className="editorial-main-content" id="main-content" tabIndex={-1}>
          <div className="demo-banner" role="note">
            <span className="demo-banner__dot" aria-hidden="true" />
            <strong>{apiBaseUrl ? "Dữ liệu API" : "Dữ liệu mô phỏng"}</strong>
            <span>{apiBaseUrl
              ? configurationError ?? (deployment ? "Đang đọc API TV2 theo deployment đã cấu hình." : "Đang đọc API TV2; cấu hình RPC và địa chỉ contract để bật giao dịch ví.")
              : "Đang xem fixture BE01; giao dịch với dữ liệu này bị khóa."}</span>
          </div>
          <div ref={layout} className={`app-route-layout${location.pathname === "/" ? " app-route-layout--dashboard" : ""}`}>
          <div className="app-route-content">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/proposals" element={<ProposalListPage />} />
            <Route path="/proposals/new" element={<CreateProposalPage />} />
            <Route path="/treasury" element={<TreasuryPage />} />
            <Route path="/governance" element={<GovernancePage />} />
            <Route path="/proposals/:id" element={<ProposalDetailPage />} />
            <Route path="*" element={<div className="panel"><h1>Không tìm thấy trang</h1><p>Đường dẫn này không tồn tại.</p><NavLink to="/">Về tổng quan</NavLink></div>} />
          </Routes>
          </div>
          <aside ref={statusSidebar} className="app-status-sidebar" aria-label="Trạng thái hệ thống"><ApiHealth /></aside>
          </div>
          <section className="explorer-wallet" id="wallet-panel" aria-label="Ví và quyền biểu quyết">
            <div className="explorer-wallet__heading"><h2>Ví & quyền biểu quyết</h2><p>Thông tin tài khoản, mạng và ủy quyền GOV</p></div>
            <WalletPanel />
          </section>
          <footer className="editorial-footer"><strong>DAO Budget Simulator</strong><span>Giao diện đang phát triển · {deployment ? deployment.chain.name : apiBaseUrl ? "API · Chỉ đọc" : "Fixture BE01"}</span></footer>
        </main>
      </div>
    </div>
  );
}

export default function App() { return <BrowserRouter><AppContent /></BrowserRouter>; }
