// Optional player accounts: Better Auth over D1, with emailed sign-in links and
// passkeys. Game records stay in the Ledger; a Better Auth user ID selects them.
// The library loads on first use so guest play never pays for it.

export const sessionAge = 90 * 86400;
const freshFor = 86400000;
const sessionCookie = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/;
const routes = new Set([
  "sign-in/magic-link",
  "magic-link/verify",
  "passkey/generate-register-options",
  "passkey/generate-authenticate-options",
  "passkey/verify-registration",
  "passkey/verify-authentication",
  "get-session",
  "sign-out",
]);

export const accountsReady = (env) => !!env.DB && (env.BETTER_AUTH_SECRET?.length ?? 0) >= 32;

/** The unsigned session token, enough to name the reminders a browser created. */
export function sessionToken(request) {
  const value = sessionCookie.exec(request.headers.get("cookie") || "")?.[1];
  try {
    return value ? decodeURIComponent(value).split(".")[0] : "";
  } catch {
    return "";
  }
}

const instances = new WeakMap();
export async function authFor(env, origin) {
  let byOrigin = instances.get(env);
  if (!byOrigin) instances.set(env, (byOrigin = new Map()));
  let auth = byOrigin.get(origin);
  if (!auth) {
    const { createAuth } = await import("./better-auth.js");
    byOrigin.set(origin, (auth = createAuth(env, origin)));
  }
  return auth;
}

/** Signed-in user and Set-Cookie headers, or null. Guests never touch D1. */
export async function readSession(request, env) {
  if (!accountsReady(env) || !sessionToken(request)) return null;
  const auth = await authFor(env, new URL(request.url).origin);
  const { response, headers } = await auth.api.getSession({
    headers: request.headers,
    returnHeaders: true,
  });
  if (!response?.user) return null;
  const { email } = response.user;
  return {
    userId: response.user.id,
    email: email.endsWith("@passkey.invalid") ? null : email,
    cookies: headers.getSetCookie(),
  };
}

/** Revoke the active Better Auth session and return Set-Cookie clearing headers. */
export async function signOutSession(request, env) {
  if (!accountsReady(env) || !sessionToken(request)) return [];
  const auth = await authFor(env, new URL(request.url).origin);
  const { headers } = await auth.api.signOut({
    headers: request.headers,
    returnHeaders: true,
  });
  return headers.getSetCookie();
}

const base64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

// Passkeys saved before Better Auth live in the Ledger. Copy one into D1 the
// first time it signs in. The user keeps the old handle as its ID, so their
// games, friends and reminders need no rewrite.
export async function importPasskey(db, ledger, id) {
  if (typeof id !== "string" || !id || id.length > 1400) return;
  if (await db.prepare('SELECT 1 FROM "passkey" WHERE "credentialID"=?').bind(id).first()) return;
  const key = await ledger.legacyPasskey(id);
  if (!key) return;
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO "user"("id","name","email","emailVerified","createdAt","updatedAt")
         VALUES(?,'',?,0,?,?)`,
      )
      .bind(key.handle, key.handle.toLowerCase() + "@passkey.invalid", now, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO "passkey"("id","publicKey","userId","credentialID","counter","deviceType","backedUp","createdAt")
         VALUES(?,?,?,?,?,'multiDevice',0,?)`,
      )
      .bind("legacy:" + id, base64(key.publicKey), key.handle, id, key.counter, now),
  ]);
}

export async function authResponse(request, env) {
  const url = new URL(request.url);
  const route = url.pathname.slice("/api/auth/".length);
  if (!routes.has(route)) return Response.json({ message: "Not found." }, { status: 404 });
  if (!accountsReady(env))
    return Response.json({ message: "Accounts aren’t available right now." }, { status: 503 });
  if (route === "passkey/verify-authentication") {
    const body = await request
      .clone()
      .json()
      .catch(() => null);
    await importPasskey(env.DB, env.LEDGER.getByName("frantic"), body?.response?.id);
  }
  const auth = await authFor(env, url.origin);
  // Adding a passkey to an existing account needs a recent sign-in, so a
  // borrowed browser can't quietly plant a lasting way in.
  if (route.startsWith("passkey/") && route.includes("regist")) {
    const current = await auth.api.getSession({ headers: request.headers });
    if (current && Date.now() - new Date(current.session.createdAt) > freshFor)
      return Response.json(
        { message: "For your protection, sign out and sign in again before adding a passkey." },
        { status: 403 },
      );
  }
  const response = await auth.handler(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(response.body, { status: response.status, headers });
}
