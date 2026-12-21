import { sticker } from "./stickers.js";
import { MAX_SEATS } from "./capacity.js";

// A square viewport on a horizontal strip. One image fetch and decode for the room.
export const BAND_SPRITE = "/tour-cats/band-64b8d115d4.webp";
export const BAND_COUNT = 12;

export function bandAvatar(id) {
  const index = Number.isInteger(id) && id >= 0 && id < BAND_COUNT ? id : 0;
  const x = (100 * index) / (BAND_COUNT - 1);
  return `<img class="avatar tour-avatar" data-band-portrait="${index}" width="40" height="40" src="${BAND_SPRITE}" style="object-position:${x}% center" alt="" draggable="false">`;
}

export function avatar(cat, look, large = false) {
  const index = Number.isInteger(cat) && cat >= 0 && cat < MAX_SEATS ? cat : 0;
  if (look) {
    const image = large
      ? `<image href="/cats/${index}.webp" width="200" height="200"/>`
      : `<svg width="200" height="200" overflow="hidden"><image x="${-200 * index}" width="${MAX_SEATS * 200}" height="200" href="/cats/portraits-3d61c29b97.webp"/></svg>`;
    return `<svg class="avatar" data-portrait="${index}" width="40" height="40" viewBox="0 0 200 200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${sticker(index, look, image)}</svg>`;
  }
  const x = (100 * index) / (MAX_SEATS - 1);
  return `<img class="avatar" data-portrait="${index}" width="40" height="40" src="/cats/portraits-3d61c29b97.webp" style="object-position:${x}% center" alt="" draggable="false">`;
}
