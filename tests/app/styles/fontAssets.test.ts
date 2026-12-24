import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { describe, it } from "bun:test";
import RootLayout from "../../../app/layout";
import { fetchStaticAsset, installAssetFetcher } from "../../../lib/runtime/staticAssets";
import { attributesOf } from "../../fixtures/htmlQuery";
import { mountRouter, renderToHtml } from "../../fixtures/renderPage";

mountRouter();

/*
 * The font files, read as files (ui-ux-standards §XXII).
 *
 * Until 2026-10-07 the faces were Fontsource's generic Latin subset: Archivo drew
 * ↑ and ↓ but not →, so the trend set was drawn by two typefaces, every "→" in a
 * link came from the reader's OS, and the share cards printed "->". The files are
 * subset to the site's text now (app/styles/fonts.css records the build). What
 * this holds: each face carries the symbols the copy sets in it, the stylesheet
 * routes them to it, and a file's name changes with its bytes, because
 * public/sw.js serves /fonts/ cache-first as immutable.
 */

const FONT_DIR = "public/fonts";

/** A WOFF2 or TrueType number in the 7-bit continuation encoding WOFF2's table directory uses. */
const readUIntBase128 = (bytes: Uint8Array, start: number) => {
  let value = 0;
  for (let offset = start; offset < start + 5; offset += 1) {
    const byte = bytes[offset];
    if (byte === undefined) break;
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) return { value, next: offset + 1 };
  }
  throw new Error("UIntBase128 runs past five bytes");
};

/*
 * A WOFF2 file is a table directory and one Brotli stream holding the tables back
 * to back. `cmap` is known tag 0 and is never transformed, so it is the bytes at
 * the sum of the lengths before it. glyf (10) and loca (11) are transformed at
 * version 0; every other table is transformed at any version but 0.
 */
const cmapOfWoff2 = (file: Buffer): DataView => {
  const header = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const tableCount = header.getUint16(12);
  const compressedLength = header.getUint32(20);
  let offset = 48;
  let cmapStart = -1;
  let cmapLength = 0;
  let streamOffset = 0;
  for (let index = 0; index < tableCount; index += 1) {
    const flags = file[offset];
    if (flags === undefined) throw new Error("truncated WOFF2 table directory");
    offset += 1;
    const tagIndex = flags & 0x3f;
    const version = flags >> 6;
    if (tagIndex === 63) offset += 4;
    const original = readUIntBase128(file, offset);
    offset = original.next;
    let length = original.value;
    if (tagIndex === 10 || tagIndex === 11 ? version === 0 : version !== 0) {
      const transformed = readUIntBase128(file, offset);
      offset = transformed.next;
      length = transformed.value;
    }
    if (tagIndex === 0) {
      cmapStart = streamOffset;
      cmapLength = length;
    }
    streamOffset += length;
  }
  assert.ok(cmapStart >= 0, "the file has a cmap");
  const stream = brotliDecompressSync(file.subarray(offset, offset + compressedLength));
  return new DataView(stream.buffer, stream.byteOffset + cmapStart, cmapLength);
};

const cmapOfTrueType = (file: Buffer): DataView => {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  for (let index = 0; index < view.getUint16(4); index += 1) {
    const record = 12 + index * 16;
    if (file.toString("latin1", record, record + 4) === "cmap") {
      return new DataView(file.buffer, file.byteOffset + view.getUint32(record + 8), view.getUint32(record + 12));
    }
  }
  throw new Error("the file has no cmap");
};

/** Whether a Unicode cmap (format 4 or 12) maps the character to a glyph other than .notdef. */
const drawsCharacter = (cmap: DataView, character: string): boolean => {
  const codepoint = character.codePointAt(0) ?? 0;
  for (let index = 0; index < cmap.getUint16(2); index += 1) {
    const platform = cmap.getUint16(4 + index * 8);
    const encoding = cmap.getUint16(6 + index * 8);
    if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
    const at = cmap.getUint32(8 + index * 8);
    const format = cmap.getUint16(at);
    if (format === 12) {
      for (let group = 0; group < cmap.getUint32(at + 12); group += 1) {
        const record = at + 16 + group * 12;
        if (codepoint >= cmap.getUint32(record) && codepoint <= cmap.getUint32(record + 4)) return true;
      }
    }
    if (format === 4 && codepoint <= 0xffff) {
      const segmentBytes = cmap.getUint16(at + 6);
      const ends = at + 14;
      const starts = ends + segmentBytes + 2;
      const deltas = starts + segmentBytes;
      const rangeOffsets = deltas + segmentBytes;
      for (let segment = 0; segment < segmentBytes; segment += 2) {
        const start = cmap.getUint16(starts + segment);
        if (codepoint < start || codepoint > cmap.getUint16(ends + segment)) continue;
        const rangeOffset = cmap.getUint16(rangeOffsets + segment);
        const glyph = rangeOffset === 0
          ? (codepoint + cmap.getUint16(deltas + segment)) & 0xffff
          : cmap.getUint16(rangeOffsets + segment + rangeOffset + 2 * (codepoint - start));
        if (glyph !== 0) return true;
      }
    }
  }
  return false;
};

