// iOS can drop an installed app's page while an outside story is open, then
// load it again on return. The return must look as if the page never left:
//
// 1. On the way out, save what is on screen (`save`).
// 2. On the next load, `paintReturn` puts that picture back, at the same
//    offset, before the first frame. It runs inline, ahead of the app.
// 3. The app starts underneath, hidden, from saved data. When it is complete,
//    `showApp` swaps it in, once. Both hold the same rows, so nothing moves.
//
// The service worker answers that one load from its cache (see sw.js), so
// the picture does not wait for the network.
import { isServer } from "solid-js/web";

import { onNextInput } from "./onNextInput";
import { COVER_ID, KEY, type PageState } from "./paintReturn";

const NAV_HEIGHT = 48;

// The saved state while the picture is up, before the app takes over.
export const returning = () => (isServer ? undefined : window.__return);

const findRow = (root: ParentNode | null, id: string) =>
  root?.querySelector(`[data-place="${CSS.escape(id)}"]`);

// Swap the app in for the picture. Runs in one task, so no frame falls
// between. The reader may have scrolled the picture; keep that too.
export function showApp() {
  const saved = window.__return;
  const cover = document.getElementById(COVER_ID);
  if (!saved || !cover) {
    return;
  }
  window.__return = undefined;
  const top = findRow(cover, saved.row)?.getBoundingClientRect().top;
  cover.remove();
  document.documentElement.classList.remove("returning");
  const row = findRow(document.getElementById("app"), saved.row);
  if (row && top !== undefined) {
    scrollByAtOnce(row.getBoundingClientRect().top - top);
  }
  performance.mark("hn-app-shown");
}

// Give scrolling on back and reload to the browser again. It restores its own
// offset when the load ends; let that pass first.
export function restoreScrollLater() {
  window.addEventListener(
    "load",
    () => setTimeout(() => (history.scrollRestoration = "auto")),
    { once: true }
  );
}

function scrollByAtOnce(top: number) {
  if (Math.abs(top) >= 1) {
    window.scrollBy({ top, behavior: "instant" });
  }
}

// The first row that starts on screen, else the one running in from above.
function rowOnScreen(rows: HTMLElement[]) {
  let above: HTMLElement | undefined;
  for (const row of rows) {
    const { top, height } = row.getBoundingClientRect();
    if (top >= NAV_HEIGHT && height > 0) {
      return top < window.innerHeight ? row : (above ?? row);
    }
    above = row;
  }
  return above;
}

const allRows = () =>
  Array.from(document.querySelectorAll<HTMLElement>("#app [data-place]"));

// Change what the page shows without moving the rows on screen.
export function holdPlace(change: () => void) {
  const row = rowOnScreen(allRows());
  const top = row?.getBoundingClientRect().top;
  change();
  if (row?.isConnected && top !== undefined && window.scrollY > 0) {
    scrollByAtOnce(row.getBoundingClientRect().top - top);
  }
}

// The app's HTML. Rows and threads more than a screen away keep their box but
// lose their content: a long thread is over 1 MB, and this has to be quick.
function picture(app: HTMLElement) {
  const boxes = "[data-comment], [data-place]:not([data-comment] *)";
  const live = app.querySelectorAll<HTMLElement>(boxes);
  const copy = app.cloneNode(true) as HTMLElement;
  const copies = copy.querySelectorAll<HTMLElement>(boxes);
  const screen = window.innerHeight;
  let emptied: HTMLElement | undefined;
  live.forEach((el, i) => {
    if (emptied?.contains(el)) {
      return;
    }
    const { top, bottom, height } = el.getBoundingClientRect();
    if (bottom < -screen || top > 2 * screen) {
      emptied = el;
      copies[i].textContent = "";
      copies[i].style.height = `${height}px`;
    }
  });
  // Attributes hold the state that properties hold on the page.
  const inputs = app.querySelectorAll("input");
  copy.querySelectorAll("input").forEach((input, i) => {
    input.toggleAttribute("checked", inputs[i].checked);
  });
  copy.querySelectorAll(".flash, .row-leave").forEach((el) => {
    el.classList.remove("flash", "row-leave");
  });
  // Parsing drops a newline right after <pre>, so write it twice.
  return copy.innerHTML.replace(/(<pre[^>]*>)\n/g, "$1\n\n");
}

let left = false;
// Drop the saved picture, if there is one.
let forget = () => {};
// The page is going away on purpose. Browsers report it as hidden after
// that, and it must not count as leaving.
let unloading = false;

// New data must not move rows under someone who is reading.
export const isReading = () =>
  left || returning() !== undefined || window.scrollY > 0;

// Mark this URL for the worker's returnShell, or take the mark back.
async function tellWorker(url: string, returnExpected: boolean) {
  try {
    const marks = await caches.open("return");
    await (returnExpected
      ? marks.put(url, new Response(""))
      : marks.delete(url));
  } catch {
    // No worker or no storage: the next load comes from the network.
  }
}

function saveReturn(state: PageState) {
  // Gone again before the app took over: the same picture still holds.
  let saved = returning();
  if (!saved) {
    const app = document.getElementById("app");
    const row = rowOnScreen(allRows());
    if (!app || !row) {
      return false;
    }
    saved = {
      ...state,
      path: window.location.pathname + window.location.search,
      html: picture(app),
      y: window.scrollY,
      row: row.dataset.place!,
      top: row.getBoundingClientRect().top,
      uses: 0,
    };
  }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(saved));
    return true;
  } catch {
    // Storage is full or blocked: the next load is a normal start.
    return false;
  }
}

function startFresh() {
  unloading = true;
  forget();
}

// Load a page that must show what is new, from the top.
export function loadFresh(path: string) {
  startFresh();
  history.scrollRestoration = "manual";
  if (path === window.location.pathname) {
    window.location.reload();
  } else {
    window.location.assign(path);
  }
}

// The installed app has no reload button, so any reload there is a return.
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches;

// Save on every way out of the app. The first touch after that means the
// reader is back on a live page, so the picture is out of date.
export function keepPlace(state: () => PageState) {
  const expectReturn = () => {
    left = true;
    const url = window.location.href;
    void tellWorker(url, true);
    forget = () => {
      sessionStorage.removeItem(KEY);
      void tellWorker(url, false);
      forget = () => {};
    };
    onNextInput(() => forget());
  };
  const leave = () => {
    if (saveReturn(state())) {
      expectReturn();
    }
  };
  if (returning()) {
    expectReturn();
  }
  // The Safari view may open over the app without hiding it, so save on the
  // tap itself.
  const onClick = (e: MouseEvent) => {
    const link = e.target instanceof Element && e.target.closest("a");
    if (link && link.origin !== window.location.origin) {
      leave();
    }
  };
  const onHide = () => {
    if (document.visibilityState === "hidden" && !unloading) {
      leave();
    }
  };
  // In a browser tab, a page that unloads was reloaded or left on purpose. A
  // page that iOS drops gets no event.
  const onUnload = () => {
    if (!isInstalled()) {
      startFresh();
    }
  };
  // Back from the browser's page cache: alive again.
  const onShow = () => {
    unloading = false;
  };
  window.addEventListener("pagehide", onUnload);
  window.addEventListener("pageshow", onShow);
  document.addEventListener("click", onClick, true);
  document.addEventListener("visibilitychange", onHide);
  return () => {
    window.removeEventListener("pagehide", onUnload);
    window.removeEventListener("pageshow", onShow);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("visibilitychange", onHide);
  };
}
