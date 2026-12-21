import { betterAuth } from "better-auth";
import { magicLink } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { sessionAge } from "./auth.js";

// A passkey alone can open an account. The user row exists only after the
// authenticator proves possession.
const fresh = "new:";

export function signInMail(env, to, link) {
  if (!env.EMAIL || !env.EMAIL_FROM) throw new Error("Email sign-in is not configured.");
  const safe = link.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const lead = "Open this link to sign in to Frantic. It works once, for the next ten minutes.";
  const ignore = "If you didn’t ask for this link, you can ignore this email.";
  return env.EMAIL.send({
    from: { email: env.EMAIL_FROM, name: "Frantic" },
    to,
    subject: "Your Frantic sign-in link",
    text: `${lead}\n\n${link}\n\n${ignore}`,
    html: `<p>${lead}</p><p><a href="${safe}">Sign in to Frantic</a></p><p>${ignore}</p>`,
  });
}

export function createAuth(env, origin) {
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: origin,
    basePath: "/api/auth",
    trustedOrigins: [origin],
    session: {
      expiresIn: sessionAge,
      updateAge: 86400,
      cookieCache: { enabled: true, maxAge: 300 },
    },
    rateLimit: { enabled: true, storage: "database" },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    telemetry: { enabled: false },
    plugins: [
      magicLink({
        expiresIn: 600,
        storeToken: "hashed",
        rateLimit: { window: 60, max: 3 },
        sendMagicLink: async ({ email, url }) => {
          await signInMail(env, email, url);
        },
      }),
      passkey({
        rpID: new URL(origin).hostname,
        rpName: "Frantic",
        origin,
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        registration: {
          requireSession: false,
          resolveUser: () => ({ id: fresh + crypto.randomUUID(), name: "Frantic" }),
          afterVerification: async ({ ctx, user }) => {
            if (!user.id.startsWith(fresh)) return;
            const made = await ctx.context.internalAdapter.createUser(
              { name: "", email: crypto.randomUUID() + "@passkey.invalid", emailVerified: false },
              { method: "passkey" },
            );
            return { userId: made.id };
          },
        },
      }),
    ],
  });
}
