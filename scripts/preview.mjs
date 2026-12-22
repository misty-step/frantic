// Local or shared preview of accounts. Runs the real Worker with Wrangler's
// simulated Email binding and serves what it "sent" at /__mail. Development
// only: nothing here ships with the Worker.
//   node scripts/preview.mjs [public-origin] [port]
import { spawn, execFileSync } from "node:child_process";
import { createServer, request } from "node:http";
import { readFileSync } from "node:fs";

const port = Number(process.argv[3] || 8787);
const origin = process.argv[2] || "http://localhost:" + port;
const worker = port + 3;
const inbox = [];
execFileSync("npx", ["wrangler", "d1", "migrations", "apply", "DB", "--local"], {
  stdio: "ignore",
});
const child = spawn(
  "npx",
  [
    "wrangler",
    "dev",
    "--port",
    String(worker),
    "--infer-origin-from-routes=false",
    "--var",
    "ORIGIN:" + origin,
  ],
  { env: { ...process.env, NO_COLOR: "1" } },
);
let log = "";
for (const stream of [child.stdout, child.stderr])
  stream.on("data", (chunk) => {
    process.stdout.write(chunk);
    log += chunk;
    log = log.replace(/To: (\S+)[\s\S]*?Text: (\S+\.txt)\n/g, (_, to, path) => {
      inbox.unshift({ to, path, at: new Date() });
      return "";
    });
    log = log.slice(-4000);
  });
child.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill());

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
function mailPage() {
  const items = inbox.slice(0, 20).map(({ to, path, at }) => {
    const link = readFileSync(path, "utf8").match(/https?:\/\/\S+/)?.[0] ?? "";
    return `<li><b>${escape(to)}</b> · ${at.toISOString().slice(11, 19)} UTC<br><a href="${escape(link)}">Open sign-in link</a></li>`;
  });
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>Test inbox</title><body style="font:16px/1.6 system-ui;max-width:36rem;margin:auto;padding:1rem"><h1>Test inbox</h1><p>This preview does not send real email. Messages appear here instead.</p><ul>${items.join("") || "<li>No messages yet. Reload after asking for a link.</li>"}</ul>`;
}
// Shows a pointer to the inbox only once an email has been asked for.
const pointer = `new MutationObserver(()=>{const s=document.querySelector(".email-signin .sent");if(s&&!s.parentNode.querySelector(".test-inbox")){const a=document.createElement("a");a.className="test-inbox";a.href="/__mail";a.target="_blank";a.textContent="Preview only: open the test inbox";a.style.cssText="display:block;text-align:center;margin:8px 0;color:inherit";s.after(a)}}).observe(document.body,{childList:true,subtree:true})`;

createServer((req, res) => {
  if (req.url === "/__mail") {
    res.writeHead(200, { "content-type": "text/html", "cache-control": "no-store" });
    return res.end(mailPage());
  }
  if (req.url === "/__mail.js") {
    res.writeHead(200, { "content-type": "text/javascript" });
    return res.end(pointer);
  }
  // Address the local Worker by its own name, or Wrangler rewrites Origin.
  const headers = { ...req.headers, host: "localhost:" + worker, "accept-encoding": "identity" };
  const upstream = request(
    { host: "127.0.0.1", port: worker, path: req.url, method: req.method, headers },
    (answer) => {
      const html = (answer.headers["content-type"] || "").startsWith("text/html");
      if (!html) {
        res.writeHead(answer.statusCode, answer.headers);
        return answer.pipe(res);
      }
      const chunks = [];
      answer.on("data", (c) => chunks.push(c));
      answer.on("end", () => {
        const body = Buffer.concat(chunks)
          .toString()
          .replace("</body>", '<script src="/__mail.js" defer></script></body>');
        const out = { ...answer.headers, "content-length": Buffer.byteLength(body) };
        delete out["transfer-encoding"];
        res.writeHead(answer.statusCode, out);
        res.end(body);
      });
    },
  );
  upstream.on("error", () => {
    res.writeHead(502);
    res.end("Preview is starting. Reload shortly.");
  });
  req.pipe(upstream);
}).listen(port, "0.0.0.0", () => console.log("Preview on " + origin));
