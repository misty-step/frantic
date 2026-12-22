// The site, permanent links, playback allowlist and RSS all read this list.
// Newest first. Omit film for a text-only release.
export const releases = [
  {
    slug: "sharper-punk-cats",
    date: "2026-12-22",
    title: "Every cat, redrawn sharp",
    summary:
      "All 24 player cats and 12 Tour bandmates are redrawn in the same bold photocopied ink as the cat on the homepage. Your cat keeps its face, its pose and anything you dressed it in.",
    source: "d7b62c3798b654c5dd93343152778862414b0f49",
    version: "v1.11.0",
    play: { href: "/", label: "Play Frantic" },
    notes: [
      [
        "Sharp at every size",
        "Cats stay crisp from the player list to Tour cards and shared score posters.",
      ],
    ],
  },
  {
    slug: "type-to-spell-and-clear-results",
    date: "2026-12-22",
    title: "Type your words, and see what you missed",
    summary:
      "On a keyboard you can now type letters to spell. On phones the Finish round button stays put, and results show your five best missed words first.",
    source: "947a5e98cb433af4f383e5b75f0f26f2a2e39076",
    version: "v1.10.0",
    play: { href: "/", label: "Play Frantic" },
    notes: [
      [
        "Type to spell",
        "Type the letters on the board and press Enter. Backspace takes back a letter and Escape clears.",
      ],
      [
        "Clearer results",
        "See how many of the board’s words you found. The five best misses come first; open the rest if you want them.",
      ],
    ],
  },
  {
    slug: "sign-in-and-sync",
    date: "2026-12-21",
    title: "Your streak on your phone and your computer",
    summary:
      "Sign in with an emailed link or a passkey to carry your streak, stats, tours and notification choices between devices. Playing without an account works as before.",
    source: "5f6206eb5f454c1c4e500afaa9296334d6be4fae",
    version: "v1.9.0",
    play: { href: "/?daily=1", label: "Play today’s Daily" },
    notes: [
      [
        "Sign in only if you want to",
        "Open Settings, then Sign in. Ask for a one-time email link or use a passkey. Games already saved on that browser come with you, and nothing is deleted.",
      ],
      [
        "Already had a passkey account?",
        "You’ll be asked to sign in once more. Choose Use a passkey and your games are where you left them.",
      ],
    ],
  },
  {
    slug: "balatro-polish-and-balance",
    date: "2026-12-21",
    title: "Fiery Pyro Cat, step-by-step score tally, and tested late-game balance",
    summary:
      "Pyro Cat gets custom flame-goggle art with full Light and Dark theme polish, cat modals add Previous/Next roster browsing, words tally step by step with a live score calculator, and 500+ identical-seed simulations tighten Glass repeat combos while keeping Scorched Earth lockout-free.",
    source: "10a55026ad8abe94aedae98434f06d2ef727de1b",
    version: "v1.8.0",
    play: { href: "/?tour=FRANTC", label: "Play Tour" },
    links: [
      { href: "/docs/simulacra-balance-proof.md", label: "Balance proof" },
      { href: "/docs/balance-report.md", label: "Policy audit" },
      { href: "/SKILL.md", label: "Developer guide (SKILL.md)" },
    ],
    notes: [
      [
        "A fierier Pyro Cat across Light and Dark",
        "Pyro Cat now wears flame-lit welding goggles, a clenched lit torch, and a volcanic ember sunburst that reads unmistakably from thumbnail to full modal. Cat sleeves, badges, and controls follow your system Light and Dark theme live.",
      ],
      [
        "Browse all 12 cats without closing, with tactile buttons everywhere",
        "Step through every bandmate using Previous and Next buttons, Left and Right arrow keys, or swipe, and jump straight into the full 12-cat roster from any band or shop modal. Plain-text controls like Go home, Leave game, and Copy link are now real tactile buttons with hover, press, focus, and disabled states.",
      ],
      [
        "Pin and shake juice, Balatro tally steps, and an accessible score calculator",
        "Pinned tiles, shakes, and rejected words react with crisp reduced-motion-safe animations. Every submitted word steps through base score, tile bonuses, cat multipliers, and cash with per-step deltas, and Run Info’s Score Table shows exact chip and multiplier equations live in place with keyboard and screen-reader support.",
      ],
      [
        "Identical-seed Simulacra balance proof (score, economy & lockouts)",
        "Capping Glass ×2 doubling to once per tile per word cut Bounty Cat × Copycat 3× gig spikes from 25.43% (v1.5.0) and 12.89% (v1.7.0) down to 3.31% (below non-Bounty high-roll 5.87%), cut word cap slams 87% to 0.53% of words (1.09% of gigs), and cut cash explosions (≥$200) from 69.0% down to 0.0% (peak cash mean $123.14 ± $23.58, p95 $159, max $178 vs $212.71 ± $36.52, p95 $262, max $295 in v1.5.0). Scorched Earth + reroll-burn recorded 0/420 softlocks and 0/420 obscure-only boards (down from 46/420 in v1.5.0) with 98.0%–99.5% expert win rates preserved.",
      ],
    ],
  },
  {
    slug: "clean-copycat-mark",
    date: "2026-12-21",
    title: "A sharper Copycat across every tab and icon",
    summary:
      "Frantic’s screaming Copycat cutout now leads your browser tab, home screen, in-game bar, and shared scorecards—clean, bold, and tuned for both Light and Dark mode.",
    source: "87f92319f11e911cc177addeafd775f7c57f3e6b",
    version: "v1.7.0",
    play: { href: "/?daily=1", label: "Play today’s Daily" },
    notes: [
      [
        "Instant recognition in every tab",
        "Optically tuned 16px and 32px favicons keep the Copycat’s ears, wide eyes, and chartreuse frame readable even when you have dozens of tabs open, adapting live as your theme switches between Light and Dark.",
      ],
      [
        "Crisp on your home screen",
        "Updated app and touch icons bring the clean die-cut Copycat cutout to phone home screens, bookmarks, and Daily push notifications with safe-zone framing so the ears never clip.",
      ],
      [
        "Locked up across the game",
        "The Copycat mark now pairs directly with the torn Frantic wordmark in timed rounds, Tour gigs, Release notes, Privacy and Terms, and shared Daily and Tour score posters.",
      ],
    ],
  },
  {
    slug: "fair-play",
    date: "2026-12-20",
    title: "A second chance on Scorched Earth",
    summary:
      "See the fire coming before you hire a cat. Get a fresh board if the ashes leave no familiar words, even with zero shakes left.",
    source: "49f5fea219832b2e38bcb1b2adec435d383cf7ad",
    version: "v1.6.0",
    play: { href: "/?tour=9XGQ2C", label: "Try Scorched Earth in Seattle" },
    notes: [
      [
        "Look for the gold ticket",
        "Tap Scorched Earth to see the rule before gig three. Each word burns its first and last tiles. Shakes skip those spaces, but a free reshuffle clears the ash without costing a turn.",
      ],
      [
        "Stack the cats",
        "Put Copycat just left of Bounty Cat. Hitting the mark now gives ×5.25 and one $4 payout. A word can score up to four times the gig target or 10,000 points, whichever is higher.",
      ],
      [
        "Count on the Daily standings",
        "Frantic replays your moves on the day’s board before ranking your score. You can still reload while the clock runs, and earlier results keep their original rules.",
      ],
    ],
  },
  {
    slug: "tactile-juice",
    date: "2026-12-20",
    title: "Punchier combos, custom volume, and verified share cards",
    summary:
      "Big words and bandmate combos now land with sharper timing and rising sound, Settings adds a volume slider, and Tour posters are verified by the server.",
    source: "9f67240f90a256808055e3b0919c0650a3a507cb",
    version: "v1.5.0",
    play: { href: "/?tour=FRANTC", label: "Play Tour" },
    notes: [
      [
        "Fine-tune your sound",
        "Open Settings to set your volume or toggle the gentle Combo beat that climbs during word streaks. Frantic remembers your mute and volume settings and stays silent until you tap.",
      ],
      [
        "Feel the biggest combos land",
        "High-scoring words, multiplier procs, Pin and Shake, and Copycat synergies hit with crisp impact frames and animated popups. Turn on Reduce Motion anytime to keep everything still.",
      ],
      [
        "Share authentic Tour posters",
        "Share tour now builds a 1200×630 poster directly from your verified run—complete with total score, word count, best word score, band cats, seed code, and date—so friends can trust the score and replay the same tour.",
      ],
    ],
  },
  {
    slug: "paper-cat",
    date: "2026-12-20",
    title: "A gentler lift for the cover cat",
    summary: "The cat rises just a little when you hover, even if you arrive before the page finishes loading.",
    source: "586e4e9f317468ae30eadcceae20345e4b6014e2",
    version: "v1.4.1",
    notes: [
      [
        "Same cat, softer spotlight",
        "Look for a warm glow on the lime paper or a violet glow in dark mode. If you prefer a still cover, turn on Reduce Motion on your device.",
      ],
    ],
  },
  {
    slug: "big-board",
    date: "2026-12-18",
    title: "Saturdays get nine more tiles",
    summary:
      "Look for the Big Board stamp on the Daily puzzle. You get a 5×5 board, the same two minutes and one shot at the leaderboard.",
    source: "a83caa27bae94d4a22f26d07ca1bd293ecc9c39e",
    version: "v1.0.0",
    notes: [
      [
        "Check the board before you start",
        "Saturday brings the bigger hunt. The rest of the week stays 4×4. Everyone plays the same board for a given date.",
      ],
      [
        "See what you found and missed",
        "Both counts sit beside your score. In a room, shared words count once for the group. Tap Missed to replay a word you overlooked.",
      ],
    ],
  },
  {
    slug: "daily-reminders",
    date: "2026-12-18",
    title: "A fix for missed Daily reminders",
    summary:
      "Your test notification could arrive even when the reminder you scheduled never did. We fixed the way Frantic sends Daily reminders.",
    source: "ec3c72f598e1c824873d3332503d81b926a4102d",
    notes: [
      [
        "Open Frantic once on the device you use for reminders",
        "Stay signed in so Frantic can update your existing reminder. On iPhone or iPad, use the icon on your Home Screen.",
      ],
      [
        "Keep your usual time",
        "You don’t need to turn on friend alerts or change your schedule. If you’ve already started today’s puzzle, Frantic stays quiet.",
      ],
    ],
  },
  {
    slug: "tour",
    date: "2026-12-17",
    title: "Frantic goes on Tour",
    summary:
      "Your band runs on words. Hire a crew of Copy Cats and play your way from Seattle to a sold-out show in Brooklyn.",
    source: "016188dda34a88b3066c77e67d2d537ee549a1f4",
    play: { href: "/?tour=FRANTC", label: "Play Tour" },
    film: {
      wide: "wide-2561eb2fd599d0b7.mp4",
      vertical: "vertical-585bb31cad4d3694.mp4",
      seconds: 38.4,
    },
    notes: [
      [
        "Play five words per gig, with no clock",
        "Choose Play solo, then Tour. Hit the target before you run out of words. Pin letters you like and shake the rest up to three times.",
      ],
      [
        "Build a band at the Merch Table",
        "Echo Cat plays the first and last tiles twice. Hire Quake Cat and every shake boosts your multiplier. Rearrange up to five cats to get more out of each word.",
      ],
      [
        "Face eight headliners across eight cities",
        "Check the skyline on your ticket and look for the headliner’s badge. That flaming skull means Scorched Earth. The first and last spaces of every word burn out for the rest of the gig.",
      ],
      [
        "Take the stage for an Encore",
        "Clear all three gigs in Brooklyn to unlock Encore. Take a bow or keep touring as the targets climb.",
      ],
      [
        "Play the tour from the film",
        "Use code FRANTC under Play solo to start with the same board, bag, shops and headliners. Send a friend your poster to see how far they get.",
      ],
      [
        "Change the set",
        "Open Tour setup for 4×4, 5×5 or 6×6 boards. Switch on Remix to start with special tiles and higher targets.",
      ],
    ],
  },
  {
    slug: "friends",
    date: "2026-12-17",
    title: "The Friends Update",
    summary:
      "Your friends can now challenge your Daily score from a single link. Settle the rematch on tomorrow’s board.",
    source: "73c83e6879a00e6455492faa67acb73e79af876e",
    film: {
      wide: "wide-0c4da9fc16740e05.mp4",
      vertical: "vertical-c29bade5c43436c6.mp4",
      seconds: 56,
    },
    notes: [
      [
        "Invite friends by link or QR code",
        "In My games, open Friends and tap Invite by link or QR code. You choose which requests to accept.",
      ],
      [
        "Add friends from a Daily score",
        "Set a public handle and your next Daily link will include Add friend. The preview keeps your words secret.",
      ],
      [
        "Compare scores on a friends-only leaderboard",
        "Switch the Daily leaderboard to Friends. Turn on score alerts to hear when a friend beats you.",
      ],
      [
        "Make it a daily habit",
        "Everyone gets the same board each day. Your next two-minute puzzle opens at local midnight. Set a reminder for days you haven’t played yet.",
      ],
      [
        "Keep your streak",
        "Save your games with a passkey, claim a handle and dress up your Copy Cat.",
      ],
      [
        "Stay in control",
        "Reset your invite in Friends to retire the link and QR code. Past challenges still open without the friend button. Guest scores and older anonymous links stay anonymous.",
      ],
    ],
  },
  {
    slug: "launch",
    date: "2026-12-16",
    title: "Frantic launches",
    summary:
      "One board, two minutes and a room full of people trying to find the words nobody else sees.",
    source: "d9a2b53e157b599cf8322480105e305a00e8d316",
    film: {
      wide: "wide-60184a57dd7ae7cf.mp4",
      vertical: "vertical-c942c85eef9edff2.mp4",
      seconds: 24,
    },
    notes: [
      [
        "Host a game for up to 24 players",
        "Invite up to 24 players by link, QR code or room code. Everyone chooses a cat. Guests can play without an account.",
      ],
      [
        "Cancel words your friends also find",
        "In Classic, everyone who found the same word loses those points. At the bell, see who survived the clashes and won the round.",
      ],
      [
        "Pick a board from 4×4 to 6×6",
        "Choose a 4×4, 5×5 or 6×6 board. Set the minimum word length or try First Dibs, where the first player to find a word keeps it.",
      ],
      [
        "Catch what you missed",
        "Browse missed words by length, tap one to replay its path and look up its meaning when available.",
      ],
    ],
  },
];

