// The server assigns a stable zero-based portrait. No name or user input in the URL.
export function avatar(cat) {
  return `<img class="avatar" width="40" height="40" src="/cats/${cat}.webp" alt="" draggable="false">`;
}
