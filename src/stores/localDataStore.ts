import { createLocalForageStore } from "./localforage";
import { createCommentStore } from "./useCommentStore";
import { createDataStore } from "./useDataStore";
import { createReadItemsStore } from "./useReadItemsStore";
import { createRefreshStore } from "./useRefreshStore";

import type { AddMessage } from "./messages";
import type { createStoryUiStore } from "./storyUiStore";

export function createLocalDataStore(params: {
  addMessage: AddMessage;
  storyUi: ReturnType<typeof createStoryUiStore>;
  takeUpdate: () => Promise<boolean>;
}) {
  const localForage = createLocalForageStore(params.addMessage);
  const readItems = createReadItemsStore(
    params.addMessage,
    localForage.localForage
  );
  const refresh = createRefreshStore(
    params.addMessage,
    localForage.localForage
  );
  const data = createDataStore({
    addMessage: params.addMessage,
    localForage: localForage.localForage,
    whenReady: localForage.whenReady,
    readItemsStore: readItems,
    refreshStore: refresh,
    storyUi: params.storyUi,
    takeUpdate: params.takeUpdate,
  });
  const comments = createCommentStore({
    addMessage: params.addMessage,
    localForage: localForage.localForage,
  });

  // Everything saved on this device is in memory.
  const loaded = () =>
    data.loaded() &&
    readItems.loaded() &&
    refresh.loaded() &&
    comments.loaded();

  return {
    loaded,
    initializeLocalForage: localForage.initializeLocalForage,
    readItems,
    refresh,
    data,
    comments,
  };
}
