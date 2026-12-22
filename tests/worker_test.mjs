import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import worker from "../tools/cloudflare/worker.mjs";

const HOST = "https://example.com", KEY = "a".repeat(32), OTHER = "B".repeat(32);
const FILES = { "/one/live/index.html": "<h1>Private story</h1>", "/one/live/en.html": "In English", "/one/live/img/a.jpg": "photo", "/one/live/video/a.mp4": "0123456789", "/one/v2/index.html": "second", "/two/live/index.html": "Private other" };
const ASSETS = { async fetch(request) {
  const body = FILES[new URL(request.url).pathname];
  return body ? new Response(body, { headers: { etag: '"1"', "cache-control": "public, max-age=9" } }) : new Response("none", { status: 404 });
} };
const sha = key => createHash("sha256").update(key).digest("hex");
const env = { LETTERS: JSON.stringify({ [sha(KEY)]: "one", [sha(OTHER)]: "two" }), ASSETS };
const get = (path, headers = {}, method = "GET", e = env) => worker.fetch(new Request(HOST + path, { headers, method }), e);

async function missing(path, e = env) {
  for (const method of ["GET", "HEAD", "POST"]) {
    const reply = await get(path, {}, method, e);
    assert.equal(reply.status, 404, `${method} ${path}`);
    assert.equal(reply.headers.get("cache-control"), "no-store");
    assert.doesNotMatch(await reply.text(), /Private|photo|0123|second/);
  }
}

test("nothing opens without the exact key", async () => {
  for (const path of ["/", "/newsletters", "/newsletters/", "/newsletters/live/", "/newsletters/one/live/", "/one/live/index.html", `/newsletters/${"c".repeat(32)}/live/`,
    `/newsletters/${"c".repeat(32)}/live/img/a.jpg`, `/newsletters/${KEY.slice(1)}/live/`, `/newsletters/${KEY}a/live/`, `/newsletters/${KEY.toUpperCase()}/live/`, "/newsletters/constructor/live/", `/newsletters/${sha(KEY)}/live/`]) await missing(path);
  for (const broken of [{ ASSETS }, { LETTERS: "", ASSETS }, { LETTERS: "{}", ASSETS }]) await missing(`/newsletters/${KEY}/live/`, broken);
});

test("a key opens its own letter and versions only", async () => {
  const page = await get(`/newsletters/${KEY}/live/?photos=bw`);
  assert.equal(await page.text(), FILES["/one/live/index.html"]);
  assert.equal(page.headers.get("cache-control"), "private, no-cache");
  assert.equal(page.headers.get("referrer-policy"), "no-referrer");
  assert.match(page.headers.get("x-robots-tag"), /noindex/);
  assert.equal(page.headers.get("strict-transport-security"), null); // that is the domain owner's choice
  assert.equal(await (await get(`/newsletters/${KEY}/v2/`)).text(), "second");
  assert.equal(await (await get(`/newsletters/${KEY}/live/img/a.jpg`)).text(), "photo");
  for (const path of ["draft/", "live/nothing.html", "../two/live/", "live/../../two/live/index.html", "%2e%2e/two/live/", "live/..%2f..%2ftwo/live/index.html", "live/%5c..%5ctwo", "live//two/live/index.html"]) {
    const reply = await get(`/newsletters/${KEY}/${path}`);
    assert.equal(reply.status, 404, path);
  }
});

test("short and http addresses lead to the right place", async () => {
  for (const [path, to] of [[`/newsletters/${KEY}`, "live/"], [`/newsletters/${KEY}/`, "live/"], [`/newsletters/${KEY}/live?lang=uk`, "live/?lang=uk"], [`/newsletters/${KEY}/v2`, "v2/"]]) {
    const reply = await get(path);
    assert.deepEqual([reply.status, reply.headers.get("location")], [302, `/newsletters/${KEY}/${to}`]);
  }
  const plain = await worker.fetch(new Request(`http://example.com/newsletters/${KEY}/live`), env);
  assert.deepEqual([plain.status, plain.headers.get("location")], [308, `${HOST}/newsletters/${KEY}/live`]);
});

test("one short address per language", async () => {
  const live = `/newsletters/${KEY}/live/`;
  for (const [path, body] of [["", FILES["/one/live/index.html"]], ["?lang=en", "In English"], ["?photos=bw&lang=en", "In English"], ["?lang=uk", FILES["/one/live/index.html"]], ["?lang=../../two/live/index", FILES["/one/live/index.html"]]]) {
    const reply = await get(live + path);
    assert.deepEqual([reply.status, await reply.text()], [200, body], path);
  }
  for (const [path, to] of [["en.html", "?lang=en"], ["en.html?lang=en", "?lang=en"], ["en.html?photos=bw", "?photos=bw&lang=en"], ["index.html", ""], ["index.html?lang=uk", "?lang=uk"]]) {
    const reply = await get(live + path);
    assert.deepEqual([reply.status, reply.headers.get("location")], [302, live + to], path);
  }
  await missing(`/newsletters/${"c".repeat(32)}/live/en.html`);
  await missing(`/newsletters/${"c".repeat(32)}/live/?lang=en`);
});

test("video can be fetched in parts, as Safari needs", async () => {
  const video = `/newsletters/${KEY}/live/video/a.mp4`;
  for (const [range, status, body, header] of [["bytes=0-1", 206, "01", "bytes 0-1/10"], ["bytes=4-", 206, "456789", "bytes 4-9/10"], ["bytes=-3", 206, "789", "bytes 7-9/10"], ["bytes=8-99", 206, "89", "bytes 8-9/10"], ["bytes=10-", 416, "", "bytes */10"], ["bytes=-0", 416, "", "bytes */10"]]) {
    const reply = await get(video, { range });
    assert.deepEqual([reply.status, await reply.text(), reply.headers.get("content-range")], [status, body, header], range);
  }
  assert.equal((await get(video)).headers.get("content-type"), "video/mp4");
});
