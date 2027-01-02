#!/usr/bin/env node
/**
 * Concise command index for running, verifying, visually iterating, and deploying Whether.
 * Run with: bun run help
 */
const sections = [
  {
    title: "Run locally",
    commands: [
      ["bun run setup", "First-time environment setup"],
      ["bun run dev", "Start local dev server (http://127.0.0.1:3000)"],
      ["bun run cli:whether", "Inspect current brief & rules from the terminal"],
    ],
  },
  {
    title: "Verify & test",
    commands: [
      ["bun run verify", "Fast post-edit gate (lint, types, affected tests)"],
      ["bun run check", "Full pre-PR gate (lint, typecheck, 5k+ tests, dead-exports, landmarks)"],
      ["bun run test <path>", "Run a single test file offline"],
    ],
  },
  {
    title: "Visual & UI loop",
    commands: [
      ["bun run ui:iterate -- --theme light --only home-desktop,history-desktop,share-desktop", "Capture light screenshots"],
      ["bun run ui:iterate -- --only home-desktop,history-desktop,share-desktop", "Capture dark screenshots"],
      ["bun run ui:frames", "Check every route frame-by-frame at phone and laptop widths"],
    ],
  },
  {
    title: "Deploy & live smoke",
    commands: [
      ["bun run deploy", "Run deploy checks and publish to Cloudflare Workers"],
      ["bun run smoke:prod", "Run synthetic smoke checks against https://whether.work"],
    ],
  },
];

console.log("\nWhether — essential commands\n");
for (const section of sections) {
  console.log(`  ${section.title}`);
  for (const [cmd, desc] of section.commands) {
    console.log(`    ${cmd.padEnd(46)} ${desc}`);
  }
  console.log("");
}
