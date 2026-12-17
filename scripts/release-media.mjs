// Stage only named assets. A manifest is written last, after every byte is verified.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const [slug, folder, mode] = process.argv.slice(2);
if (
  !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug || "") ||
  !folder ||
  !["--plan", "--local", "--remote"].includes(mode)
) {
  throw new Error(
    "Usage: node scripts/release-media.mjs <slug> <directory> --plan|--local|--remote",
  );
}
const types = {
  mp4: "video/mp4",
  jpg: "image/jpeg",
  vtt: "text/vtt",
  md: "text/markdown",
  zip: "application/zip",
  json: "application/json",
};
const files = [
  "wide.mp4",
  "vertical.mp4",
  "master-wide.mp4",
  "master-vertical.mp4",
  "source.zip",
  "poster.jpg",
  "captions.vtt",
  "notes.md",
  "cover-wide.jpg",
  "cover-vertical.jpg",
];
const archive = "frantic-release-archive",
  playback = "frantic-release-media";
async function digest(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
async function describe(file, name, bucket) {
  const sha256 = await digest(file);
  const bytes = (await stat(file)).size;
  if (!bytes) throw new Error("Empty file: " + name);
  const [stem, ext] = name.split(".");
  return {
    name,
    bucket,
    key: slug + "/" + stem + "-" + sha256.slice(0, 16) + "." + ext,
    bytes,
    sha256,
  };
}
const tmp = await mkdtemp(join(tmpdir(), "frantic-stage-"));
function object(...args) {
  execFileSync(
    process.env.WRANGLER || "node_modules/.bin/wrangler",
    ["r2", "object", ...args, mode],
    { stdio: ["ignore", "ignore", "inherit"], timeout: 240000 },
  );
}
async function transfer(file, item) {
  if (mode === "--plan") return;
  const key = item.bucket + "/" + item.key;
  const output = join(tmp, "verify-" + item.name);
  const cache =
    item.bucket === playback ? "public, max-age=31536000, immutable" : "private, no-store";
  object(
    "put",
    key,
    "--file",
    file,
    "--content-type",
    types[item.name.split(".").at(-1)],
    "--cache-control",
    cache,
  );
  object("get", key, "--file", output);
  if ((await digest(output)) !== item.sha256) throw new Error("Read-back mismatch for " + key);
  console.error("Verified", key, item.bytes);
}
try {
  const items = [];
  for (const name of files) {
    const bucket = ["wide.mp4", "vertical.mp4"].includes(name) ? playback : archive;
    if (mode === "--local" && bucket === archive) continue;
    items.push(await describe(join(folder, name), name, bucket));
  }
  for (const item of items) await transfer(join(folder, item.name), item);
  let index;
  if (mode !== "--local") {
    const file = join(tmp, "manifest.json");
    await writeFile(file, JSON.stringify({ slug, items }, null, 2) + "\n");
    index = await describe(file, "manifest.json", archive);
    await transfer(file, index);
  }
  console.log(JSON.stringify({ slug, index, items }, null, 2));
} finally {
  await rm(tmp, { recursive: true, force: true });
}
