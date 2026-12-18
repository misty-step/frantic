// Plain 4×4 keeps the original six-character code. Every other setup has one suffix.
export const seedPattern = /^[2-9A-HJ-NP-Z]{6}$/;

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

// A poster adds public stats between the seed and its optional setup suffix.
export function tourPath(s) {
  const code = tourCode(s);
  const lineup = s.band.map(({ id }) => String.fromCharCode(97 + id)).join("") || "x";
  return `/tour/${s.seed}-${s.city}-${s.best}-${lineup}${code.slice(6)}`;
}

export function parseTourPath(pathname) {
  if (typeof pathname !== "string") return null;
  const match =
    /^\/tour\/([A-Z2-9]{6})-([1-9]\d{0,5})-(0|[1-9]\d{0,11})-([a-l]{1,5}|x)(-\d[A-Z])?(\.png)?$/.exec(
      pathname,
    );
  if (!match) return null;
  const [, seed, city, best, lineup, suffix = "", image] = match;
  const setup = parseCode(seed + suffix);
  if (!setup) return null;
  const band = lineup === "x" ? [] : [...lineup].map((c) => ({ id: c.charCodeAt(0) - 97 }));
  return { ...setup, city: Number(city), best: Number(best), band, isImage: !!image };
}