const media = new Set(
  releases.flatMap((r) =>
    r.film ? [r.film.wide, r.film.vertical].map((file) => r.slug + "/" + file) : [],
  ),
);
const missing = () => new Response("Not found.", { status: 404 });

export async function filmResponse(request, bucket) {
  const key = new URL(request.url).pathname.slice("/media/".length);
  if (!media.has(key)) return missing();
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const file = await bucket.head(key);
  if (!file) return missing();
  const headers = new Headers({
    "Content-Type": "video/mp4",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    "Content-Length": String(file.size),
    ETag: file.httpEtag,
    "X-Content-Type-Options": "nosniff",
  });
  if (request.headers.get("If-None-Match") === file.httpEtag)
    return new Response(null, { status: 304, headers });
  if (request.method === "HEAD") return new Response(null, { headers });
  // Pass only the requested byte interval through R2. Never buffer a movie in the Worker.
  const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") || "");
  let range;
  if (
    match &&
    (match[1] || match[2]) &&
    (!request.headers.has("If-Range") || request.headers.get("If-Range") === file.httpEtag)
  ) {
    const offset = match[1] ? Number(match[1]) : Math.max(0, file.size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(file.size - 1, Number(match[2])) : file.size - 1;
    if (offset > end)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + file.size },
      });
    range = { offset, length: end - offset + 1 };
    headers.set("Content-Range", `bytes ${offset}-${end}/${file.size}`);
    headers.set("Content-Length", String(range.length));
  }
  const movie = await bucket.get(key, range ? { range } : undefined);
  return movie ? new Response(movie.body, { headers, status: range ? 206 : 200 }) : missing();
}

