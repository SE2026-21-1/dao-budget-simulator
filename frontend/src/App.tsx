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
  { to: "/", label: "Tổng quan", end: true, icon: "m3 10 9-7 9 7v10H15v-8H9v8H3z" },
  { to: "/proposals", label: "Đề xuất", end: true, icon: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" },
  { to: "/proposals/new", label: "Tạo đề xuất", end: true, icon: "M12 5v14M5 12h14" },
  { to: "/treasury", label: "Ngân quỹ", end: true, icon: "M5 5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 8V5l13-3v3M21 11h-6v5h6" },
  { to: "/governance", label: "Quản trị", end: true, icon: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11zM9 12l2 2 4-4" },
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
          <span className="editorial-topbar__coming-soon nav"><svg className="nav-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 19V9M10 19V4M16 19v-6M22 19V7" /></svg>Mô phỏng <span className="coming-soon-badge soon">Sắp có</span></span>
          <span className="editorial-topbar__coming-soon nav"><svg className="nav-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v16M12 5C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 1z" /></svg>API Docs <span className="coming-soon-badge soon">Sắp có</span></span>
        </nav>
        <div className="editorial-topbar__right wallet">
          <span className="network-indicator fixture" title={`Mạng ví: ${wallet.chainId ?? "Chưa đọc được"}`}>{deployment ? deployment.chain.name : apiBaseUrl ? "API · Chỉ đọc" : "Fixture BE01"}</span>
          <span className={`connection-status ${wallet.account ? deployment && wallet.chainId !== deployment.chainId ? "connection-status--wrong" : "connection-status--connected" : ""}`}><span aria-hidden="true" />
            {wallet.account ? deployment && wallet.chainId !== deployment.chainId ? "Sai mạng" : "Đã kết nối" : "Chưa kết nối"}
          </span>
          {wallet.account ? <Link className="header-wallet btn" to="/governance" title={`Xem ví ${wallet.account}`}>{wallet.account.slice(0, 6)}…{wallet.account.slice(-4)}</Link> :
            <button className="header-wallet btn" type="button" onClick={() => void (wallet.wallets.length ? wallet.connect() : wallet.discover())} disabled={wallet.busy}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 8V5l13-3v3M21 11h-6v5h6" /></svg>{wallet.busy ? "Đang chờ ví…" : "Kết nối ví"}</button>}
        </div>
        </div>
      </header>
      <div className="editorial-app-body">
        <main className="editorial-main-content shell" id="main-content" tabIndex={-1}>
          <div className="demo-banner warning" role="note">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7h.01" /></svg>
            <span><strong>{apiBaseUrl ? "Dữ liệu API" : "Dữ liệu mô phỏng"}</strong>{" \u00a0·\u00a0 "}
            {apiBaseUrl
              ? configurationError ?? (deployment ? "Đang đọc API TV2 theo deployment đã cấu hình." : "Đang đọc API TV2; cấu hình RPC và địa chỉ contract để bật giao dịch ví.")
              : "Đang xem fixture BE01; giao dịch với dữ liệu này bị khóa."}</span>
          </div>
          <div ref={layout} className={`app-route-layout${location.pathname === "/" ? " app-route-layout--dashboard dashboard" : ""}`}>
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
          <aside ref={statusSidebar} className="app-status-sidebar side" aria-label="Trạng thái hệ thống"><ApiHealth /></aside>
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
