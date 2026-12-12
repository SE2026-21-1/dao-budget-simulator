import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router";
import { deployment } from "../chain/config";
import { useWallet } from "../chain/wallet";

const walletPath = "M3 8V5l13-3v3M21 11h-6v5h6";

export default function WalletAccountMenu() {
  const wallet = useWallet();
  const location = useLocation();
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const account = wallet.account;
  const session = useMemo(() => ({ account, locationKey: location.key }), [account, location.key]);
  const [openSession, setOpenSession] = useState<typeof session | null>(null);
  const open = openSession === session;
  const copyRequest = useRef(0);
  const [feedback, setFeedback] = useState("");
  const selectedWallet = wallet.wallets.find(({ id }) => id === wallet.selectedWalletId) ?? wallet.wallets[0];

  const invalidateCopy = useCallback(() => { copyRequest.current++; }, []);
  const close = useCallback(() => { invalidateCopy(); setOpenSession(null); }, [invalidateCopy]);
  useEffect(() => invalidateCopy, [session, invalidateCopy]);

  useLayoutEffect(() => {
    if (!open || !account || !panel.current || !trigger.current) return;
    const place = () => {
      if (!panel.current || !trigger.current) return;
      const anchor = trigger.current.getBoundingClientRect();
      const bounds = panel.current.getBoundingClientRect();
      panel.current.style.left = `${Math.max(14, Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - 14))}px`;
      panel.current.style.top = `${Math.max(14, Math.min(anchor.bottom + 8, window.innerHeight - bounds.height - 14))}px`;
    };
    place();
    copyButton.current?.focus({ preventScroll: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(panel.current);
    observer?.observe(trigger.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, account]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !trigger.current?.contains(event.target)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("click", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("click", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open, close]);

  const copyAddress = async () => {
    if (!account) return;
    const request = ++copyRequest.current;
    setFeedback("");
    try {
      await navigator.clipboard.writeText(account);
      if (request === copyRequest.current) setFeedback("Đã sao chép địa chỉ ví.");
    } catch {
      if (request === copyRequest.current) setFeedback("Không sao chép được địa chỉ ví. Hãy sao chép địa chỉ trong tiện ích ví.");
    }
  };

  return <div className="wallet-account-menu">
    {account ? <button ref={trigger} type="button" className="header-wallet btn wallet-account-menu__trigger" aria-expanded={open} aria-controls={panelId} aria-label={`Ví ${account.slice(0, 6)}…${account.slice(-4)}`} onKeyDown={(event) => {
      if (open && event.key === "Tab" && !event.shiftKey) { event.preventDefault(); copyButton.current?.focus(); }
    }} onClick={() => { invalidateCopy(); setFeedback(""); setOpenSession(open ? null : session); }}>
      {account.slice(0, 6)}…{account.slice(-4)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button> : <button ref={trigger} className="header-wallet btn" type="button" onClick={() => void (wallet.wallets.length ? wallet.connect() : wallet.discover())} disabled={wallet.busy || wallet.disconnecting}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2" /><path d={walletPath} /></svg>{wallet.disconnecting ? "Đang ngắt kết nối…" : wallet.busy ? "Đang chờ ví…" : "Kết nối ví"}
    </button>}
    {open && account && createPortal(<div ref={panel} id={panelId} className="wallet-account-menu__panel" role="group" aria-label="Quản lý ví">
      <div className="wallet-account-menu__identity"><svg className="wallet-account-menu__icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2" /><path d={walletPath} /></svg><div><strong>{selectedWallet?.name ?? "Ví EVM"}</strong><small>Ví đang kết nối</small></div><span className="wallet-account-menu__dot" aria-hidden="true" /></div>
      <div className="wallet-account-menu__address"><div className="wallet-account-menu__address-row"><code title={account}>{account.slice(0, 7)}…{account.slice(-5)}</code><button ref={copyButton} type="button" className="wallet-account-menu__copy" aria-label="Sao chép địa chỉ ví" onKeyDown={(event) => {
        if (event.key === "Tab" && event.shiftKey) { event.preventDefault(); trigger.current?.focus(); }
      }} onClick={() => void copyAddress()}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></svg></button></div><span className="wallet-account-menu__network">Chain {wallet.chainId ?? "chưa đọc được"} · {deployment ? `${deployment.chain.name} (Chain ${deployment.chainId}) · ${wallet.chainId === deployment.chainId ? "Đúng mạng" : "Sai mạng"}` : "Chưa cấu hình mạng đích"}</span></div>
      <hr />
      <Link className="wallet-account-menu__action" to="/governance#wallet-panel" onClick={close}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M21 11h-6v5h6" /></svg>Quản lý ví<svg className="wallet-account-menu__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></Link>
      <button type="button" className="wallet-account-menu__action" onClick={() => { copyRequest.current++; setFeedback(`Mở tiện ích ${selectedWallet?.name ?? "ví"}, chọn tài khoản đã được cấp quyền cho trang này trong phần kết nối của trang, hoặc cấp quyền cho tài khoản muốn dùng. Chỉ đổi tài khoản đang chọn trong tiện ích có thể chưa đổi tài khoản của trang. Trang sẽ cập nhật khi ví thông báo thay đổi; nếu chưa cập nhật, hãy ngắt kết nối rồi kết nối lại.`); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4" /></svg>Đổi tài khoản<svg className="wallet-account-menu__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
      <hr />
      <button type="button" className="wallet-account-menu__action wallet-account-menu__action--danger" disabled={wallet.disconnecting} onClick={() => { close(); trigger.current?.focus(); void wallet.disconnect(); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5m5 5H3M15 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5" /></svg>Ngắt kết nối ví</button>
      <p className="wallet-account-menu__feedback" role="status" aria-live="polite" aria-atomic="true">{feedback}</p>
    </div>, document.body)}
  </div>;
}
