// @refresh reload
import { useLocation } from "@solidjs/router";
import {
  Accessor,
  createContext,
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
  type ParentProps,
  useContext,
} from "solid-js";

import { onNextInput } from "~/lib/onNextInput";
import { holdPlace, returning, showApp } from "~/lib/returnPage";
import { timeSince } from "~/lib/utils";
import { createErrorOverlayStore } from "~/stores/errorOverlay";
import { createLocalDataStore } from "~/stores/localDataStore";
import { createMessagesStore } from "~/stores/messages";
import { createServiceWorkerStatusStore } from "~/stores/serviceWorkerStatus";
import { createStoryUiStore } from "~/stores/storyUiStore";

type LocalDataStore = ReturnType<typeof createLocalDataStore>;

type AppDataContextValue = {
  messages: ReturnType<typeof createMessagesStore>;
  errorOverlay: ReturnType<typeof createErrorOverlayStore>;
  serviceWorker: ReturnType<typeof createServiceWorkerStatusStore>;
  readItems: LocalDataStore["readItems"];
  refresh: LocalDataStore["refresh"];
  data: LocalDataStore["data"];
  comments: LocalDataStore["comments"];
  storyUi: ReturnType<typeof createStoryUiStore>;

  isClientMounted: Accessor<boolean>;
  // The clock behind "5min ago" (ms).
  now: Accessor<number>;
  // A page calls this when it shows everything it has.
  pageReady: () => void;
};

const AppDataContext = createContext<AppDataContextValue>();

export function AppDataProvider(props: ParentProps) {
  const messages = createMessagesStore();
  const errorOverlay = createErrorOverlayStore();
  const serviceWorker = createServiceWorkerStatusStore(messages.addMessage);
  const storyUi = createStoryUiStore();
  const localData = createLocalDataStore({
    addMessage: messages.addMessage,
    storyUi,
    takeUpdate: serviceWorker.takeUpdate,
  });

  // A return renders from saved data, with no server HTML to match.
  const resumed = returning();
  const [isClientMounted, setIsClientMounted] = createSignal(!!resumed);
  const [now, setNow] = createSignal(resumed?.now ?? Date.now(), {
    // Always re-render once on mount: hydration keeps the server's text.
    equals: false,
  });
  const updateNow = () => setNow(Date.now());
  onMount(() => {
    setIsClientMounted(true);
    if (!resumed) {
      updateNow();
    }
  });

  const [pageIsReady, setPageIsReady] = createSignal(false);
  const location = useLocation();
  createEffect(
    on([() => location.pathname, localData.data.isLoadingData], updateNow, {
      defer: true,
    })
  );

  createEffect(() => {
    if (pageIsReady() && localData.loaded()) {
      showApp();
    }
  });

  onMount(() => {
    errorOverlay.attachGlobalErrorHandlers();
    localData.initializeLocalForage();
    const cleanupServiceWorker = serviceWorker.initializeServiceWorker();
    // The page must look untouched when the reader comes back, so the times
    // on it wait for the first touch.
    const updateNowOnInput = () => onNextInput(() => holdPlace(updateNow));
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        updateNowOnInput();
      }
    };
    if (resumed) {
      updateNowOnInput();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    onCleanup(() => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      cleanupServiceWorker();
    });
  });

  return (
    <AppDataContext.Provider
      value={{
        messages,
        errorOverlay,
        serviceWorker,
        readItems: localData.readItems,
        refresh: localData.refresh,
        data: localData.data,
        comments: localData.comments,
        storyUi,
        isClientMounted,
        now,
        pageReady: () => setPageIsReady(true),
      }}
    >
      {props.children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error("useAppData must be used within AppDataProvider");
  }
  return context;
}

export function useMessagesStore() {
  return useAppData().messages;
}

export function useErrorOverlay() {
  return useAppData().errorOverlay;
}

export function useServiceWorkerStore() {
  return useAppData().serviceWorker;
}

export function useReadItemsStore() {
  return useAppData().readItems;
}

export function useRefreshStore() {
  return useAppData().refresh;
}

export function useDataStore() {
  return useAppData().data;
}

export function useCommentStore() {
  return useAppData().comments;
}

export function useStoryUiStore() {
  return useAppData().storyUi;
}

export function useRelativeTime() {
  const now = useAppData().now;

  return (date: number | undefined, addAgo: boolean = false) =>
    timeSince(date, addAgo, now());
}
