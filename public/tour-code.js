// Plain 4×4 keeps the original six-character code. Every other setup has one suffix.
export const seedPattern = /^[2-9A-HJ-NP-Z]{6}$/;
export const tourTicketPattern = /^[0-9a-f]{32}$/;

export function tourCode({ seed, size = 4, remix = false }) {
  if (
    typeof seed !== "string" ||
    !seedPattern.test(seed) ||
    ![4, 5, 6].includes(size) ||
    typeof remix !== "boolean"
  )
    throw TypeError("Invalid tour setup.");
  return size === 4 && !remix ? seed : seed + "-" + size + (remix ? "R" : "C");
}

export function parseCode(code) {
  if (typeof code !== "string") return null;
  const seed = code.slice(0, 6),
    suffix = code.slice(6);
  if (!seedPattern.test(seed) || (suffix && !/^-(4R|[56][CR])$/.test(suffix))) return null;
  return { seed, size: suffix ? Number(suffix[1]) : 4, remix: suffix[2] === "R" };
}

// Verified Tour share URLs carry only a server-minted 32-hex ticket ID — never
// spoofable score, word count, city or band parameters in the path or query string.
export function tourTicketPath(id) {
  if (typeof id !== "string" || !tourTicketPattern.test(id))
    throw TypeError("Invalid tour ticket ID.");
  return `/tour/${id}`;
}

export function parseTourTicketPath(pathname) {
  if (typeof pathname !== "string") return null;
  const match = /^\/tour\/([0-9a-f]{32})(\.png)?$/.exec(pathname);
  if (!match) return null;
  return { id: match[1], isImage: !!match[2] };
}