const css = readFileSync("app/styles/fonts.css", "utf8");

/** Each @font-face's file and the characters its unicode-range sends to it. */
const fontFaces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].flatMap((match) => {
  const block = match[1];
  if (block === undefined) return [];
  return [{
    family: /font-family:\s*"([^"]+)"/.exec(block)?.[1] ?? "",
    file: /url\("\/fonts\/([^"]+)"\)/.exec(block)?.[1] ?? "",
    routes: (character: string) => {
      const codepoint = character.codePointAt(0) ?? 0;
      return (/unicode-range:\s*([^;]+);/.exec(block)?.[1] ?? "").split(",").some((range) => {
        const [rawLow, rawHigh] = range.trim().replace(/^U\+/i, "").split("-");
        if (rawLow === undefined) return false;
        const low = Number.parseInt(rawLow, 16);
        const high = Number.parseInt(rawHigh ?? rawLow, 16);
        return codepoint >= low && codepoint <= high;
      });
    },
  }];
});

/** The local, metric-matched faces drawn while Source Sans 3 is in flight. */
const FALLBACK = "Source Sans 3 Fallback";
/** And while Bricolage Grotesque is: the display voice since 2026-11-12 (Forecast). */
const DISPLAY_FALLBACK = "Bricolage Grotesque Fallback";

const face = (family: string) => {
  const found = fontFaces.find((candidate) => candidate.family === family);
  assert.ok(found, `fonts.css declares ${family}`);
  return found;
};

/* The symbols the copy sets: the trend set, the comparisons, the change and the minus. */
const SANS_SYMBOLS = ["→", "←", "↑", "↓", "≤", "≥", "≈", "≠", "Δ", "‰", "−"];
/* Chivo Mono draws no arrows; --font-mono falls back to Source Sans 3 for them. */
const MONO_SYMBOLS = ["≤", "≥", "≈", "≠", "Δ", "‰", "−"];

