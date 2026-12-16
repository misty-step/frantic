import { MAX_SEATS } from "./capacity.js";

// A square viewport on a horizontal strip. One image fetch and decode for the room.
export function avatar(cat) {
  const index = Number.isInteger(cat) && cat >= 0 && cat < MAX_SEATS ? cat : 0;
  const x = (100 * index) / (MAX_SEATS - 1);
  return `<img class="avatar" data-portrait="${index}" width="40" height="40" src="/cats/portraits-3d61c29b97.webp" style="object-position:${x}% center" alt="" draggable="false">`;
}
