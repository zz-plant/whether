/**
 * The Worker that opens the site in WebKit once a week. It is apart from the site's own Worker so
 * that a push to the site never builds a 3.5 GB browser image and a fault here cannot reach a
 * reader. It is deployed by hand or by its own Workers Builds project (README.md), never by the
 * site's release.
 */
import { bindings, defineConfig, defineContainer, exports, triggers } from "cf/config";

const NAME = "whether-browser-check";

const webkit = defineContainer({
  name: "whether-browser-check-webkit",
  image: { dockerfile: "./container/Dockerfile", buildContext: "." },
  // Half a CPU, 4 GB of memory and 8 GB of disk: the browser image alone fills 3.5 GB.
  instanceType: "standard-1",
  maxInstances: 1,
});

export default defineConfig({
  accountId: "df6ed8218af41dca3279a09ccc58e5f5",
  worker: {
    name: NAME,
    compatibilityDate: "2026-11-01",
    entrypoint: "./worker.ts",
    // Nothing to visit: it runs on its schedule and answers no requests.
    previewUrls: false,
    workersDev: false,
    observability: { enabled: true },
    // Nightly, half an hour before the site's daily run reads the report. Most nights it stops at
    // once: worker.ts runs the check on Mondays, and on any night until a first report exists.
    triggers: [triggers.scheduled({ schedule: "30 1 * * *" })],
    env: {
      WHETHER_BACKUPS: bindings.r2({ name: "whether-backups" }),
      WEBKIT: bindings.durableObject({ worker: NAME, exportName: "WebKitCheck" }),
    },
    exports: {
      WebKitCheck: exports.durableObject({ storage: "sqlite", container: webkit }),
    },
  },
  containers: [webkit],
});
