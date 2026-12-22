// iOS can drop an installed app's page while an external story is open, then
// load it again on return. Remember rows on screen, not only the pixel offset:
// the list can change before the page comes back.
type Row = { id: string; offset: number };
type Place = { path: string; rows: Row[]; y: number };

const KEY = "hn-place";
const SAVE_DELAY_MS = 150;
// Spare rows to hold on to when the first one has left the list.
const SPARE_ROWS = 4;
const NAV_HEIGHT = 48;
// Saved data and comments render over many frames, and each can move the row.
// Stop once it has not moved for this long.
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

// The tapped row (the one the reader expects to see again) goes first, then
// the rows that start on screen, then the one running in from above.
function savePlace(tapped?: HTMLElement) {
  const all = Array.from(
    document.querySelectorAll<HTMLElement>("[data-place]")
  );
  // The first row that starts below the fixed nav bar.
  let start = 0;
  while (
    start < all.length &&
    all[start].getBoundingClientRect().top < NAV_HEIGHT
  ) {
    start++;
  }
  const rows = all.slice(start, start + SPARE_ROWS);
  const above = all[start - 1];
  if (above) {
    // Inside one long comment nothing else starts on screen.
    const next = rows[0]?.getBoundingClientRect().top ?? Infinity;
    rows.splice(next < window.innerHeight ? rows.length : 0, 0, above);
  }
  if (tapped?.isConnected) {
    rows.unshift(tapped);
  }
  const place: Place = {
    path: window.location.pathname,
    rows: rows.map((el) => ({
      id: el.dataset.place!,
      offset: el.getBoundingClientRect().top,
    })),
    y: window.scrollY,
  };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(place));
  } catch {
    // storage is full or blocked: the reader loses their place, nothing else
  }
}

function findRow(rows: Row[]) {
  for (const { id, offset } of rows) {
    const el = document.querySelector(`[data-place="${CSS.escape(id)}"]`);
    if (el) {
      return { el, offset };
    }
  }
  return undefined;
}

// Hold a saved row in place until the page settles or the reader takes over.
function restorePlace(place: Place, onDone: () => void) {
  window.history.scrollRestoration = "manual";
  let frame = 0;
  let last: number | undefined;
  let elapsed = 0;
  let movedAt: number | undefined;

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
    const onPage = window.location.pathname === place.path;
    const row = onPage ? findRow(place.rows) : undefined;
    if (row) {
      const delta = row.el.getBoundingClientRect().top - row.offset;
      if (movedAt === undefined || Math.abs(delta) > 1) {
        movedAt = elapsed;
        window.scrollBy({ top: delta, behavior: "instant" });
      }
    }

    const settled = movedAt !== undefined && elapsed - movedAt > SETTLE_MS;
    if (settled || elapsed > GIVE_UP_MS) {
      // Every saved row is gone, so the old offset is the best guess.
      if (movedAt === undefined && onPage) {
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
  let tapped: HTMLElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    if (!restoring) {
      savePlace(tapped);
    }
  };
  const saveSoon = () => {
    tapped = undefined;
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY_MS);
  };
  // Save at once: the next thing may be the Safari view.
  const saveTap = (e: Event) => {
    const link = (e.target as Element).closest("a");
    tapped = link?.closest<HTMLElement>("[data-place]") ?? undefined;
    if (tapped) {
      save();
    }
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
  document.addEventListener("click", saveTap, true);
  return () => {
    stopRestoring?.();
    clearTimeout(timer);
    window.removeEventListener("scroll", saveSoon);
    window.removeEventListener("pagehide", save);
    document.removeEventListener("click", saveTap, true);
  };
}
