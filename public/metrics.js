// The browser never sees a project key. One random visit, unrelated to a player,
// room, account or recovery key. No permanent analytics storage.
const config = fetch("/api/telemetry", { credentials: "omit" })
  .then((r) => (r.ok ? r.json() : null))
  .catch(() => null);
const visit = crypto.randomUUID?.().replaceAll("-", "");
let errors = 0;

export async function track(event, fields = {}) {
  const enabled = await config;
  const error = event === "error" || event === "unhandledrejection";
  if (!visit || !(error ? enabled?.errors : enabled?.metrics)) return;
  if (error && ++errors > 5) return;
  try {
    await fetch("/api/telemetry", {
      method: "POST",
      credentials: "omit",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, visit, ...fields }),
    });
  } catch {
    // Offline practice and gameplay never depend on diagnostics.
  }
}

function report(e) {
  try {
    const error = e.error ?? e.reason;
    // Keep only an app filename and position, not messages, URLs or stack text.
    const frame = /\/([a-z-]+\.js):(\d+):(\d+)/.exec(error?.stack);
    const file = e.filename ? new URL(e.filename).pathname.slice(1) : frame?.[1];
    track(e.type, {
      type: error?.name,
      file,
      line: e.lineno || Number(frame?.[2]),
      column: e.colno || Number(frame?.[3]),
    });
  } catch {
    track(e.type);
  }
}
window.addEventListener("error", report);
window.addEventListener("unhandledrejection", report);
// Only the page kind is kept; the Worker drops codes, invites and score ids.
track("game_opened", { path: location.pathname });
