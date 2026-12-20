import { initWasm, Resvg } from "@resvg/resvg-wasm";
import wasm from "@resvg/resvg-wasm/index_bg.wasm";
import { createSharedPage } from "./ticket-core.js";

let ready;
async function raster(svg, font) {
  await (ready ??= initWasm(wasm));
  const renderer = new Resvg(svg, {
    font: { fontBuffers: [font], loadSystemFonts: false, defaultFontFamily: "Barlow Condensed" },
  });
  let rendered;
  try {
    rendered = renderer.render();
    return rendered.asPng();
  } finally {
    rendered?.free();
    renderer.free();
  }
}

export const sharedPage = createSharedPage({ raster });
