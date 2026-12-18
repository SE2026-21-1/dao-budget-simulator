// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TokenAmount from "./TokenAmount";
import { deferred } from "../test/deferred";

let root: Root;
let container: HTMLDivElement;
let clipboardDescriptor: PropertyDescriptor | undefined;
const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  else Reflect.deleteProperty(navigator, "clipboard");
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderAmount(rawAmount: string | bigint = "1234567890123456789", symbol?: string, decimals?: number) {
  await act(async () => root.render(<TokenAmount rawAmount={rawAmount} symbol={symbol} decimals={decimals} />));
  return container.querySelector<HTMLSpanElement>(".token-amount")!;
}

function dialog() {
  return document.body.querySelector<HTMLDivElement>('[role="dialog"]');
}

function pointer(element: Element, type: string, pointerType = "mouse", relatedTarget: EventTarget | null = null) {
  element.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, relatedTarget, movementX: type === "pointermove" ? 1 : 0 }));
}

function key(element: Element, value: string, shiftKey = false) {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, shiftKey }));
}

it("opens a body portal on hover with the localized, unrounded exact amount", async () => {
  const trigger = await renderAmount();
  expect(trigger.textContent).not.toContain("≈");
  expect(trigger.getAttribute("title")).toBeNull();
  expect(trigger.getAttribute("role")).toBe("button");
  expect(trigger.tabIndex).toBe(0);
  expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  await act(async () => pointer(trigger, "pointerover", "mouse", document.body));
  await act(async () => pointer(trigger, "pointermove"));
  const panel = dialog()!;
  expect(panel.parentElement).toBe(document.body);
  expect(container.contains(panel)).toBe(false);
  expect(panel.querySelector(".token-amount-popover__label")?.textContent).toBe("Giá trị chính xác");
  expect(panel.querySelector(".token-amount-popover__value")?.textContent).toBe("1,234567890123456789 BUD");
  expect(trigger.getAttribute("aria-controls")).toBe(panel.id);
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
});

it("opens on focus, lets the keyboard reach copy, and restores focus on Escape", async () => {
  const trigger = await renderAmount();
  await act(async () => trigger.focus());
  expect(dialog()).not.toBeNull();
  await act(async () => key(trigger, "Tab"));
  const button = dialog()!.querySelector("button")!;
  expect(document.activeElement).toBe(button);
  await act(async () => key(button, "Tab", true));
  expect(document.activeElement).toBe(trigger);
  await act(async () => key(trigger, "Tab"));
  await act(async () => key(button, "Escape"));
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  await act(async () => key(trigger, "Enter"));
  expect(dialog()).not.toBeNull();
  await act(async () => key(trigger, " "));
  expect(dialog()).toBeNull();
});

it("ignores stationary hover after Copy and Escape, but accepts the next intentional interaction", async () => {
  await act(async () => root.render(<>
    <TokenAmount rawAmount="1234567890123456789" />
    <TokenAmount rawAmount="1" />
  </>));
  const [first, next] = container.querySelectorAll<HTMLSpanElement>(".token-amount");
  await act(async () => first.focus());
  await act(async () => key(first, "Tab"));
  const copy = dialog()!.querySelector<HTMLButtonElement>("button")!;
  await act(async () => copy.click());
  expect(writeText).toHaveBeenCalledExactlyOnceWith("1.234567890123456789");
  await act(async () => key(copy, "Escape"));
  expect(document.activeElement).toBe(first);
  await act(async () => {
    pointer(next, "pointerover", "mouse", copy);
    next.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", movementX: 0, movementY: 0 }));
  });
  expect(dialog()).toBeNull();
  await act(async () => pointer(next, "pointermove"));
  expect(dialog()!.textContent).toContain("0,000000000000000001 BUD");
  await act(async () => key(first, "Escape"));
  await act(async () => next.focus());
  expect(dialog()).not.toBeNull();
});

