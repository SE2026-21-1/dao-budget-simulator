import { useEffect, useRef, useState } from "react";

export default function GovernanceAddress({ address, label, href }: { address: string; label: string; href?: string }) {
  const request = useRef(0);
  const [result, setResult] = useState<{ address: string; message: string } | null>(null);
  useEffect(() => () => { request.current++; }, [address]);
  const display = <><span aria-hidden="true">{address.slice(0, 8)}…{address.slice(-6)}</span><span className="sr-only">{address}</span></>;
  async function copy() {
    const current = ++request.current;
    setResult(null);
    try {
      await navigator.clipboard.writeText(address);
      if (current === request.current) setResult({ address, message: "Đã sao chép địa chỉ đầy đủ." });
    } catch {
      if (current === request.current) setResult({ address, message: "Không sao chép được. Vui lòng thử lại." });
    }
  }
  return <div className="governance-accountline">
    {href ? <a className="governance-address" href={href} target="_blank" rel="noreferrer" title={address} aria-label={`${label}: ${address}`}>{display}</a> : <code className="governance-address" title={address}>{display}</code>}
    <button type="button" className="governance-copy" aria-label={`Sao chép ${label}: ${address}`} onClick={() => void copy()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8h12v12H8z M16 8V4H4v12h4" /></svg></button>
    <span className="governance-copy-feedback" role="status" aria-atomic="true">{result?.address === address ? result.message : ""}</span>
  </div>;
}
