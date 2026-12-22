// A short record of the last page loads and returns, kept on this device and
// shown at /loads. It answers "did the page reload, why, and did it move?"
import { returning } from "./returnPage";

export type LoadEntry = {
  at: number;
  path: string;
  // "stayed" is a return to a page that was never dropped.
  cause: string;
  // How long until something showed, and until the app itself did (ms).
  firstPaint?: number;
  appShown?: number;
  // The furthest a row on screen went from where it first showed (px).
  moved?: number;
};

const LOG_KEY = "hn-loads";
const CAUSE_KEY = "hn-reload-cause";
const KEEP = 20;
const WATCH_MS = 4000;

export function readLoads(): LoadEntry[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]") as LoadEntry[];
  } catch {
    return [];
  }
}

function add(entry: LoadEntry) {
  try {
    const all = [entry, ...readLoads()].slice(0, KEEP);
    localStorage.setItem(LOG_KEY, JSON.stringify(all));
  } catch {
    // storage is full or blocked
  }
}

// Call just before our own code loads the page again.
export function noteReload(cause: string) {
  try {
    sessionStorage.setItem(CAUSE_KEY, cause);
  } catch {
    // storage is full or blocked
  }
}

const visibleRow = (id?: string) =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      id ? `[data-place="${CSS.escape(id)}"]` : "[data-place]"
    )
  ).find((el) => el.getBoundingClientRect().bottom > 48);

// Follow one row until the reader touches the page, or for a few seconds.
function watch(onDone: (moved: number | undefined) => void) {
  const types = ["pointerdown", "touchstart", "wheel", "keydown"];
  let id = returning()?.row;
  let first: number | undefined;
  let moved: number | undefined;
  let frame = 0;
  const step = () => {
    const row = visibleRow(id);
    if (row) {
      id = row.dataset.place;
      const { top } = row.getBoundingClientRect();
      first ??= top;
      moved = Math.max(moved ?? 0, Math.abs(top - first));
    }
    frame = requestAnimationFrame(step);
  };
  const stop = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    types.forEach((type) => window.removeEventListener(type, stop, true));
    onDone(moved === undefined ? undefined : Math.round(moved));
  };
  const timer = setTimeout(stop, WATCH_MS);
  types.forEach((type) =>
    window.addEventListener(type, stop, { capture: true, passive: true })
  );
  step();
}

export function recordLoads() {
  let cause: string | null = null;
  try {
    cause = sessionStorage.getItem(CAUSE_KEY);
    sessionStorage.removeItem(CAUSE_KEY);
  } catch {
    // storage is blocked
  }
  cause ??= returning() ? "dropped by the browser while away" : "opened";
  const path = window.location.pathname;
  const at = Date.now();
  const time = (name: string) => {
    const entry = performance.getEntriesByName(name)[0];
    return entry && Math.round(entry.startTime);
  };
  watch((moved) =>
    add({
      at,
      path,
      cause: cause!,
      firstPaint: time("first-contentful-paint"),
      appShown: time("hn-app-shown"),
      moved,
    })
  );
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      const back = { at: Date.now(), path: window.location.pathname };
      watch((moved) => add({ ...back, cause: "stayed", moved }));
    }
  });
}
