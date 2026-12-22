import { createEffect, createSignal } from "solid-js";

import { noteReload } from "~/lib/loadLog";

import { wait } from "./withRetries";

import type { AddMessage } from "./messages";

type ServiceWorkerStatus =
  | "unsupported"
  | "registering"
  | "installing"
  | "active"
  | "update-pending"
  | "error";

const PRELOAD_RELOAD_KEY = "hn-preload-reload-at";

const askVersion = (worker: ServiceWorker) =>
  new Promise<string>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e: MessageEvent<{ version: string }>) =>
      resolve(e.data.version);
    worker.postMessage({ type: "GET_VERSION" }, [port2]);
  });

export function createServiceWorkerStatusStore(addMessage: AddMessage) {
  const [serviceWorkerStatus, setServiceWorkerStatus] =
    createSignal<ServiceWorkerStatus>("registering");
  const [serviceWorkerVersion, setServiceWorkerVersion] = createSignal<
    string | undefined
  >(undefined);
  const [isOfflineMode, setIsOfflineMode] = createSignal<boolean>(false);

  // A newer release, installed and waiting. This page keeps the old worker:
  // its cache has the only copy of the files this page still needs.
  let waiting: ServiceWorker | undefined;

  const onInstalled = async (worker: ServiceWorker) => {
    if ((await askVersion(worker)) === __RELEASE_VERSION__) {
      // This page came from the network and is that release already.
      worker.postMessage({ type: "SKIP_WAITING" });
      return;
    }
    waiting = worker;
    setServiceWorkerStatus("update-pending");
  };

  // Switch to the waiting release. The caller must load a page next; call
  // this only when that costs the reader nothing.
  const takeUpdate = async () => {
    if (!waiting) {
      return false;
    }
    const switched = new Promise((resolve) => {
      navigator.serviceWorker.addEventListener("controllerchange", resolve, {
        once: true,
      });
    });
    waiting.postMessage({ type: "SKIP_WAITING" });
    waiting = undefined;
    await Promise.race([switched, wait(3000)]);
    return true;
  };

  const initializeServiceWorker = () => {
    const cleanups: Array<() => void> = [];
    const listen = (
      target: EventTarget,
      type: string,
      handler: (event: Event) => void
    ) => {
      target.addEventListener(type, handler);
      cleanups.push(() => target.removeEventListener(type, handler));
    };

    setIsOfflineMode(!navigator.onLine);
    listen(window, "online", () => setIsOfflineMode(false));
    listen(window, "offline", () => setIsOfflineMode(true));

    // After a deploy, an old page asks for chunks the server no longer has.
    // Reload once to get the new HTML; the timestamp stops a reload loop.
    listen(window, "vite:preloadError", (event) => {
      const last = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) ?? 0);
      if (Date.now() - last > 10_000) {
        event.preventDefault();
        sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()));
        noteReload("a file of this release was gone");
        window.location.reload();
      }
    });

    if (!("serviceWorker" in navigator) || !import.meta.env.PROD) {
      setServiceWorkerStatus("unsupported");
      return () => cleanups.forEach((cleanup) => cleanup());
    }
    const sw = navigator.serviceWorker;
    const requestVersion = () =>
      sw.controller?.postMessage({ type: "GET_VERSION" });

    listen(sw, "controllerchange", requestVersion);

    listen(sw, "message", (event) => {
      const data = (event as MessageEvent).data as
        | { type?: string; version?: string }
        | undefined;
      if (data?.type === "SW_VERSION" && data.version) {
        setServiceWorkerVersion(data.version);
      }
    });

    void sw
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        setServiceWorkerStatus(reg.active ? "active" : "installing");
        // The first install has no page to protect, and activates by itself.
        const check = () => {
          if (reg.waiting && reg.active) {
            void onInstalled(reg.waiting);
          }
        };
        check();
        listen(reg, "updatefound", () => {
          reg.installing?.addEventListener("statechange", check);
        });
        void sw.ready.then(() => {
          setServiceWorkerStatus((s) => (s === "installing" ? "active" : s));
          requestVersion();
        });

        // An installed PWA can stay open for days with no navigation, and
        // browsers check for a new worker only on navigation. Check each time
        // the app comes back to the front.
        listen(document, "visibilitychange", () => {
          if (document.visibilityState === "visible") {
            void reg.update().catch(() => {});
          }
        });
      })
      .catch((error: unknown) => {
        setServiceWorkerStatus("error");
        console.error("Service worker registration failed", error);
      });

    return () => cleanups.forEach((cleanup) => cleanup());
  };

  createEffect(() => {
    addMessage("swStatus", serviceWorkerStatus());
  });

  createEffect(() => {
    addMessage(
      "offline",
      isOfflineMode() ? "Entered offline mode" : "Exited offline mode"
    );
  });

  return {
    serviceWorkerStatus,
    serviceWorkerVersion,
    isOfflineMode,
    takeUpdate,
    initializeServiceWorker,
  };
}
