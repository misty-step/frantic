import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filmResponse, releaseResponse, releases } from "../releases.js";

const request = (path, init) => new Request("https://frantic.mistystep.io" + path, init);
test("published releases are unique, ordered and link to real assets", async () => {
  const index = await releaseResponse(request("/releases")).text();
  const rss = await releaseResponse(request("/releases.xml")).text();
  let previous = "9999-12-31";
  const ids = new Set();
  for (const item of releases) {
    const { slug, date, film } = item;
    assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert(!ids.has(slug));
    ids.add(slug);
    assert.equal(new Date(date).toISOString().slice(0, 10), date);
    assert(date <= previous);
    previous = date;
    assert.match(item.source, /^[a-f0-9]{40}$/);
    assert(item.notes.length > 0);
    assert(index.includes('href="/releases/' + slug + '"'));
    assert(rss.includes("<guid>https://frantic.mistystep.io/releases/" + slug + "</guid>"));
    const html = await releaseResponse(request("/releases/" + slug)).text();
    assert(html.includes("https://github.com/misty-step/frantic/"));
    if (!film) {
      assert(!html.includes('class="screen"'));
      continue;
    }
    for (const cut of ["wide", "vertical"]) {
      assert(film[cut].match(new RegExp("^" + cut + "-[0-9a-f]{16}\\.mp4$")));
      assert(html.includes("/media/" + slug + "/" + film[cut]));
    }
    assert(readFileSync("public/films/" + slug + ".jpg").length > 0);
    assert.match(readFileSync("public/films/" + slug + ".en.vtt", "utf8"), /^WEBVTT\s+00:00:00/);
  }
  assert.equal(releaseResponse(request("/releases/missing")).status, 404);
  assert.equal(releaseResponse(request("/releases/")).status, 308);
  assert.equal(releaseResponse(request("/releases", { method: "POST" })).status, 405);
});

test("the Tour film opens its playable board and keeps subsecond timing out of the label", async () => {
  const html = await releaseResponse(request("/releases/tour")).text();
  assert(html.includes('href="/?tour=FRANTC">Play Tour'));
  assert(html.includes("Watch <b>0:38</b>"));
  assert(html.includes('data-track="/films/tour.en.vtt"'));
  const friends = await releaseResponse(request("/releases/friends")).text();
  assert(friends.includes('href="/?daily=1">Play Daily'));
});

test("public SKILL.md and Simulacra balance proof stay in exact parity with repo docs and link from releases", async () => {
  assert.equal(readFileSync("public/SKILL.md", "utf8"), readFileSync("SKILL.md", "utf8"));
  assert.equal(
    readFileSync("public/docs/simulacra-balance-proof.md", "utf8"),
    readFileSync("docs/simulacra-balance-proof.md", "utf8"),
  );
  assert.equal(
    readFileSync("public/docs/balance-report.md", "utf8"),
    readFileSync("docs/balance-report.md", "utf8"),
  );
  const index = await releaseResponse(request("/releases")).text();
  assert(index.includes('href="/SKILL.md"'));
  assert(index.includes('href="/docs/simulacra-balance-proof.md"'));
  assert(index.includes('href="/docs/balance-report.md"'));
  const detail = await releaseResponse(request("/releases/balatro-polish-and-balance")).text();
  assert(detail.includes('href="/SKILL.md"'));
  assert(detail.includes('href="/docs/simulacra-balance-proof.md"'));
  assert(detail.includes('href="/docs/balance-report.md"'));
  assert(detail.includes("0.0%"));
  assert(detail.includes("0/420 softlocks"));
});

test("no public route can look up a private or unpublished object", async () => {
  for (const file of [
    "friends/source.zip",
    "launch/master-wide.mp4",
    "friends/wide-eeeeeeeeeeeeeeee.mp4",
    "../archive/notes.md",
    "friends/manifest.json",
  ]) {
    const response = await filmResponse(request("/media/" + file), null);
    assert.equal(response.status, 404);
  }
});

test("seeking reads only the requested interval and rejects unsatisfiable ranges", async () => {
  const blob = new Blob(["0123456789"]);
  let reads = 0;
  const file = { httpEtag: '"test"', size: blob.size };
  const bucket = {
    head: async () => file,
    get: async (key, options) => {
      reads++;
      const range = options?.range;
      return {
        body: (range ? blob.slice(range.offset, range.offset + range.length) : blob).stream(),
      };
    },
  };
  const entry = releases.find((r) => r.film);
  const url = "/media/" + entry.slug + "/" + entry.film.wide;
  const fetchMovie = (init) => filmResponse(request(url, init), bucket);
  assert.equal((await fetchMovie({ method: "HEAD" })).body, null);
  assert.equal((await fetchMovie({ headers: { "If-None-Match": file.httpEtag } })).status, 304);
  assert.equal((await filmResponse(request(url), { head: async () => null })).status, 404);
  for (const range of ["10-", "9-3", "-0"]) {
    const resp = await fetchMovie({ headers: { Range: "bytes=" + range } });
    assert.equal(resp.status, 416);
    assert.equal(resp.headers.get("Content-Range"), "bytes */10");
  }
  assert.equal(reads, 0);
  for (const [input, start, end] of [
    ["0-1", 0, 1],
    ["-3", 7, 9],
    ["2-", 2, 9],
    ["8-77", 8, 9],
    ["-22", 0, 9],
  ]) {
    const resp = await fetchMovie({ headers: { Range: "bytes=" + input } });
    assert.equal(resp.status, 206);
    assert.equal(resp.headers.get("Content-Range"), "bytes " + start + "-" + end + "/10");
    assert.equal(await resp.text(), "0123456789".slice(start, end + 1));
  }
  assert.equal(
    (await fetchMovie({ headers: { Range: "bytes=8-", "If-Range": '"old"' } })).status,
    200,
  );
});
