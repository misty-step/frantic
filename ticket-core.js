import { sticker } from "./public/stickers.js";
import { parseTourTicketPath } from "./public/tour-code.js";

const CITIES = [
  "Seattle",
  "Portland",
  "Oakland",
  "Austin",
  "Memphis",
  "Nashville",
  "Detroit",
  "Brooklyn",
];
const num = (n) => Number(n || 0).toLocaleString("en-US");
const stamp = (day) =>
  new Date(day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const points = (n) => num(n) + (n === 1 ? " point" : " points");
const caption = (card) =>
  `Frantic Daily · ${stamp(card.day)} · ${points(card.points)} · ${card.count} ${card.count === 1 ? "word" : "words"}`;
const tourCaption = (card) =>
  `Frantic Tour · ${card.seed} · City ${card.city} · ${points(card.points)} · ${card.count} ${card.count === 1 ? "word" : "words"} · Best word ${num(card.best)}`;

function image(bytes) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return "data:image/png;base64," + btoa(raw);
}

// Build the Daily preview strictly from server-stored numeric stats and bundled artwork.
// No renderer inputs ever come from URL query strings or untrusted request parameters.
export function dailySvg(card, { catUri, logoUri, markUri } = {}) {
  const burst = Array.from({ length: 36 }, (_, i) => {
    const angle = (i * Math.PI) / 18;
    const radius = i % 2 ? 190 : 270;
    return [
      (252 + radius * Math.cos(angle)).toFixed(1),
      (391 + radius * Math.sin(angle)).toFixed(1),
    ].join(",");
  }).join(" ");
  const lime = "#d0fb37",
    paper = "#fffef9",
    ink = "#111110";
  const size = card.points < 100 ? 310 : card.points < 1000 ? 260 : 202;
  const stats = [
    [card.count, card.count === 1 ? "WORD" : "WORDS"],
    [card.longest, "LONGEST"],
    [card.streak, "DAY STREAK"],
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" font-family="Barlow Condensed" font-style="italic" font-weight="900" text-anchor="middle">
    <defs>
      <pattern id="dot" patternUnits="userSpaceOnUse" width="13" height="13"><circle cx="4" cy="4" r="1.7" fill="${ink}" opacity=".32"/></pattern>
      <pattern id="race" patternUnits="userSpaceOnUse" width="48" height="48" y="582"><rect width="48" height="48" fill="${lime}"/><path d="M0 0h24v24H0zM24 24h24v24H24z" fill="${ink}"/></pattern>
    </defs>
    <rect width="1200" height="630" fill="${lime}"/>
    <rect width="590" height="630" fill="url(#dot)"/>
    <path d="M565 0H1200V630H445Z" fill="${ink}"/>
    <polygon points="${burst}" fill="${paper}"/>
    ${
      card.look
        ? `<g transform="translate(17 139) scale(2.25)" stroke-linecap="round" stroke-linejoin="round">${sticker(card.cat, card.look, `<image width="200" height="200" xlink:href="${catUri}"/>`)}</g>`
        : `<image x="20" y="158" width="460" height="460" xlink:href="${catUri}"/>`
    }
    ${
      markUri
        ? `<g transform="rotate(-5 260 104)"><image x="122" y="42" width="340" height="117" xlink:href="${logoUri}"/><image x="34" y="42" width="108" height="108" transform="rotate(-4 88 96)" xlink:href="${markUri}"/></g>`
        : `<image x="54" y="33" width="412" height="142" transform="rotate(-5 260 104)" xlink:href="${logoUri}"/>`
    }
    <g transform="rotate(-3 845 80)">
      <rect x="629" y="43" width="160" height="73" fill="#5146f7"/>
      <text x="708" y="100" font-size="63" fill="${paper}">DAILY</text>
      <text x="945" y="99" font-size="59" fill="${paper}">${stamp(card.day).toUpperCase()}</text>
    </g>
    <text x="840" y="361" font-size="${size}" fill="${lime}">${card.points}</text>
    <text x="840" y="424" font-size="64" fill="${lime}">${card.points === 1 ? "POINT" : "POINTS"}</text>
    <path d="M560 458h560M747 480v70m183-70v70" stroke="#696965" stroke-width="3"/>
    ${stats.map(([n, label], i) => `<text x="${650 + i * 190}" y="518" font-size="58" fill="${paper}">${n}</text><text x="${650 + i * 190}" y="555" font-size="35" fill="${paper}">${label}</text>`).join("")}
    <rect y="582" width="1200" height="48" fill="url(#race)"/>
  </svg>`;
}

// Build the Tour preview strictly from server-verified saved run records:
// total score, word count, best word score, city, band cats, seed code and date.
export function tourSvg(card, { catUris, logoUri, markUri } = {}) {
  const lime = "#d0fb37",
    paper = "#fffef9",
    ink = "#11110f",
    violet = "#5146f7";
  const burst = Array.from({ length: 36 }, (_, i) => {
    const angle = (i * Math.PI) / 18;
    const radius = i % 2 ? 185 : 260;
    return [
      (258 + radius * Math.cos(angle)).toFixed(1),
      (388 + radius * Math.sin(angle)).toFixed(1),
    ].join(",");
  }).join(" ");
  const where = (CITIES[card.city - 1] || "Encore").toUpperCase();
  const scoreText = num(card.points);
  const scoreSize =
    scoreText.length <= 3
      ? 248
      : scoreText.length <= 5
        ? 206
        : scoreText.length <= 7
          ? 162
          : scoreText.length <= 9
            ? 126
            : 102;
  const bestText = num(card.best);
  const bestSize = bestText.length <= 4 ? 54 : bestText.length <= 6 ? 46 : 36;
  const n = catUris.length;
  const catSize = n === 1 ? 370 : n === 2 ? 295 : n === 3 ? 255 : n === 4 ? 226 : 204;
  const spread = n <= 1 ? 0 : Math.min(165, 310 / (n - 1));
  const catsMarkup = catUris
    .map((uri, i) => {
      const cx = 258 + (i - (n - 1) / 2) * spread;
      const x = Math.round(cx - catSize / 2);
      const y = Math.round(542 - catSize - (n > 1 ? (i % 2) * 38 : 16));
      return `<image xlink:href="${uri}" x="${x}" y="${y}" width="${catSize}" height="${catSize}"/>`;
    })
    .join("");
  const dayText = card.day ? stamp(card.day).toUpperCase() : "";
  const cityLabel = card.city > 8 ? `ENCORE ${card.city - 8}` : `CITY ${card.city}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" font-family="Barlow Condensed" font-style="italic" font-weight="900" text-anchor="middle">
    <defs>
      <pattern id="dots" patternUnits="userSpaceOnUse" width="12" height="12"><circle cx="4" cy="4" r="1.7" fill="${ink}" opacity=".32"/></pattern>
      <pattern id="race" patternUnits="userSpaceOnUse" width="48" height="48" y="582"><rect width="48" height="48" fill="${lime}"/><path d="M0 0h24v24H0zM24 24h24v24H24z" fill="${ink}"/></pattern>
    </defs>
    <rect width="1200" height="630" fill="${lime}"/>
    <rect width="610" height="630" fill="url(#dots)"/>
    <path d="M565 0H1200V630H445Z" fill="${ink}"/>
    <polygon points="${burst}" fill="${paper}"/>
    ${catsMarkup}
    ${
      markUri
        ? `<g transform="rotate(-4.5 236 93)"><image x="108" y="35" width="322" height="111" xlink:href="${logoUri}"/><image x="24" y="36" width="102" height="102" transform="rotate(-4 75 87)" xlink:href="${markUri}"/></g>`
        : `<image x="42" y="26" width="388" height="134" transform="rotate(-4.5 236 93)" xlink:href="${logoUri}"/>`
    }
    <g transform="rotate(-2.5 855 82)">
      <rect x="582" y="42" width="150" height="68" fill="${violet}"/>
      <text x="656" y="96" font-size="58" fill="${paper}">TOUR</text>
      <text x="748" y="96" font-size="54" text-anchor="start" fill="${lime}">${card.seed}</text>
      ${dayText ? `<text x="1158" y="92" font-size="33" text-anchor="end" fill="${paper}" opacity=".85">${dayText}</text>` : ""}
    </g>
    <text x="855" y="336" font-size="${scoreSize}" fill="${lime}">${scoreText}</text>
    <text x="855" y="396" font-size="52" fill="${lime}">${card.won ? "SOLD OUT · POINTS" : card.points === 1 ? "POINT" : "POINTS"}</text>
    <path d="M548 434h608M744 456v78M964 456v78" stroke="#696965" stroke-width="3"/>
    <text x="646" y="502" font-size="54" fill="${paper}">${card.count}</text>
    <text x="646" y="538" font-size="32" fill="${paper}">${card.count === 1 ? "WORD" : "WORDS"}</text>
    <text x="854" y="502" font-size="${bestSize}" fill="${paper}">${bestText}</text>
    <text x="854" y="538" font-size="32" fill="${paper}">BEST WORD</text>
    <text x="1062" y="502" font-size="48" fill="${lime}">${cityLabel}</text>
    <text x="1062" y="538" font-size="32" fill="${paper}">${where}</text>
    <rect y="582" width="1200" height="48" fill="url(#race)"/>
  </svg>`;
}

function edgeCache() {
  return typeof caches !== "undefined" ? caches.default : null;
}

function publicOrigin(request, url) {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
  if (proto === "https" && url.protocol === "http:") return "https://" + url.host;
  return url.origin;
}

export function createSharedPage({ raster }) {
  async function poster(card, assets, origin) {
    async function read(path) {
      const res = await assets.fetch(origin + path);
      if (!res.ok) throw new Error("Missing poster asset");
      return new Uint8Array(await res.arrayBuffer());
    }
    const [font, cat, logo, mark] = await Promise.all([
      read("/fonts/BarlowCondensed-BlackItalic.ttf"),
      read("/tickets/" + card.cat + ".png"),
      read("/tickets/wordmark.png"),
      read("/tickets/copycat-mark.png"),
    ]);
    const svg = dailySvg(card, { catUri: image(cat), logoUri: image(logo), markUri: image(mark) });
    return raster(svg, font);
  }

  async function tourPoster(card, assets, origin) {
    async function read(path) {
      const res = await assets.fetch(origin + path);
      if (!res.ok) throw new Error("Tour art unavailable");
      return new Uint8Array(await res.arrayBuffer());
    }
    const band = Array.isArray(card.band) ? card.band : [];
    const files = band.length ? band.map((id) => "/tickets/tour-" + id + ".png") : ["/tickets/12.png"];
    const [font, logo, mark, cats] = await Promise.all([
      read("/fonts/BarlowCondensed-BlackItalic.ttf"),
      read("/tickets/wordmark.png"),
      read("/tickets/copycat-mark.png"),
      Promise.all(files.map(read)),
    ]);
    const svg = tourSvg(card, { catUris: cats.map(image), logoUri: image(logo), markUri: image(mark) });
    return raster(svg, font);
  }

  async function shareShell(env, request, assetOrigin, path, png, title, description, meta = {}) {
    const page = await env.ASSETS.fetch(new URL("/", assetOrigin).href);
    const headers = new Headers(page.headers);
    for (const field of ["content-length", "etag", "content-encoding", "last-modified"])
      headers.delete(field);
    headers.set("Cache-Control", "no-cache");
    headers.set("X-Robots-Tag", "noindex");
    const extraMeta = meta.daily
      ? `<meta name="frantic-score" content="${meta.daily.points}" data-day="${meta.daily.day}" />`
      : meta.tour
        ? `<meta name="frantic-tour" content="${meta.tour.id}" data-seed="${meta.tour.card.seed}" data-city="${meta.tour.card.city}" data-points="${meta.tour.card.points}" data-best="${meta.tour.card.best}" data-count="${meta.tour.card.count}" data-band="${(meta.tour.card.band || []).join(",")}" data-day="${meta.tour.card.day || ""}" />`
        : "";
    const suffix = meta.daily ? " · Frantic Daily" : meta.tour ? " · Frantic Tour" : "";
    const pageTitle = title.endsWith(suffix) ? title : title + suffix;
    const html = (await page.text()).replace(
      /<title>[^]*?(?=<link rel="icon")/,
      `<title>${pageTitle}</title>
    <meta name="description" content="${description}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${path}" />
    <meta property="og:image" content="${png}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${description}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${png}" />
    ${extraMeta}
    `,
    );
    return new Response(request.method === "HEAD" ? null : html, { headers });
  }

  // Verified Tour share cards render strictly from server-replayed Tour ticket IDs.
  // Unverified IDs and spoofed URL path/query score params are rejected or ignored.
  async function tourShare(request, env, url, ctx) {
    const missing = () => new Response("Tour not found.", { status: 404 });
    const tour = parseTourTicketPath(url.pathname);
    if (!tour || !["GET", "HEAD"].includes(request.method)) return missing();
    const origin = publicOrigin(request, url);
    const path = origin + "/tour/" + tour.id;
    const png = path + ".png";
    const head = request.method === "HEAD";
    const cache = edgeCache();
    if (tour.isImage && cache) {
      const cached = await cache.match(png);
      if (cached) return head ? new Response(null, { headers: cached.headers }) : cached;
    }
    const card = await env.LEDGER.getByName("frantic").tourCard(tour.id);
    if (!card) return missing();
    if (!tour.isImage) {
      return shareShell(
        env,
        request,
        url.origin,
        path,
        png,
        `Can you beat ${points(card.points)} · ${card.seed}?`,
        tourCaption(card),
        { tour: { id: tour.id, card } },
      );
    }
    const headers = {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    };
    const bytes = head ? null : await tourPoster(card, env.ASSETS, url.origin);
    const response = new Response(bytes, { headers });
    if (!head && cache && ctx?.waitUntil) ctx.waitUntil(cache.put(png, response.clone()));
    return response;
  }

  return async function sharedPage(request, env, ctx) {
    const url = new URL(request.url);
    const origin = publicOrigin(request, url);
    if (/^\/i\/[0-9a-f]{32}$/.test(url.pathname) && ["GET", "HEAD"].includes(request.method)) {
      return shareShell(
        env,
        request,
        url.origin,
        origin + url.pathname,
        origin + "/share.png",
        "Add me on Frantic",
        "Compare Daily scores on the Friends leaderboard.",
      );
    }
    if (url.pathname.startsWith("/tour/")) return tourShare(request, env, url, ctx);
    const match = /^\/s\/([0-9a-f]{32})(\.png)?$/.exec(url.pathname);
    const missing = () => new Response("Score not found.", { status: 404 });
    if (!match || !["GET", "HEAD"].includes(request.method)) return missing();
    // Always strip query params from canonical URLs and cache keys.
    const path = origin + "/s/" + match[1];
    const png = path + ".png";
    const cache = edgeCache();
    if (match[2] && cache) {
      const cached = await cache.match(png);
      if (cached)
        return request.method === "HEAD" ? new Response(null, { headers: cached.headers }) : cached;
    }
    const card = await env.LEDGER.getByName("frantic").card(match[1]);
    if (!card) return missing();
    const head = request.method === "HEAD";
    if (match[2]) {
      const bytes = head ? null : await poster(card, env.ASSETS, url.origin);
      const res = new Response(bytes, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
      if (!head && cache && ctx?.waitUntil) ctx.waitUntil(cache.put(png, res.clone()));
      return res;
    }
    return shareShell(
      env,
      request,
      url.origin,
      path,
      png,
      "Can you beat " + points(card.points) + "?",
      caption(card),
      { daily: card },
    );
  };
}
