const host = "https://frantic.mistystep.io";
const updated = "December 21, 2026";

const arrow =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
const themeIcons = {
  system:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" stroke="none"/></svg>',
};

const docs = {
  "/privacy": {
    slug: "privacy",
    title: "Privacy Policy",
    description:
      "Plain-English summary of what Frantic stores, how optional accounts and reminders work, and how to reach Misty Step.",
    lead: "Frantic is built so you can play immediately without handing over an email address or creating an account. Here is what the game actually stores and sends when you use it.",
    sections: [
      {
        heading: "Who runs Frantic",
        paragraphs: [
          'Frantic is operated by <strong>Misty Step</strong>. For privacy questions, data access, or deletion requests, email <a href="mailto:hello@mistystep.io">hello@mistystep.io</a>.',
        ],
      },
      {
        heading: "Guest play and local browser storage",
        paragraphs: [
          "You can play Daily puzzles, Tour, Solo practice, and Multiplayer rooms as a guest. Your browser saves local settings (theme, sound, and haptics), room seat tokens, active Tour progress, local match history, and a random guest recovery key in browser storage.",
          "Clearing browser storage removes local data and guest access unless you backed up your guest recovery key or signed in to an account.",
        ],
      },
      {
        heading: "Optional accounts, profiles, and friends",
        paragraphs: [
          "You can sign in with an emailed one-time link or a passkey. There are no passwords. If you use email, we store your address and send the sign-in link through Cloudflare. If you use a passkey, we store its public key. Sign-in records (including your session token, IP address, and browser type) are kept in Cloudflare D1, and your session uses a secure HttpOnly cookie.",
          "Your game records (Daily runs, Tour runs, Solo practice, and Multiplayer summaries) and notification choices are kept on Cloudflare Durable Objects. When you sign in, games already saved for this browser are added to your account so they appear on your other devices. Your email address is never shown to other players.",
          "If you set a public profile, your chosen display name, @handle, and Copy Cat look appear on Daily leaderboards, friend lists, and new score share links. You can reset your public profile at any time in Settings.",
        ],
      },
      {
        heading: "Multiplayer rooms and shared links",
        paragraphs: [
          "Multiplayer rooms store player display names, chosen cats, hashed seat identifiers, and words played during the match. Rooms expire automatically four hours after creation.",
          "Shared Daily score links and Tour posters display only the spoiler-free card summary (such as points, word count, streak, or city reached). They never include your word list or recovery key.",
        ],
      },
      {
        heading: "Optional Daily reminders and friend score alerts",
        paragraphs: [
          "Notifications are off by default. If you turn on Daily reminders or friend score alerts, Frantic stores your browser’s Web Push endpoint, encryption keys, preferred reminder time, and time zone so our server can send encrypted alerts to that device.",
          "Turning notifications off in Settings or signing out deletes that device’s reminder record.",
        ],
      },
      {
        heading: "Optional usage and error diagnostics",
        paragraphs: [
          "When diagnostics are enabled on our server, Frantic sends minimal event counts (such as game opens, round starts, and score shares) and grouped error reports to PostHog and/or Sentry so we can keep the game working smoothly.",
          "Frantic does not load third-party ad trackers or cross-origin analytics scripts in your browser, and diagnostics exclude player names, account keys, played words, board paths, and push subscription URLs.",
        ],
      },
      {
        heading: "Data retention, security, and your choices",
        paragraphs: [
          "We keep account records while your account remains active and expire temporary multiplayer rooms and sign-in links automatically. We use standard transport encryption, hashed session tokens, and encrypted Web Push payloads, though no online service can promise absolute security.",
          'You can manage local preferences in Settings, clear your browser storage, turn off notifications, reset your public profile, or email <a href="mailto:hello@mistystep.io">hello@mistystep.io</a> to request account deletion or ask about your data.',
        ],
      },
    ],
  },
  "/terms": {
    slug: "terms",
    title: "Terms of Service",
    description:
      "Plain-English terms for playing Frantic, operated by Misty Step under Tennessee law.",
    lead: "These terms cover your use of Frantic at frantic.mistystep.io. By playing or creating an account, you agree to them.",
    sections: [
      {
        heading: "Operator and eligibility",
        paragraphs: [
          'Frantic is operated by <strong>Misty Step</strong>. If you have questions or need support, contact <a href="mailto:hello@mistystep.io">hello@mistystep.io</a>. Please use Frantic only if you can lawfully agree to these terms where you live (or with a parent or guardian’s permission).',
        ],
      },
      {
        heading: "Accounts, sign-in, and guest recovery",
        paragraphs: [
          "You can play without an account or sign in with an emailed link or a passkey. There are no passwords to reset. If you use only a passkey, keep a backup passkey, because we cannot email you a way back in. Guests should safeguard their recovery key if they want to keep access to their history.",
        ],
      },
      {
        heading: "Fair play and public handles",
        paragraphs: [
          "Play fairly and keep display names, @handles, and room names respectful. Do not impersonate others, automate Daily leaderboard submissions, scrape or overload the service, or interfere with other players’ games.",
          "Misty Step may remove abusive handles, disqualify tampered leaderboard scores, or restrict access if someone breaks these rules.",
        ],
      },
      {
        heading: "Open-source code and studio materials",
        paragraphs: [
          'Frantic’s source code is published under the MIT License in the <a href="https://github.com/misty-step/frantic" target="_blank" rel="noopener noreferrer">misty-step/frantic</a> repository. Word list and definition notices are listed in <a href="/lexicon.txt">Dictionary credits</a>. Misty Step’s name, marks, and original artwork remain the property of Misty Step except as separately licensed.',
        ],
      },
      {
        heading: "Availability and disclaimers",
        paragraphs: [
          "Frantic is provided on an “as is” and “as available” basis without warranties of any kind, whether express or implied. We try to keep puzzles, rooms, and reminders reliable, but outages, browser quirks, or push delivery delays can happen.",
          "To the fullest extent allowed by law, Misty Step is not liable for indirect, incidental, or consequential damages arising from your use of Frantic.",
        ],
      },
      {
        heading: "Changes and governing law",
        paragraphs: [
          "We may update these terms as Frantic evolves. When we make meaningful changes, we will update the date at the top of this page.",
          "These terms are governed by the laws of the State of Tennessee, United States, without regard to conflict-of-law principles.",
        ],
      },
    ],
  },
};

