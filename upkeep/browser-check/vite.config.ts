/** `cf` builds through Vite; without this file it looks for the site's own configuration. */
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [cloudflare()] });
