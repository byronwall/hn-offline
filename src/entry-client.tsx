// @refresh reload
import { mount, StartClient } from "@solidjs/start/client";
import { render } from "solid-js/web";

import { recordLoads } from "./lib/loadLog";
import { returning } from "./lib/returnPage";

recordLoads();

const app = document.getElementById("app")!;

if (returning()) {
  // Hidden under the saved picture. Render from saved data instead of
  // hydrating: the HTML here can be the offline shell or a newer list.
  app.textContent = "";
  render(() => <StartClient />, app);
} else {
  mount(() => <StartClient />, app);
}
