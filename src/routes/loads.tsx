import { Meta, Title } from "@solidjs/meta";
import { createSignal, For, onMount } from "solid-js";

import { type LoadEntry, readLoads } from "~/lib/loadLog";

// The last page loads on this device, to see why a page came back changed.
export default function Loads() {
  const [loads, setLoads] = createSignal<LoadEntry[]>([]);
  onMount(() => setLoads(readLoads()));

  const ms = (value: number | undefined) =>
    value === undefined ? "–" : `${value} ms`;

  return (
    <>
      <Title>HN Offline: Page loads</Title>
      <Meta name="robots" content="noindex, nofollow" />
      <div class="px-1 py-2 text-[14px] text-slate-700">
        <h2 class="text-lg font-semibold">Page loads on this device</h2>
        <p class="mt-1 text-slate-500">
          Newest first, release {__RELEASE_VERSION__}. "Moved" is how far the
          page shifted by itself after it first showed.
        </p>
        <ol class="mt-3 divide-y divide-slate-200">
          <For each={loads()} fallback={<li>Nothing recorded yet.</li>}>
            {(load) => (
              <li class="py-2">
                <div class="flex justify-between gap-3">
                  <span class="font-medium text-slate-900">{load.path}</span>
                  <span class="shrink-0 text-slate-500 tabular-nums">
                    {new Date(load.at).toLocaleString()}
                  </span>
                </div>
                <div>{load.cause}</div>
                <div class="text-slate-500 tabular-nums">
                  moved {load.moved === undefined ? "–" : `${load.moved} px`} ·
                  first paint {ms(load.firstPaint)} · app {ms(load.appShown)}
                </div>
              </li>
            )}
          </For>
        </ol>
      </div>
    </>
  );
}
