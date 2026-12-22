import { Meta, Title } from "@solidjs/meta";
import { A } from "@solidjs/router";
import { onCleanup, onMount, type ParentProps, Show } from "solid-js";

import GlobalErrorOverlay from "./components/GlobalErrorOverlay";
import { NavBar } from "./components/NavBar";
import { StatusBar } from "./components/StatusBar";
import { useAppData } from "./contexts/AppDataContext";
import { createClickGuard } from "./createClickGuard";
import { keepPlace } from "./lib/returnPage";

export function AppShell(props: ParentProps) {
  createClickGuard();
  const { now, storyUi } = useAppData();
  onMount(() =>
    onCleanup(
      keepPlace(() => ({ now: now(), lastVisitMs: storyUi.lastVisitMs() }))
    )
  );

  return (
    <main class="mx-auto flex min-h-screen w-full max-w-[640px] flex-col items-center justify-between bg-white">
      <Title>HN Offline</Title>
      <Meta name="description" content="Hacker News Offline" />
      <NavBar />

      <div class="h-12 w-full" />
      <div class="w-full flex-1 border-x border-slate-200 p-1">
        {props.children}
      </div>
      <footer
        class="w-full border-x border-slate-200 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] text-center text-[11px] text-slate-500 tabular-nums"
        title={__RELEASE_VERSION__}
      >
        {/* The way in to the load record; nothing else links to it. */}
        <A href="/loads">{__RELEASE_DATE__}</A>
      </footer>
      <Show when={import.meta.env.DEV}>
        <GlobalErrorOverlay />
        <StatusBar />
      </Show>
    </main>
  );
}