it("toggles on touch taps even when the first tap also focuses the trigger", async () => {
  const trigger = await renderAmount();
  await act(async () => pointer(trigger, "pointerover", "touch", document.body));
  expect(dialog()).toBeNull();
  await act(async () => {
    pointer(trigger, "pointerdown", "touch");
    trigger.focus();
    pointer(trigger, "pointerup", "touch");
    trigger.click();
  });
  expect(dialog()).not.toBeNull();
  await act(async () => {
    pointer(trigger, "pointerdown", "touch");
    pointer(trigger, "pointerup", "touch");
    trigger.click();
  });
  expect(dialog()).toBeNull();
});

it("keeps the portal open across the pointer gap so its copy button can be used", async () => {
  vi.useFakeTimers();
  const trigger = await renderAmount();
  await act(async () => pointer(trigger, "pointerover", "mouse", document.body));
  await act(async () => pointer(trigger, "pointermove"));
  const panel = dialog()!;
  await act(async () => {
    pointer(trigger, "pointerout", "mouse", document.body);
    vi.advanceTimersByTime(100);
    pointer(panel, "pointerover", "mouse", document.body);
    vi.advanceTimersByTime(200);
  });
  expect(dialog()).toBe(panel);
  await act(async () => panel.querySelector<HTMLButtonElement>("button")!.click());
  expect(writeText).toHaveBeenCalledWith("1.234567890123456789");
  expect(panel.querySelector('[role="status"]')?.textContent).toBe("Đã sao chép");
  await act(async () => {
    pointer(panel, "pointerout", "mouse", document.body);
    vi.advanceTimersByTime(180);
  });
  expect(dialog()).toBeNull();
});

it("copies the canonical uint256 decimal without grouping, rounding, or symbol", async () => {
  const trigger = await renderAmount((1n << 256n) - 1n);
  await act(async () => trigger.focus());
  expect(dialog()!.querySelector(".token-amount-popover__value")?.textContent).toBe(
    "115.792.089.237.316.195.423.570.985.008.687.907.853.269.984.665.640.564.039.457,584007913129639935 BUD",
  );
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  expect(writeText).toHaveBeenCalledExactlyOnceWith(
    "115792089237316195423570985008687907853269984665640564039457.584007913129639935",
  );
});

it("uses the token's own symbol and decimals and trims canonical trailing zeroes", async () => {
  const trigger = await renderAmount("1234500", "USDC", 6);
  await act(async () => trigger.focus());
  expect(dialog()!.querySelector(".token-amount-popover__value")?.textContent).toBe("1,2345 USDC");
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  expect(writeText).toHaveBeenCalledExactlyOnceWith("1.2345");
});

it("announces clipboard failures instead of claiming success", async () => {
  writeText.mockRejectedValue(new Error("Clipboard permission denied"));
  const trigger = await renderAmount();
  await act(async () => trigger.focus());
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  expect(dialog()!.querySelector('[role="status"]')?.textContent).toBe("Không thể sao chép. Vui lòng thử lại.");
});

it("clears copy feedback when the displayed exact amount changes", async () => {
  const trigger = await renderAmount("1");
  await act(async () => trigger.focus());
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  expect(dialog()!.querySelector('[role="status"]')?.textContent).toBe("Đã sao chép");
  await renderAmount("2");
  expect(dialog()!.querySelector(".token-amount-popover__value")?.textContent).toBe("0,000000000000000002 BUD");
  expect(dialog()!.querySelector('[role="status"]')?.textContent).toBe("");
});

it.each(["success", "error"])("ignores a stale copy %s after an exact amount change", async outcome => {
  const pending = deferred<void>();
  writeText.mockReturnValueOnce(pending.promise);
  const trigger = await renderAmount("1");
  await act(async () => trigger.focus());
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  expect(writeText).toHaveBeenLastCalledWith("0.000000000000000001");
  await renderAmount("2");
  await act(async () => {
    if (outcome === "success") pending.resolve();
    else pending.reject(new Error("Old clipboard denied"));
  });
  expect(dialog()!.querySelector('[role="status"]')?.textContent).toBe("");
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  expect(writeText).toHaveBeenLastCalledWith("0.000000000000000002");
  expect(dialog()!.querySelector('[role="status"]')?.textContent).toBe("Đã sao chép");
});

