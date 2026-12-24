// Content script: find BB's reasoning detail blocks, wait for the text to
// settle, translate English reasoning into Russian and show a block after
// the original. The original stays untouched.

import { isRussian, translateMessage } from "./translate";

const DETAIL_SELECTOR = "div.max-h-80.overflow-auto.border-l";
const ATTR = "data-auto-translate-ru";
const STYLE_ID = "auto-translate-ru-style";
const SETTLE_MS = 2500;
const MAX_TEXT = 20_000;

interface State {
  timer?: number;
  controller?: AbortController;
  lastText: string;
  translatedFor: string;
  block: HTMLElement | null;
}

const cache = new Map<string, string>();

function textOf(detail: HTMLElement): string {
  const preview = detail.querySelector("[data-markdown-preview]");
  return ((preview ?? detail).textContent ?? "").trim();
}

function isReasoningDetail(element: Element): element is HTMLElement {
  if (!(element instanceof HTMLElement) || element.tagName !== "DIV") return false;
  if (element.hasAttribute(ATTR) || element.closest(`[${ATTR}]`)) return false;
  if (
    !element.classList.contains("max-h-80") ||
    !element.classList.contains("overflow-auto") ||
    !element.classList.contains("border-l")
  )
    return false;
  return (
    element.closest('[data-timeline-row-id*=":op:reasoning:"]') !== null ||
    element.querySelector("[data-markdown-preview]") !== null ||
    (element.classList.contains("whitespace-pre-wrap") &&
      element.classList.contains("text-muted-foreground"))
  );
}

function makeBlock(detail: HTMLElement): HTMLElement {
  const block = document.createElement("div");
  block.setAttribute(ATTR, "");
  block.className =
    "mt-1 mb-1 rounded-md border border-border bg-muted/30 p-2 text-xs";
  const label = document.createElement("div");
  label.textContent = "Перевод размышлений";
  label.className = "mb-1 text-[11px] font-medium text-muted-foreground";
  const body = document.createElement("div");
  body.className = "whitespace-pre-wrap break-words";
  block.append(label, body);
  detail.parentElement?.insertBefore(block, detail.nextSibling);
  return block;
}

export function mount({ signal }: { signal: AbortSignal }): () => void {
  const states = new Map<HTMLElement, State>();
  const style = document.createElement("style");
  style.id = STYLE_ID;
  document.head?.append(style);

  async function translate(state: State, detail: HTMLElement, text: string) {
    state.controller?.abort();
    const controller = new AbortController();
    state.controller = controller;
    const cached = cache.get(text);
    if (typeof cached === "string") {
      show(state, detail, text, cached);
      return;
    }
    try {
      const ru = await translateMessage(text, controller.signal);
      if (controller.signal.aborted) return;
      if (cache.size > 200) cache.clear();
      cache.set(text, ru);
      show(state, detail, text, ru);
    } catch {
      if (!controller.signal.aborted) state.block?.remove();
    }
  }

  function show(
    state: State,
    detail: HTMLElement,
    text: string,
    ru: string,
  ) {
    state.translatedFor = text;
    if (!ru) {
      state.block?.remove();
      state.block = null;
      return;
    }
    if (!state.block || !state.block.isConnected)
      state.block = makeBlock(detail);
    const body = state.block.lastElementChild as HTMLElement;
    body.textContent = ru;
  }

  function scan() {
    for (const [detail, state] of states) {
      if (!detail.isConnected) {
        state.controller?.abort();
        if (state.timer) clearTimeout(state.timer);
        state.block?.remove();
        states.delete(detail);
      }
    }
    for (const element of document.querySelectorAll(DETAIL_SELECTOR)) {
      if (!isReasoningDetail(element) || states.has(element)) continue;
      states.set(element, { lastText: "", translatedFor: "", block: null });
    }
    for (const [detail, state] of states) {
      const text = textOf(detail);
      if (!text || text === state.lastText) continue;
      state.lastText = text;
      if (text.length > MAX_TEXT || isRussian(text)) continue;
      if (state.timer) clearTimeout(state.timer);
      state.timer = window.setTimeout(() => {
        state.timer = undefined;
        if (detail.isConnected && text === textOf(detail))
          void translate(state, detail, text);
      }, SETTLE_MS);
    }
  }

  let scanTimer: number | undefined;
  function scheduleScan() {
    if (signal.aborted || scanTimer !== undefined) return;
    scanTimer = window.setTimeout(() => {
      scanTimer = undefined;
      scan();
    }, 200);
  }

  scan();
  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.body ?? document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  signal.addEventListener("abort", () => {
    if (scanTimer !== undefined) clearTimeout(scanTimer);
    observer.disconnect();
    for (const [, state] of states) {
      state.controller?.abort();
      if (state.timer) clearTimeout(state.timer);
      state.block?.remove();
    }
    states.clear();
    style.remove();
  });
  return () => {};
}
