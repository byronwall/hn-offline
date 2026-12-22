import {
  createEffect,
  createMemo,
  createResource,
  on,
  untrack,
} from "solid-js";

import { useAppData, useDataStore } from "~/contexts/AppDataContext";
import { TopStoriesType } from "~/models/interfaces";
import { getStorySummariesByType } from "~/server/queries";

import { HnStoryListBody } from "./HnStoryListBody";

export function ServerStoryList(props: { page: TopStoriesType }) {
  const { isClientMounted, pageReady } = useAppData();
  const dataStore = useDataStore();

  const [data] = createResource(async () => {
    const isClient = untrack(() => isClientMounted());

    if (isClient) {
      const list = await dataStore.getContentForPage(props.page);

      return { result: list, startedFromServer: false };
    }

    return await getStorySummariesByType(props.page);
  });

  // on() keeps store reads inside the sync from re-running this effect.
  createEffect(
    on(
      () => data.latest,
      (latest) => dataStore.syncStoryList(props.page, latest)
    )
  );

  // The shared story records win once saved; SSR data covers first paint.
  const listItems = createMemo(() => {
    const saved = dataStore.listStories(props.page);
    return saved.length > 0 ? saved : (data()?.result?.data ?? []);
  });

  createEffect(() => {
    if (!data.loading) {
      pageReady();
    }
  });

  return (
    <HnStoryListBody
      items={listItems()}
      page={props.page}
      loading={data.loading}
    />
  );
}
