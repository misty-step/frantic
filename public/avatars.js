import { sticker } from "./stickers.js";
import { MAX_SEATS } from "./capacity.js";

// A square viewport on a horizontal strip. One image fetch and decode for the room.
export const CAT_SPRITE = "/cats/portraits-c2533eb504.webp";
export const BAND_SPRITE = "/tour-cats/band-e8a7a02d69.webp";
export const BAND_COUNT = 12;

// Rows and rails crop the strip. Anything drawn larger than about 90px asks for the
// high-resolution master, with the strip underneath so the cat is there from the first frame.
function print(strip, index, count, large) {
  const at = `${(100 * index) / (count - 1)}% center`;
  const master = strip.slice(0, strip.lastIndexOf("/") + 1) + index + ".webp";
  return large
    ? `src="${master}" style="background:url(${strip}) ${at}/${100 * count}% 100%"`
    : `src="${strip}" style="object-position:${at}"`;
}

export function bandAvatar(id, large = false) {
  const index = Number.isInteger(id) && id >= 0 && id < BAND_COUNT ? id : 0;
  return `<img class="avatar tour-avatar" data-band-portrait="${index}" width="40" height="40" ${print(BAND_SPRITE, index, BAND_COUNT, large)} alt="" draggable="false">`;
}

export function avatar(cat, look, large = false) {
  const index = Number.isInteger(cat) && cat >= 0 && cat < MAX_SEATS ? cat : 0;
  if (look) {
    const strip = `<svg width="200" height="200" overflow="hidden"><image x="${-200 * index}" width="${MAX_SEATS * 200}" height="200" href="${CAT_SPRITE}"/></svg>`;
    const image = large
      ? strip + `<image href="/cats/${index}.webp" width="200" height="200"/>`
      : strip;
    return `<svg class="avatar" data-portrait="${index}" width="40" height="40" viewBox="0 0 200 200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${sticker(index, look, image)}</svg>`;
  }
  return `<img class="avatar" data-portrait="${index}" width="40" height="40" ${print(CAT_SPRITE, index, MAX_SEATS, large)} alt="" draggable="false">`;
}