const host = "https://frantic.mistystep.io";
const path = (r) => "/releases/" + r.slug;
const source = (r) =>
  "https://github.com/misty-step/frantic/" +
  (r.version ? "releases/tag/" + r.version : "commit/" + r.source);
const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const date = (r) => new Date(r.date + "T00:00:00Z");
function feed() {
  return `<?xml version="1.0" encoding="UTF-8"?>
 <rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
 <title>Frantic release notes</title><link>${host}/releases</link>
 <atom:link href="${host}/releases.xml" rel="self" type="application/rss+xml"/>
 <description>New ways to play Frantic solo and with friends.</description>
 ${releases
   .map(
     (
       r,
     ) => `<item><title>${esc(r.title)}</title><link>${host + path(r)}</link><guid>${host + path(r)}</guid>
 <pubDate>${date(r).toUTCString()}</pubDate>
 <description>${esc(r.summary + "\n\n" + r.notes.map(([title, detail]) => title + " — " + detail).join("\n\n"))}</description></item>`,
   )
   .join("")}
 </channel></rss>`;
}

const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
const rss =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4a16 16 0 0 1 16 16M4 10a10 10 0 0 1 10 10"/><circle cx="6" cy="18" r="1.5" fill="currentColor"/></svg>';
function poster(r) {
  const film = r.film;
  if (!film) return "";
  const seconds = Math.round(film.seconds);
  const duration = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  return `<a class="screen" href="/media/${r.slug}/${film.wide}" data-vertical="/media/${r.slug}/${film.vertical}" data-title="${esc(r.title)}" data-track="/films/${r.slug}.en.vtt" aria-label="Watch ${esc(r.title)} · ${duration}">
 <img src="/films/${r.slug}.jpg" alt="" width="1200" height="675"/>
 <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8Z" fill="currentColor"/></svg>Watch <b>${duration}</b></span></a>`;
}

