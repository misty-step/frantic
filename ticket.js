import { sticker } from "./public/stickers.js";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import wasm from "@resvg/resvg-wasm/index_bg.wasm";

let ready;
const stamp = (day) =>
  new Date(day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const points = (n) => n + (n === 1 ? " point" : " points");
const caption = (card) =>
  `Frantic Daily · ${stamp(card.day)} · ${points(card.points)} · ${card.count} ${card.count === 1 ? "word" : "words"}`;

function image(bytes) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return "data:image/png;base64," + btoa(raw);
}

// Build the preview from an allowlist of numeric stats and bundled artwork.
// No renderer inputs come from query strings or an uploaded image.
async function poster(card, assets, origin) {
  async function read(path) {
    const res = await assets.fetch(origin + path);
    if (!res.ok) throw new Error("Missing poster asset");
    return new Uint8Array(await res.arrayBuffer());
  }
  const [font, cat, logo] = await Promise.all([
    read("/fonts/BarlowCondensed-BlackItalic.ttf"),
    read("/tickets/" + card.cat + ".png"),
    read("/tickets/wordmark.png"),
    (ready ??= initWasm(wasm)),
  ]);
  const burst = Array.from({ length: 36 }, (_, i) => {
    const angle = (i * Math.PI) / 18;
    const radius = i % 2 ? 190 : 270;
    return [252 + radius * Math.cos(angle), 391 + radius * Math.sin(angle)].join(",");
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" font-family="Barlow Condensed" font-style="italic" font-weight="900" text-anchor="middle">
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
        ? `<g transform="translate(17 139) scale(2.25)" stroke-linecap="round" stroke-linejoin="round">${sticker(card.cat, card.look, `<image width="200" height="200" xlink:href="${image(cat)}"/>`)}</g>`
        : `<image x="20" y="158" width="460" height="460" xlink:href="${image(cat)}"/>`
    }
    <image x="54" y="33" width="412" height="142" transform="rotate(-5 260 104)" xlink:href="${image(logo)}"/>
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

export async function sharedPage(request, env, ctx) {
  const url = new URL(request.url);
  if (/^\/i\/[0-9a-f]{32}$/.test(url.pathname) && ["GET", "HEAD"].includes(request.method)) {
    // Resolve the person only inside the app. Chat crawlers get a generic invitation.
    return shareShell(
      env,
      request,
      url.origin + url.pathname,
      url.origin + "/share.png",
      "Add me on Frantic",
      "Compare Daily scores on the Friends leaderboard.",
    );
  }
  const match = /^\/s\/([0-9a-f]{32})(\.png)?$/.exec(url.pathname);
  const missing = () => new Response("Score not found.", { status: 404 });
  if (!match || !["GET", "HEAD"].includes(request.method)) return missing();
  const path = url.origin + "/s/" + match[1];
  const png = path + ".png";
  if (match[2]) {
    const cached = await caches.default.match(png);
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
    if (!head) ctx.waitUntil(caches.default.put(png, res.clone()));
    return res;
  }
  return shareShell(
    env,
    request,
    path,
    png,
    "Can you beat " + points(card.points) + "?",
    caption(card),
    card,
  );
}

async function shareShell(env, request, path, png, title, description, card) {
  const page = await env.ASSETS.fetch(new URL("/", path).href);
  const headers = new Headers(page.headers);
  for (const field of ["content-length", "etag", "content-encoding", "last-modified"])
    headers.delete(field);
  headers.set("Cache-Control", "no-cache");
  headers.set("X-Robots-Tag", "noindex");
  const html = (await page.text()).replace(
    /<title>[^]*?(?=<link rel="icon")/,
    `<title>${title}${card ? " · Frantic Daily" : ""}</title>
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
    ${card ? `<meta name="frantic-score" content="${card.points}" data-day="${card.day}" />` : ""}
    `,
  );
  return new Response(request.method === "HEAD" ? null : html, { headers });
}