describe("the web fonts", () => {
  it("are named by their bytes, since the service worker never refetches a /fonts/ URL", () => {
    const files = readdirSync(FONT_DIR).filter((name) => name.endsWith(".woff2"));
    assert.ok(files.length >= 2);
    for (const name of files) {
      const digest = createHash("sha256").update(readFileSync(join(FONT_DIR, name))).digest("hex");
      assert.match(name, new RegExp(`\\.${digest.slice(0, 8)}\\.woff2$`), `${name} is not named by its SHA-256`);
    }
  });

  it("are the files the stylesheet and the preload ask for", async () => {
    for (const { family, file } of fontFaces.filter((candidate) => candidate.family !== FALLBACK && candidate.family !== DISPLAY_FALLBACK)) {
      assert.ok(file && existsSync(join(FONT_DIR, file)), `${family}: ${file}`);
    }
    /* Both faces that set the first screen: Source Sans 3 its text, Bricolage the guidance. */
    const page = await renderToHtml(RootLayout({ children: null }));
    const preloads = attributesOf(page, 'link[rel="preload"][as="font"]', "href");
    assert.deepEqual(preloads, [`/fonts/${face("Source Sans 3").file}`, `/fonts/${face("Bricolage Grotesque").file}`], "the preloads are the two files the stylesheet loads first");
  });

  it("draw the symbols the copy sets, and the stylesheet sends those symbols to them", () => {
    for (const [family, symbols] of [["Source Sans 3", SANS_SYMBOLS], ["Chivo Mono", MONO_SYMBOLS]] as const) {
      const { file, routes } = face(family);
      const cmap = cmapOfWoff2(readFileSync(join(FONT_DIR, file)));
      for (const symbol of symbols) {
        assert.ok(drawsCharacter(cmap, symbol), `${family} draws ${symbol}`);
        assert.ok(routes(symbol), `${family}'s unicode-range includes ${symbol}`);
      }
    }
    assert.match(readFileSync("app/styles/tokens.css", "utf8"), /--font-mono:\s*"Chivo Mono",\s*"Source Sans 3"/);
  });

  /* Until 2026-10-07 a first visit drew system-ui until the text face arrived, and on a
     430px phone the swap reflowed the home page's decision chips (ui-ux-standards §XXII). */
  it("stand in for Source Sans 3 and Bricolage on a first visit with local faces sized to them", () => {
    const tokens = readFileSync("app/styles/tokens.css", "utf8");
    const fallbacks = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)]
      .flatMap((match) => {
        const block = match[1];
        return block === undefined ? [] : [block];
      })
      .filter((block) => block.includes(`font-family: "${FALLBACK}"`));
    /* Regular, semibold and bold at normal width. Semibold and bold were synthetic until
       2026-10-07: a faux bold does not widen the glyphs. The semi-condensed display
       stand-in went with the voice it stood in for (2026-11-10). */
    assert.equal(fallbacks.length, 3);
    for (const block of fallbacks) {
      assert.doesNotMatch(block, /url\(/, "a stand-in is a face the reader already has, never a download");
      assert.match(block, /src:\s*local\("Arial/);
      for (const descriptor of ["size-adjust", "ascent-override", "descent-override", "line-gap-override"]) {
        assert.match(block, new RegExp(`${descriptor}:\\s*[\\d.]+%;`), `${descriptor} is set`);
      }
    }
    /* The display voice has its own stand-ins, both Arial Bold: Bricolage is a grotesque,
       and it is set at 500 and up. The figure weight, 800, has its own size. */
    const display = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)]
      .flatMap(([, block]) => (block ? [block] : []))
      .filter((block) => block.includes(`font-family: "${DISPLAY_FALLBACK}"`));
    assert.equal(display.length, 2);
    for (const block of display) {
      assert.doesNotMatch(block, /url\(/, "a stand-in is a face the reader already has, never a download");
      assert.match(block, /src:\s*local\("Arial Bold"\)/);
      for (const descriptor of ["size-adjust", "ascent-override", "descent-override", "line-gap-override"]) {
        assert.match(block, new RegExp(`${descriptor}:\\s*[\\d.]+%;`), `${descriptor} is set`);
      }
    }
    assert.ok(display.some((block) => block.includes("font-weight: 800 900;")), "the figure weight has its own stand-in");
    assert.match(tokens, /--font-display:\s*"Bricolage Grotesque",\s*"Bricolage Grotesque Fallback",\s*"Source Sans 3"/, "Source Sans 3 sits behind Bricolage for the symbols it does not draw");
    const normalWidth = fallbacks.filter((block) => !block.includes("font-stretch"));
    for (const weight of ["font-weight: 600;", "font-weight: 700 900;"]) {
      const face = normalWidth.find((block) => block.includes(weight));
      assert.ok(face, `text at ${weight} has a real bold stand-in`);
      assert.match(face, /local\("Arial Bold"\)/);
    }
    assert.match(tokens, /--font-sans:\s*"Source Sans 3",\s*"Source Sans 3 Fallback",\s*system-ui/);
  });
});

describe("the share cards' fonts", () => {
  /* In production a fetch of the Worker's own origin never reached the files, so every card
     drew Satori's built-in face (found 2026-11-12). The worker installs the assets binding. */
  it("are read through the static-assets binding the worker installs, not the Worker's own origin", async () => {
    assert.match(readFileSync("worker/index.ts", "utf8"), /assetFetcher:\s*\(assetRequest\) => env\.ASSETS\.fetch\(assetRequest\)/);
    assert.match(readFileSync("lib/image/ogFonts.ts", "utf8"), /await fetchStaticAsset\(face\.path, requestUrl\)/);
    const seen: string[] = [];
    installAssetFetcher(async (request) => {
      seen.push(request.url);
      return new Response("font");
    });
    try {
      const response = await fetchStaticAsset("/fonts/og/source-sans-3-400.ttf", "https://whether.work/api/og?template=report");
      assert.equal(await response.text(), "font");
      assert.deepEqual(seen, ["https://whether.work/fonts/og/source-sans-3-400.ttf"]);
    } finally {
      installAssetFetcher(null);
    }
  });

  /* Static instances of the site's own two faces (scripts/generate-og-fonts.mjs), since
     2026-11-12 (Archivo until then). Satori reads these, and lib/image/ogFonts.ts no
     longer rewrites the arrow. */
  it("draw the arrow and the comparisons", () => {
    const files = readdirSync(join(FONT_DIR, "og")).filter((name) => name.endsWith(".ttf"));
    assert.equal(files.length, 4);
    for (const name of files) {
      const cmap = cmapOfTrueType(readFileSync(join(FONT_DIR, "og", name)));
      for (const symbol of ["→", "≤", "≥"]) assert.ok(drawsCharacter(cmap, symbol), `${name} draws ${symbol}`);
    }
  });
});