it("ignores an older copy result when a newer copy has already completed", async () => {
  const pending = deferred<void>();
  writeText.mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new Error("New clipboard denied"));
  const trigger = await renderAmount();
  await act(async () => trigger.focus());
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  await act(async () => pending.resolve());
  expect(dialog()!.querySelector('[role="status"]')?.textContent).toBe("Không thể sao chép. Vui lòng thử lại.");
});

it.each(["Escape", "outside", "timer", "unmount"])("ignores pending clipboard completion after %s and reopening", async dismissal => {
  if (dismissal === "timer") vi.useFakeTimers();
  const pending = deferred<void>();
  writeText.mockReturnValueOnce(pending.promise);
  let trigger = await renderAmount();
  await act(async () => trigger.focus());
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  await act(async () => {
    if (dismissal === "Escape") key(trigger, "Escape");
    else if (dismissal === "outside") document.body.click();
    else if (dismissal === "unmount") root.render(null);
    else { trigger.blur(); vi.advanceTimersByTime(180); }
  });
  expect(dialog()).toBeNull();
  await act(async () => pending.resolve());
  if (dismissal === "unmount") trigger = await renderAmount();
  await act(async () => {
    if (document.activeElement === trigger) key(trigger, "Enter");
    else trigger.focus();
  });
  expect(dialog()!.querySelector('[role="status"]')?.textContent).toBe("");
  await act(async () => dialog()!.querySelector<HTMLButtonElement>("button")!.click());
  expect(dialog()!.querySelector('[role="status"]')?.textContent).toBe("Đã sao chép");
});

it("closes on an outside click", async () => {
  const trigger = await renderAmount();
  await act(async () => trigger.focus());
  await act(async () => document.body.click());
  expect(dialog()).toBeNull();
});

it("repositions on scroll and resize while clamping to the viewport", async () => {
  vi.stubGlobal("innerWidth", 360);
  vi.stubGlobal("innerHeight", 300);
  let anchorLeft = 330;
  const measure = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("token-amount")) {
      return { left: anchorLeft, right: anchorLeft + 20, top: 250, bottom: 270, width: 20, height: 20, x: anchorLeft, y: 250, toJSON() {} };
    }
    return { left: 0, right: 200, top: 0, bottom: 100, width: 200, height: 100, x: 0, y: 0, toJSON() {} };
  });
  const trigger = await renderAmount();
  await act(async () => trigger.focus());
  expect(dialog()!.style.left).toBe("144px");
  expect(dialog()!.style.top).toBe("142px");
  anchorLeft = 20;
  await act(async () => window.dispatchEvent(new Event("scroll")));
  expect(dialog()!.style.left).toBe("20px");
  anchorLeft = -20;
  await act(async () => window.dispatchEvent(new Event("resize")));
  expect(dialog()!.style.left).toBe("16px");
  measure.mockClear();
  await act(async () => root.render(null));
  window.dispatchEvent(new Event("resize"));
  window.dispatchEvent(new Event("scroll"));
  expect(measure).not.toHaveBeenCalled();
});

it("cleans up a pending hover-close timer when unmounted", async () => {
  vi.useFakeTimers();
  const trigger = await renderAmount();
  await act(async () => pointer(trigger, "pointerover", "mouse", document.body));
  await act(async () => pointer(trigger, "pointermove"));
  await act(async () => pointer(trigger, "pointerout", "mouse", document.body));
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  await act(async () => root.render(null));
  expect(vi.getTimerCount()).toBe(0);
  expect(dialog()).toBeNull();
});

it.each([undefined, null, "", "not-an-amount"])("does not silently replace invalid or missing raw amount %s with zero", async value => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(act(async () => {
    root.render(<TokenAmount rawAmount={value as unknown as string} />);
  })).rejects.toThrow();
  expect(container.textContent).toBe("");
  expect(dialog()).toBeNull();
});