function article(r, detail) {
  const stamp = date(r).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const title = esc(r.title);
  const play = r.play ?? { href: "/?daily=1", label: "Play Daily" };
  return `<article data-release="${r.slug}" class="entry${detail ? " detail" : ""}${r.film ? "" : " text-only"}">
 <div class="byline"><time datetime="${r.date}">${stamp}</time>
 <a class="source" href="${source(r)}" target="_blank" rel="noopener noreferrer">${r.version || "Source"} ↗</a></div>
 ${detail ? `<h1>${title}</h1>` : `<h2><a href="${path(r)}">${title}</a></h2>`}
 ${poster(r)}
 <div class="copy"><p>${esc(r.summary)}</p><ul>${r.notes
   .slice(0, detail ? undefined : 3)
   .map(([name, line]) =>
     detail ? `<li><strong>${esc(name)}.</strong> ${esc(line)}</li>` : `<li>${esc(name)}</li>`,
   )
   .join("")}</ul>
 <div class="row">
 ${detail ? `<a class="read" href="${esc(play.href)}">${esc(play.label)} ${arrow}</a>` : `<a class="read" href="${path(r)}" aria-label="Full notes for ${title}">Full notes ${arrow}</a>`}
 ${(r.links || []).map((link) => `<a class="doc-link" href="${esc(link.href)}">${esc(link.label)}</a>`).join("")}
 <button class="share-note" data-link="${path(r)}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11v9h14v-9M12 3v12M7 8l5-5 5 5"/></svg>Share</button>
 </div></div></article>`;
}

