import { A } from "@solidjs/router";
import {
  createEffect,
  createMemo,
  Match,
  onMount,
  Show,
  Switch,
  untrack,
} from "solid-js";

import { PullToRefresh } from "~/components/PullToRefresh";
import {
  useAppData,
  useDataStore,
  useReadItemsStore,
  useServiceWorkerStore,
  useStoryUiStore,
} from "~/contexts/AppDataContext";
import { countComments } from "~/lib/countComments";
import { isValidComment } from "~/lib/isValidComment";
import { returning } from "~/lib/returnPage";

import { HnCommentList } from "./HnCommentList";
import { HnCommentSkeletonList } from "./HnCommentSkeletonList";
import { HnStoryCommentBanner } from "./HnStoryCommentBanner";
import { HnStoryContentCard } from "./HnStoryContentCard";
import { HnStoryMetaRow } from "./HnStoryMetaRow";
import { HnStoryTitle } from "./HnStoryTitle";

import type { HnItem } from "~/models/interfaces";

interface HnStoryPageProps {
  id: number | undefined;
  story?: HnItem | undefined;
  startedFromServer: boolean;
  notFound: boolean;
  // Set when the server skipped this story; the page offers a button instead.
  onLoadStory?: () => void;
  loadingStory?: boolean;
}

export const HnStoryPage = (props: HnStoryPageProps) => {
  const serviceWorker = useServiceWorkerStore();
  const dataStore = useDataStore();
  const readItemsStore = useReadItemsStore();
  const storyUiStore = useStoryUiStore();

  const story = () => props.story;
  const isClientMounted = useAppData().isClientMounted;

  onMount(() => {
    storyUiStore.setLastVisitMs(undefined);
    if (props.id === undefined) {
      return;
    }
    // Track most recently read for list fade-out UX on back nav
    readItemsStore.setRecentlyReadId(props.id);
  });

  // Once the story and the read list load: remember the previous visit (to
  // mark newer comments), then mark the story read with its comment count.
  const resumed = returning();
  let visitCapturedFor: number | undefined;
  createEffect(() => {
    const loaded = story();
    if (!loaded || !readItemsStore.readItemsHydrated()) {
      return;
    }
    untrack(() => {
      if (visitCapturedFor !== loaded.id) {
        // A return is the same visit: keep the same comments marked new.
        const sameVisit = visitCapturedFor === undefined && resumed;
        storyUiStore.setLastVisitMs(
          sameVisit
            ? sameVisit.lastVisitMs
            : readItemsStore.readItems[loaded.id]
        );
        visitCapturedFor = loaded.id;
      }
      readItemsStore.saveIdToReadList(loaded.id, loaded.descendants);
    });
  });

  const comments = () => (story()?.kidsObj || []).filter(isValidComment);
  const newCount = createMemo(() => {
    const since = storyUiStore.lastVisitMs();
    if (!since) {
      return 0;
    }
    return countComments(story()?.kidsObj, (c) => c.time * 1000 > since);
  });
  const notFoundMessage = (
    <div class="py-16 text-center text-gray-600">
      <p class="text-lg">This story is not available.</p>
      <p class="mt-1 text-sm text-gray-500">
        It may not be saved for offline reading yet.
      </p>
      <A href="/" class="text-hn-ink mt-4 inline-block hover:underline">
        Back to top stories
      </A>
    </div>
  );

  const loadMessage = (
    <div class="py-16 text-center text-gray-600">
      <p class="text-lg">This story is not saved on the server.</p>
      <p class="mt-1 text-sm text-gray-500">
        Load it from Hacker News to read it here.
      </p>
      <button
        type="button"
        class="bg-hn-ink mt-4 rounded px-4 py-2 text-sm text-white disabled:opacity-60"
        disabled={props.loadingStory}
        onClick={() => props.onLoadStory?.()}
      >
        {props.loadingStory ? "Loading story…" : "Load story"}
      </button>
    </div>
  );

  const showSkeleton = () => props.startedFromServer && !isClientMounted();

  return (
    <PullToRefresh
      disabled={dataStore.isLoadingData() || serviceWorker.isOfflineMode()}
      onRefresh={dataStore.refreshActive}
    >
      <div class="relative pb-[70vh]">
        <Show
          when={!props.notFound && !props.onLoadStory}
          fallback={props.onLoadStory ? loadMessage : notFoundMessage}
        >
          <HnStoryCommentBanner story={story()} />
          <HnStoryTitle story={story()} />
          <HnStoryMetaRow story={story()} newCount={newCount()} />
          <Show when={story()?.text ? story() : undefined}>
            {(s) => <HnStoryContentCard story={s()} />}
          </Show>

          <Switch>
            {/* NOTE: showing a skeleton on comments to avoid complexity in hydration */}
            <Match when={showSkeleton()}>
              <HnCommentSkeletonList />
            </Match>
            <Match when={!showSkeleton()}>
              <HnCommentList
                childComments={comments()}
                depth={0}
                authorChain={[]}
                progressive
              />
            </Match>
          </Switch>
        </Show>
      </div>
    </PullToRefresh>
  );
};
