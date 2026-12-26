import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { exactTokenDecimal, formatTokenAmount } from "../data/formatBUD";
import "./TokenAmount.css";

// Shared across adjacent triggers: removing a portal can uncover any of them.
let hoverDismissed = false;

type TokenAmountProps = {
  rawAmount: string | bigint;
  symbol?: string;
  decimals?: number;
};

export default function TokenAmount({ rawAmount, symbol = "BUD", decimals = 18 }: TokenAmountProps) {
  if (typeof rawAmount === "string" && rawAmount.trim() === "") throw new Error("Thiếu giá trị token chính xác.");
  const amounts = useMemo(() => ({
    compact: formatTokenAmount(rawAmount, symbol, decimals),
    full: formatTokenAmount(rawAmount, symbol, decimals, false),
    canonical: exactTokenDecimal(rawAmount, decimals),
  }), [rawAmount, symbol, decimals]);
  const id = useId();
  const trigger = useRef<HTMLSpanElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const pointerInside = useRef(false);
  const openOnPointerDown = useRef<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 16, top: 16 });
  const copyRequest = useRef(0);
  const [copyResult, setCopyResult] = useState<{ amounts: typeof amounts; status: "success" | "error" } | null>(null);
  const copyStatus = copyResult?.amounts === amounts ? copyResult.status : "idle";

  useEffect(() => () => { copyRequest.current++; }, [amounts]);

  function cancelClose() {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
  }

  function show() {
    cancelClose();
    setOpen(true);
  }

  function dismiss() {
    cancelClose();
    pointerInside.current = false;
    setOpen(false);
    copyRequest.current++;
    setCopyResult(null);
  }

  function scheduleClose() {
    cancelClose();
    // Bridge the physical gap between the inline trigger and its portal.
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = undefined;
      const focused = document.activeElement;
      if (!pointerInside.current && !trigger.current?.contains(focused) && !popover.current?.contains(focused)) {
        dismiss();
      }
    }, 180);
  }

  useEffect(() => () => {
    window.clearTimeout(closeTimer.current);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    function reposition() {
      if (!trigger.current || !popover.current) return;
      const anchor = trigger.current.getBoundingClientRect();
      const panel = popover.current.getBoundingClientRect();
      const margin = 16;
      const gap = 8;
      const left = Math.max(margin, Math.min(anchor.left, window.innerWidth - panel.width - margin));
      const below = anchor.bottom + gap;
      const preferredTop = below + panel.height <= window.innerHeight - margin
        ? below : anchor.top - panel.height - gap;
      const top = Math.max(margin, Math.min(preferredTop, window.innerHeight - panel.height - margin));
      setPosition(previous => previous.left === left && previous.top === top ? previous : { left, top });
    }
    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, amounts.full, copyStatus]);

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !trigger.current?.contains(event.target) && !popover.current?.contains(event.target)) {
        dismiss();
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      hoverDismissed = true;
      if (popover.current?.contains(document.activeElement)) trigger.current?.focus();
      dismiss();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("click", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function copy() {
    const current = ++copyRequest.current;
    setCopyResult(null);
    try {
      await navigator.clipboard.writeText(amounts.canonical);
      if (current === copyRequest.current) setCopyResult({ amounts, status: "success" });
    } catch {
      if (current === copyRequest.current) setCopyResult({ amounts, status: "error" });
    }
  }

  return <>
    <span
      ref={trigger}
      className="token-amount"
      tabIndex={0}
      role="button"
      aria-expanded={open}
      aria-haspopup="dialog"
      aria-controls={open ? id : undefined}
      onFocus={show}
      onBlur={scheduleClose}
      onPointerEnter={event => {
        if (event.pointerType === "touch") return;
        pointerInside.current = true;
        if (!hoverDismissed) show();
      }}
      onPointerMove={event => {
        // After Escape, only actual motion re-arms hover; focus/click stay explicit.
        if (!hoverDismissed || event.pointerType === "touch" || (event.movementX === 0 && event.movementY === 0)) return;
        hoverDismissed = false;
        pointerInside.current = true;
        show();
      }}
      onPointerLeave={() => {
        pointerInside.current = false;
        scheduleClose();
      }}
      onPointerDown={() => { openOnPointerDown.current = open; }}
      onClick={() => {
        const wasOpen = openOnPointerDown.current ?? open;
        openOnPointerDown.current = null;
        if (wasOpen) dismiss();
        else show();
      }}
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (open) dismiss();
          else show();
        }
        if (event.key === "Tab" && !event.shiftKey && open) {
          event.preventDefault();
          popover.current?.querySelector("button")?.focus();
        }
      }}
    >{amounts.compact}</span>
    {open && createPortal(<div
      ref={popover}
      id={id}
      role="dialog"
      aria-labelledby={`${id}-label`}
      className="token-amount-popover"
      style={position}
      onPointerEnter={() => {
        pointerInside.current = true;
        cancelClose();
      }}
      onPointerLeave={() => {
        pointerInside.current = false;
        scheduleClose();
      }}
      onFocus={cancelClose}
      onBlur={scheduleClose}
    >
      <div id={`${id}-label`} className="token-amount-popover__label">Giá trị chính xác</div>
      <div className="token-amount-popover__value">{amounts.full}</div>
      <button
        type="button"
        className="token-amount-popover__copy"
        tabIndex={-1}
        onClick={copy}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          // Resume native forward traversal at the inline amount, not the end of body.
          if (event.shiftKey) event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}
      >Sao chép</button>
      <div role="status" aria-live="polite" className="token-amount-popover__status">
        {copyStatus === "success" ? "Đã sao chép" : copyStatus === "error" ? "Không thể sao chép. Vui lòng thử lại." : ""}
      </div>
    </div>, document.body)}
  </>;
}
