import { existsSync, readFileSync } from "node:fs";

import { defineConfig } from "@solidjs/start/config";
import tailwindcss from "@tailwindcss/vite";

// `pnpm build` stamps public/sw.js first, so the date on the page and the
// service worker VERSION come from one build time.
const worker = existsSync("public/sw.js")
  ? readFileSync("public/sw.js", "utf8")
  : "";
const stamp = /const VERSION = "v(\d+)";/.exec(worker)?.[1];
const builtAt = stamp ? Number(stamp) : Date.now();
// en-CA writes dates as YYYY-MM-DD.
const releaseDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
}).format(builtAt);

export default defineConfig({
  vite: {
    define: {
      __RELEASE_DATE__: JSON.stringify(releaseDate),
      __RELEASE_VERSION__: JSON.stringify(`v${builtAt}`),
    },
    // TODO:AS_ANY, @tailwindcss/vite and vinxi ship different Vite plugin types
    plugins: [tailwindcss()] as any,
  },
});
