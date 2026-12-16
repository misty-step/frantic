// The server assigns a stable zero-based seat. No name or user input in the URL.
export function avatar(seat) {
  return `<img class="avatar" width="40" height="40" src="/cats/${seat}.webp" alt="" draggable="false">`;
}
