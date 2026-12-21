import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { legalResponse } from "../legal.js";
import { releaseResponse } from "../releases.js";
import { createSharedPage, dailySvg, tourSvg } from "../ticket-core.js";
import { syncThemeChrome } from "../public/theme-icons.js";

const fromRoot = (rel) => new URL("../" + rel, import.meta.url);

test("clean Copycat mark, Light/Dark favicons, and app/touch/manifest icons exist with exact dimensions", async () => {
  const expected = [
    ["public/copycat-mark.webp", "webp", 256, 256],
    ["public/tickets/copycat-mark.png", "png", 256, 256],
    ["public/icon.png", "png", 512, 512],
    ["public/icon-dark.png", "png", 512, 512],
    ["public/icon-192.png", "png", 192, 192],
    ["public/icon-maskable.png", "png", 512, 512],
    ["public/apple-touch-icon.png", "png", 180, 180],
    ["public/favicon-32-light.png", "png", 32, 32],
    ["public/favicon-32-dark.png", "png", 32, 32],
    ["public/favicon-16-light.png", "png", 16, 16],
    ["public/favicon-16-dark.png", "png", 16, 16],
  ];

  for (const [file, format, width, height] of expected) {
    const meta = await sharp(fromRoot(file).pathname).metadata();
    assert.equal(meta.format, format, `${file} format`);
    assert.equal(meta.width, width, `${file} width`);
    assert.equal(meta.height, height, `${file} height`);
  }

  // Light and Dark favicons must actually differ visually (distinct theme-tuned backgrounds).
  for (const size of [16, 32]) {
    const light = readFileSync(fromRoot(`public/favicon-${size}-light.png`));
    const dark = readFileSync(fromRoot(`public/favicon-${size}-dark.png`));
    assert.notDeepEqual(light, dark, `${size}px light and dark favicons must differ`);
  }

  const manifest = JSON.parse(readFileSync(fromRoot("public/site.webmanifest"), "utf8"));
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  for (const icon of manifest.icons) {
    const file = fromRoot("public" + icon.src).pathname;
    const meta = await sharp(file).metadata();
    assert.equal(`${meta.width}x${meta.height}`, icon.sizes, `manifest icon ${icon.src}`);
  }
  assert.ok(manifest.icons.some((i) => i.purpose === "maskable"));
});

test("HTML documents ship theme-aware 16px & 32px favicons, Apple touch icon, and Copycat lockup", async () => {
  const indexHtml = readFileSync(fromRoot("public/index.html"), "utf8");
  const releasesHtml = await releaseResponse(
    new Request("https://frantic.mistystep.io/releases"),
  ).text();
  const privacyHtml = await legalResponse(
    new Request("https://frantic.mistystep.io/privacy"),
  ).text();
  const termsHtml = await legalResponse(new Request("https://frantic.mistystep.io/terms")).text();

  for (const [label, html] of [
    ["index.html", indexHtml],
    ["/releases", releasesHtml],
    ["/privacy", privacyHtml],
    ["/terms", termsHtml],
  ]) {
    assert.match(html, /href="\/favicon-32-light\.png"[^>]*prefers-color-scheme: light/, label);
    assert.match(html, /href="\/favicon-32-dark\.png"[^>]*prefers-color-scheme: dark/, label);
    assert.match(html, /href="\/favicon-16-light\.png"[^>]*prefers-color-scheme: light/, label);
    assert.match(html, /href="\/favicon-16-dark\.png"[^>]*prefers-color-scheme: dark/, label);
    assert.match(html, /rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/, label);
    assert.match(html, /rel="manifest"[^>]*href="\/site\.webmanifest"/, label);
  }

  for (const [label, html] of [
    ["/releases", releasesHtml],
    ["/privacy", privacyHtml],
    ["/terms", termsHtml],
  ]) {
    assert.match(html, /class="brand-mark" src="\/copycat-mark\.webp"/, `${label} Copycat mark`);
  }

  // index.html must still keep `<link rel="icon"` right after OG meta so ticket-core shareShell works.
  assert.match(indexHtml, /<title>[^]*?<link rel="icon"/);
});

