// @refresh reload
import { mount, StartClient } from "@solidjs/start/client";
import { render } from "solid-js/web";

import { recordLoads } from "./lib/loadLog";
import { restoreScrollLater, returning, showApp } from "./lib/returnPage";

recordLoads();
restoreScrollLater();

const app = document.getElementById("app")!;

if (returning()) {
  // Hidden under the saved picture. Render from saved data instead of
  // hydrating: the HTML here can be the offline shell or a newer list.
  app.textContent = "";
  render(() => <StartClient />, app);
  // If saved data never loads, a live page beats a perfect picture.
  setTimeout(showApp, 5000);
} else {
  mount(() => <StartClient />, app);
}
