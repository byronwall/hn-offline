/* Service worker: an offline app shell for HN Offline.
 *
 * Story data lives in IndexedDB (see src/stores); this worker only makes the
 * app itself load offline:
 * - A return to a page iOS dropped: the /offline shell at once, no network.
 *   src/lib/returnPage.ts marks the URL on the way out, and paints the page.
 * - Other pages: network first (3 s timeout). Top, Day, Week, and /offline keep
 *   their last good copy. Other pages offline redirect to /offline, which
 *   routes back to them in the client.
 * - Built assets: cache first. Their file names are content-hashed.
 * - Icons and the web manifest: cache first, refreshed with each version.
 * `pnpm build` stamps VERSION; a new version drops the old caches. It waits
 * until a page says SKIP_WAITING, because open pages need the old files
 * (see src/stores/serviceWorkerStatus.ts).
 */
/* eslint-disable no-restricted-globals */

const VERSION = "dev";
const PAGES = `pages-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const RETURN = "return";
const SHELL_PAGES = ["/", "/day", "/week", "/offline"];
// Unhashed files from public/ that the shell loads.
const STATIC_FILES = [
  "/favicon-32x32.png",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/manifest.webmanifest",
];
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    // All or nothing. If any file fails, the install fails, the old
    // worker and its caches stay, and the browser tries again on its next
    // update check. A partial cache would break offline loads.
    Promise.all([cacheAssets(), ...SHELL_PAGES.map(cachePage)])
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      // A second open tab can still run the last release. The server no
      // longer has its files, so keep that one set.
      const last = names
        .filter((name) => name.startsWith("assets-") && name !== ASSETS)
        .sort()
        .at(-1);
      const keep = new Set([PAGES, ASSETS, RETURN, last]);
      for (const name of names) {
        if (!keep.has(name)) {
          await caches.delete(name);
        }
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Only same-origin GETs; server functions always go to the network.
  if (
    req.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/_server")
  ) {
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(handleNavigation(req, url.pathname));
  } else if (
    url.pathname.startsWith("/_build/assets/") ||
    STATIC_FILES.includes(url.pathname)
  ) {
    event.respondWith(cacheFirst(req));
  }
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "GET_VERSION") {
    (event.ports[0] ?? event.source)?.postMessage({
      type: "SW_VERSION",
      version: VERSION,
    });
  } else if (event.data?.type === "SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
});

// The shell for a page the reader is coming back to, or undefined. The mark
// works once: if the page cannot use the shell, its reload gets the network.
async function returnShell(req, pages) {
  const marks = await caches.open(RETURN);
  if (!(await marks.delete(req.url))) {
    return undefined;
  }
  const shell = await pages.match("/offline");
  const html = await shell?.text();
  return (
    html &&
    new Response(html.replace("<html", "<html data-return"), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    })
  );
}

async function handleNavigation(req, pathname) {
  const pages = await caches.open(PAGES);
  const shell = await returnShell(req, pages).catch(() => undefined);
  if (shell) {
    return shell;
  }
  let res;
  try {
    res = await withTimeout(fetch(req), NETWORK_TIMEOUT_MS);
    if (res.ok) {
      if (SHELL_PAGES.includes(pathname)) {
        pages.put(pathname, res.clone()).catch(() => {});
      }
      return res;
    }
  } catch {
    // offline or slow: fall through to the cache
  }
  const hit = await pages.match(pathname);
  if (hit) {
    return hit;
  }
  // The server answered: show its page. A server error (a deploy behind the
  // proxy) goes to the offline shell instead, which can read the saved copy.
  if (res && res.status < 500) {
    return res;
  }
  // Another route's HTML would not hydrate at this URL. Redirect to /offline,
  // which routes back here in the client and reads the story from IndexedDB.
  if (pathname !== "/offline") {
    const next = encodeURIComponent(pathname + new URL(req.url).search);
    return Response.redirect(`/offline?next=${next}`, 302);
  }
  return (
    (await pages.match("/offline")) ??
    new Response("You are offline.", {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    })
  );
}

async function cacheFirst(req) {
  const assets = await caches.open(ASSETS);
  const hit = (await assets.match(req)) ?? (await caches.match(req));
  if (hit) {
    return hit;
  }
  const res = await fetch(req);
  if (res.ok) {
    assets.put(req, res.clone()).catch(() => {});
  }
  return res;
}

// Fail on any non-200 response. Unhashed files skip the HTTP cache, so a
// new version never stores an old copy.
async function fetchOk(url) {
  const hashed = url.startsWith("/_build/assets/");
  const res = await fetch(url, { cache: hashed ? "default" : "reload" });
  if (!res.ok) {
    throw new Error(`${url}: ${res.status}`);
  }
  return res;
}

// Every client chunk and stylesheet in the Vite manifest, so routes not
// linked from the shell pages (like /story/:id) also load offline.
async function cacheAssets() {
  const manifest = await (await fetchOk("/_build/.vite/manifest.json")).json();
  const files = Object.values(manifest).flatMap((entry) => [
    entry.file,
    ...(entry.css ?? []),
  ]);
  const urls = [...new Set(files)].map((file) => `/_build/${file}`);
  const assets = await caches.open(ASSETS);
  await Promise.all(
    [...urls, ...STATIC_FILES].map(async (url) =>
      assets.put(url, await fetchOk(url))
    )
  );
}

async function cachePage(pathname) {
  const pages = await caches.open(PAGES);
  await pages.put(pathname, await fetchOk(pathname));
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), ms)
    ),
  ]);
}