test("syncThemeChrome reacts live to system, light, and dark theme preferences", () => {
  const classes = new Set();
  const meta = { content: "#d0fb37" };
  const links = [
    { rel: "icon", media: "(prefers-color-scheme: light)", dataset: { themeIcon: "light" } },
    { rel: "icon", media: "(prefers-color-scheme: dark)", dataset: { themeIcon: "dark" } },
    { rel: "icon", media: "(prefers-color-scheme: light)", dataset: { themeIcon: "light" } },
    { rel: "icon", media: "(prefers-color-scheme: dark)", dataset: { themeIcon: "dark" } },
  ];
  const fakeDoc = {
    documentElement: {
      classList: {
        toggle(name, force) {
          if (force) classes.add(name);
          else classes.delete(name);
        },
      },
    },
    querySelector(sel) {
      return sel === 'meta[name="theme-color"]' ? meta : null;
    },
    querySelectorAll(sel) {
      return sel === "link[data-theme-icon]" ? links : [];
    },
  };

  syncThemeChrome({ preference: "system", resolved: "dark" }, fakeDoc);
  assert.equal(classes.has("night"), true);
  assert.equal(meta.content, "#19181b");
  assert.equal(links[0].media, "(prefers-color-scheme: light)");
  assert.equal(links[1].media, "(prefers-color-scheme: dark)");
  assert.equal(links[0].rel, "icon");
  assert.equal(links[1].rel, "icon");

  syncThemeChrome({ preference: "light", resolved: "light" }, fakeDoc);
  assert.equal(classes.has("night"), false);
  assert.equal(meta.content, "#d0fb37");
  assert.equal(links[0].media, "all");
  assert.equal(links[0].rel, "icon");
  assert.equal(links[1].media, "not all");
  assert.equal(links[1].rel, "alternate icon");

  syncThemeChrome({ preference: "dark", resolved: "dark" }, fakeDoc);
  assert.equal(classes.has("night"), true);
  assert.equal(meta.content, "#19181b");
  assert.equal(links[0].media, "not all");
  assert.equal(links[1].media, "all");
  assert.equal(links[1].rel, "icon");
});

let wasmReady;
async function raster(svg, font) {
  wasmReady ??= initWasm(
    readFileSync(fromRoot("node_modules/@resvg/resvg-wasm/index_bg.wasm")),
  );
  await wasmReady;
  return new Resvg(svg, {
    font: { fontBuffers: [font], loadSystemFonts: false },
  })
    .render()
    .asPng();
}

test("Daily and Tour score posters embed the clean Copycat mark lockup and shareShell preserves favicons", async () => {
  const font = readFileSync(fromRoot("public/fonts/BarlowCondensed-BlackItalic.ttf"));
  const toUri = (rel) =>
    "data:image/png;base64," + readFileSync(fromRoot(rel)).toString("base64");
  const logoUri = toUri("public/tickets/wordmark.png");
  const markUri = toUri("public/tickets/copycat-mark.png");
  const catUri = toUri("public/tickets/12.png");

  const dSvg = dailySvg(
    { day: "2026-12-21", cat: 12, points: 412, count: 31, longest: 7, streak: 14 },
    { catUri, logoUri, markUri },
  );
  assert.ok(dSvg.includes(markUri), "Daily SVG includes Copycat mark");
  const dPng = await raster(dSvg, font);
  const dMeta = await sharp(dPng).metadata();
  assert.equal(dMeta.width, 1200);
  assert.equal(dMeta.height, 630);

  const tSvg = tourSvg(
    {
      seed: "FRANTC",
      city: 8,
      points: 4250,
      count: 19,
      best: 840,
      won: true,
      day: "2026-12-21",
    },
    { catUris: [toUri("public/tickets/tour-0.png")], logoUri, markUri },
  );
  assert.ok(tSvg.includes(markUri), "Tour SVG includes Copycat mark");
  const tPng = await raster(tSvg, font);
  const tMeta = await sharp(tPng).metadata();
  assert.equal(tMeta.width, 1200);
  assert.equal(tMeta.height, 630);

  // Also test shareShell end-to-end against public/index.html
  const sharedPage = createSharedPage({ raster });
  const env = {
    ASSETS: {
      async fetch(url) {
        const pathname = new URL(url).pathname;
        const file = pathname === "/" ? "public/index.html" : "public" + pathname;
        return new Response(readFileSync(fromRoot(file)), {
          headers: { "Content-Type": file.endsWith(".html") ? "text/html" : "application/octet-stream" },
        });
      },
    },
    LEDGER: {
      getByName() {
        return {
          async card() {
            return { day: "2026-12-21", cat: 12, points: 412, count: 31, longest: 7, streak: 14 };
          },
        };
      },
    },
  };
  const res = await sharedPage(
    new Request("https://frantic.mistystep.io/s/" + "a".repeat(32)),
    env,
  );
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /og:image" content="https:\/\/frantic\.mistystep\.io\/s\/a{32}\.png"/);
  assert.match(html, /favicon-32-light\.png/);
  assert.match(html, /favicon-32-dark\.png/);
});