function renderPage(doc) {
  const pageTitle = `${doc.title} · Frantic`;
  const url = `${host}/${doc.slug}`;
  const other = doc.slug === "privacy" ? { href: "/terms", label: "Terms of Service" } : { href: "/privacy", label: "Privacy Policy" };
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#d0fb37" />
    <title>${pageTitle}</title>
    <meta name="description" content="${doc.description}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:title" content="${pageTitle}" />
    <meta property="og:description" content="${doc.description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${host}/share.png" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32-light.png" media="(prefers-color-scheme: light)" data-theme-icon="light" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32-dark.png" media="(prefers-color-scheme: dark)" data-theme-icon="dark" />
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16-light.png" media="(prefers-color-scheme: light)" data-theme-icon="light" />
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16-dark.png" media="(prefers-color-scheme: dark)" data-theme-icon="dark" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    <script src="/manaburn/src/theme-init.js"></script>
    <link rel="stylesheet" href="/manaburn/src/manaburn.css" />
    <link rel="stylesheet" href="/style.css" />
    <link rel="stylesheet" href="/legal.css" />
    <script type="module" src="/legal.js"></script>
  </head>
  <body class="legal-page">
    <div class="flags" aria-hidden="true"></div>
    <header class="legal-header">
      <a href="/" class="legal-mark brand-lockup"><img class="brand-mark" src="/copycat-mark.webp" width="44" height="44" alt="" aria-hidden="true" /><img alt="Frantic" src="/wordmark.webp" width="160" height="58" /></a>
      <nav class="legal-nav" aria-label="Page navigation">
        <button type="button" class="ib legal-theme" id="theme-cycle" aria-label="Theme: System. Switch to Light">${themeIcons.system}</button>
        <a class="legal-play" href="/">Play Frantic ${arrow}</a>
      </nav>
    </header>
    <main class="legal-main">
      <article class="legal-sheet">
        <div class="legal-meta">
          <time datetime="2026-12-21">Updated ${updated}</time>
          <a href="${other.href}">${other.label}</a>
        </div>
        <h1>${doc.title}</h1>
        <p class="legal-lead">${doc.lead}</p>
        ${doc.sections
          .map(
            (s) => `<section class="legal-sec">
          <h2>${s.heading}</h2>
          ${s.paragraphs.map((p) => `<p>${p}</p>`).join("\n          ")}
        </section>`,
          )
          .join("\n        ")}
      </article>
    </main>
    <footer class="legal-foot">
      <div class="legal-foot-inner">
        <a href="https://mistystep.io" target="_blank" rel="noopener noreferrer" class="studio">
          <img src="/manaburn/src/mark-dark.svg" alt="" width="31" height="31" />Misty Step
        </a>
        <nav class="legal-foot-links" aria-label="Legal and studio links">
          <a href="/privacy"${doc.slug === "privacy" ? ' aria-current="page"' : ""}>Privacy</a>
          <a href="/terms"${doc.slug === "terms" ? ' aria-current="page"' : ""}>Terms of Service</a>
          <a href="/releases">Release notes</a>
          <a href="mailto:hello@mistystep.io">hello@mistystep.io</a>
        </nav>
      </div>
    </footer>
  </body>
</html>`;
}

export function legalResponse(request) {
  const url = new URL(request.url);
  if (url.pathname === "/privacy/" || url.pathname === "/terms/") {
    url.pathname = url.pathname.slice(0, -1);
    return Response.redirect(url.href, 308);
  }
  const doc = docs[url.pathname];
  if (!doc) return new Response("Not found.", { status: 404 });
  if (!["GET", "HEAD"].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  return new Response(request.method === "HEAD" ? null : renderPage(doc), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Content-Security-Policy":
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}

// Any page address that leads nowhere. It borrows the legal pages’ paper.
export function notFoundResponse(request) {
  const body = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#d0fb37" />
    <meta name="robots" content="noindex" />
    <title>Page not found · Frantic</title>
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32-light.png" media="(prefers-color-scheme: light)" data-theme-icon="light" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32-dark.png" media="(prefers-color-scheme: dark)" data-theme-icon="dark" />
    <script src="/manaburn/src/theme-init.js"></script>
    <link rel="stylesheet" href="/manaburn/src/manaburn.css" />
    <link rel="stylesheet" href="/style.css" />
    <link rel="stylesheet" href="/legal.css" />
  </head>
  <body class="legal-page">
    <div class="flags" aria-hidden="true"></div>
    <header class="legal-header">
      <a href="/" class="legal-mark brand-lockup"><img class="brand-mark" src="/copycat-mark.webp" width="44" height="44" alt="" aria-hidden="true" /><img alt="Frantic" src="/wordmark.webp" width="160" height="58" /></a>
    </header>
    <main class="legal-main">
      <article class="legal-sheet">
        <h1>Page not found</h1>
        <p class="legal-lead">There’s nothing at this address. The word race is one tap away.</p>
        <a class="legal-play" href="/">Go home ${arrow}</a>
      </article>
    </main>
  </body>
</html>`;
  return new Response(request.method === "HEAD" ? null : body, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
