import { SCROLL_TOP_OFFSET } from "./scroll";

// iOS can drop an installed app's page while an external story is open, then
// load it again on return. Remember the row at the top of the screen, not only
// the pixel offset: the list can change before the page comes back.
type Place = { path: string; id?: string; offset: number; y: number };

const KEY = "hn-place";
const SAVE_DELAY_MS = 150;
// Saved data and comments render over many frames, and each can move the row.
const SETTLE_MS = 1500;
const GIVE_UP_MS = 6000;
const USER_INPUT = ["pointerdown", "touchstart", "wheel", "keydown"];

function readPlace(): Place | undefined {
  try {
    const place = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return place && place.y > 0 ? place : undefined;
  } catch {
    return undefined;
  }
}

function savePlace() {
  let row: HTMLElement | undefined;
  for (const el of document.querySelectorAll<HTMLElement>("[data-place]")) {
    if (row && el.getBoundingClientRect().top > SCROLL_TOP_OFFSET) {
      break;
    }
    row = el;
  }
  const place: Place = {
    path: window.location.pathname,
    id: row?.dataset.place,
    offset: row?.getBoundingClientRect().top ?? 0,
    y: window.scrollY,
  };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(place));
  } catch {
    // storage is full or blocked: the reader loses their place, nothing else
  }
}

// Hold the saved row in place until the page settles or the reader takes over.
function restorePlace(place: Place, onDone: () => void) {
  window.history.scrollRestoration = "manual";
  let frame = 0;
  let last: number | undefined;
  let elapsed = 0;
  let foundAt: number | undefined;

  const stop = () => {
    cancelAnimationFrame(frame);
    USER_INPUT.forEach((type) => window.removeEventListener(type, stop));
    window.history.scrollRestoration = "auto";
    onDone();
  };

  const step = (now: number) => {
    // Frames pause while the app is hidden; that time does not count.
    elapsed += Math.min(now - (last ?? now), 50);
    last = now;

    // An offline reload passes through /offline before it reaches the page.
    const row =
      window.location.pathname === place.path && place.id
        ? document.querySelector(`[data-place="${CSS.escape(place.id)}"]`)
        : null;
    if (row) {
      foundAt ??= elapsed;
      const delta = row.getBoundingClientRect().top - place.offset;
      if (Math.abs(delta) > 1) {
        window.scrollBy({ top: delta, behavior: "instant" });
      }
    }

    if (elapsed > (foundAt === undefined ? GIVE_UP_MS : foundAt + SETTLE_MS)) {
      // The row is gone, so the old offset is the best guess.
      if (foundAt === undefined && window.location.pathname === place.path) {
        window.scrollTo({ top: place.y, behavior: "instant" });
      }
      stop();
      return;
    }
    frame = requestAnimationFrame(step);
  };

  USER_INPUT.forEach((type) =>
    window.addEventListener(type, stop, { passive: true })
  );
  frame = requestAnimationFrame(step);
  return stop;
}

export function keepPlace() {
  const next = new URLSearchParams(window.location.search).get("next");
  const path =
    window.location.pathname === "/offline" && next
      ? next
      : window.location.pathname;

  let restoring = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    if (!restoring) {
      savePlace();
    }
  };
  const saveSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY_MS);
  };

  const place = readPlace();
  let stopRestoring: (() => void) | undefined;
  if (place?.path === path && !window.location.hash) {
    restoring = true;
    stopRestoring = restorePlace(place, () => {
      restoring = false;
    });
  }

  window.addEventListener("scroll", saveSoon, { passive: true });
  window.addEventListener("pagehide", save);
  return () => {
    stopRestoring?.();
    clearTimeout(timer);
    window.removeEventListener("scroll", saveSoon);
    window.removeEventListener("pagehide", save);
  };
}