function page(item) {
  const title = item ? esc(item.title) + " · Frantic" : "Release notes · Frantic";
  const description = item
    ? esc(item.summary)
    : "Watch the latest Frantic films and catch up on new ways to play.";
  const url = host + (item ? path(item) : "/releases");
  const cover = item || releases[0];
  return `<!doctype html><html lang="en"><head>
 <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
 <meta name="color-scheme" content="light dark"><meta name="theme-color" content="#d0fb37">
 <title>${title}</title><meta name="description" content="${description}">
 <link rel="canonical" href="${url}"><link rel="alternate" type="application/rss+xml" title="Frantic release notes" href="/releases.xml">
 <meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
 <meta property="og:url" content="${url}"><meta property="og:type" content="article"><meta property="og:image" content="${host}${cover?.film ? "/films/" + cover.slug + ".jpg" : "/share.png"}">
 <meta name="twitter:card" content="summary_large_image">
 <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32-light.png" media="(prefers-color-scheme: light)" data-theme-icon="light"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32-dark.png" media="(prefers-color-scheme: dark)" data-theme-icon="dark"><link rel="icon" type="image/png" sizes="16x16" href="/favicon-16-light.png" media="(prefers-color-scheme: light)" data-theme-icon="light"><link rel="icon" type="image/png" sizes="16x16" href="/favicon-16-dark.png" media="(prefers-color-scheme: dark)" data-theme-icon="dark"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest"><script src="/manaburn/src/theme-init.js"></script>
 <link rel="stylesheet" href="/manaburn/src/manaburn.css"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/releases.css">
 <script type="module" src="/releases.js"></script>
 </head><body class="pressroom">
 <div class="flags" aria-hidden="true"></div>
 <header><a href="/" class="mark brand-lockup"><img class="brand-mark" src="/copycat-mark.webp" width="48" height="48" alt="" aria-hidden="true"><img alt="Frantic" src="/wordmark.webp"></a>
 <nav><a href="/releases.xml" class="feed" aria-label="RSS feed">${rss}<span>RSS</span></a><a class="play-link" href="/">Play Frantic ${arrow}</a></nav></header>
 <main>${item ? `<a class="return" href="/releases">${arrow} All release notes</a>${article(item, true)}` : `<h1 class="mast">Release notes</h1>${releases.map((r) => article(r, false)).join("")}`}</main>
 <div class="end"><a href="https://mistystep.io" target="_blank" rel="noopener noreferrer" class="studio"><img src="/manaburn/src/mark-dark.svg" alt="">Misty Step</a><div class="end-links"><a href="/privacy">Privacy</a><a href="/terms">Terms of Service</a><a href="/SKILL.md">SKILL.md</a><a class="feed" href="/releases.xml">${rss} Follow via RSS</a></div></div>
 <dialog id="modal"></dialog><div id="notice" role="status"></div></body></html>`;
}

export function releaseResponse(request) {
  const route = new URL(request.url).pathname;
  if (
    route.endsWith("/") &&
    (route === "/releases/" || releases.some((r) => path(r) + "/" === route))
  ) {
    const u = new URL(request.url);
    u.pathname = route.slice(0, -1);
    return Response.redirect(u.href, 308);
  }
  const xml = route === "/releases.xml";
  const item = releases.find((r) => path(r) === route);
  if (!xml && !item && route !== "/releases") return missing();
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  return new Response(request.method === "HEAD" ? null : xml ? feed() : page(item), {
    headers: {
      "Content-Type": (xml ? "application/rss+xml" : "text/html") + "; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Content-Security-Policy":
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
