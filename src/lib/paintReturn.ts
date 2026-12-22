// Step 2 of a return (see returnPage.ts): paint the saved picture before the
// first frame.

// What the app needs to render the same thing again.
export type PageState = {
  // The clock that "5min ago" was worked out from.
  now: number;
  lastVisitMs: number | undefined;
};
export type Saved = PageState & {
  path: string;
  html: string;
  y: number;
  // The row to line up on, and where its top was.
  row: string;
  top: number;
  // Loads that used this picture.
  uses: number;
};

declare global {
  interface Window {
    __return?: Saved;
  }
}

export const KEY = "hn-return";
export const COVER_ID = "return-cover";

// Inlined into the page as source text: it cannot use anything outside itself.
function paint(key: string, coverId: string) {
  const root = document.documentElement;
  let saved: Saved | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    // iOS can drop the page again before anyone touches it, so keep the
    // picture. Stop after a few, in case the picture is what breaks the page.
    if (saved && ++saved.uses > 3) {
      saved = null;
      sessionStorage.removeItem(key);
    } else if (saved) {
      sessionStorage.setItem(key, JSON.stringify(saved));
    }
  } catch {
    // blocked storage: a normal start
  }
  if (!saved || saved.path !== location.pathname + location.search) {
    // The worker sent its shell for a return, but this is a new launch.
    if (root.hasAttribute("data-return")) {
      location.reload();
    }
    return;
  }
  const cover = document.createElement("div");
  cover.id = coverId;
  cover.innerHTML = saved.html;
  document.currentScript!.before(cover);
  root.classList.add("returning");
  history.scrollRestoration = "manual";
  scrollTo(0, saved.y);
  const row = cover.querySelector(`[data-place="${saved.row}"]`);
  const off = row ? row.getBoundingClientRect().top - saved.top : 0;
  if (Math.abs(off) >= 1) {
    scrollBy(0, off);
  }
  window.__return = saved;
}

export const paintReturn = `(${paint.toString()})(${JSON.stringify(KEY)},${JSON.stringify(COVER_ID)})`;
