import assert from "node:assert/strict";
import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import worker from "../tools/cloudflare/worker.mjs";

const SITE = "https://letter.example.com";
const FILES = { "/index.html": "<h1>Private story</h1>", "/img/a.jpg": "photo", "/video/a.mp4": "0123456789" };
const ASSETS = { async fetch(request) {
  assert.equal(request.headers.get("cookie"), null);
  const body = FILES[new URL(request.url).pathname];
  return body ? new Response(body, { headers: { etag: '"1"', "cache-control": "public, max-age=9" } }) : new Response("none", { status: 404 });
} };
const hash = (mode, value) => createHmac("sha256", "key").update(`${mode}:${value}`).digest("base64url");
const make = (mode, value) => ({ MODE: mode, GATE_KEY: "key", GATE_HASH: hash(mode, value), ASSETS });
const get = (env, path, headers = {}, more = {}) => worker.fetch(new Request(SITE + path, { headers, ...more }), env);
const unlock = (env, password, headers = {}) => get(env, "/unlock", headers, { method: "POST", body: new URLSearchParams({ password }) });
const cookie = reply => reply.headers.get("set-cookie").split(";")[0];

async function locked(env, headers = {}) {
  for (const path of ["/", "/index.html", "/img/a.jpg", "/video/a.mp4", "/nothing", "/open/", "/open/wrong", "//index.html", "/%2e%2e/index.html"]) {
    for (const method of ["GET", "HEAD", "POST"]) {
      const reply = await get(env, path, headers, { method });
      assert.ok(reply.status >= 400, `${method} ${path} was ${reply.status}`);
      assert.equal(reply.headers.get("set-cookie"), null);
      assert.equal(reply.headers.get("cache-control"), "no-store");
      assert.doesNotMatch(await reply.text(), /Private story|photo|0123/);
    }
  }
}

test("everything is locked without a key, or when set up wrongly", async () => {
  for (const env of [make("link", "k"), make("password", "abcd"), { MODE: "access", ASSETS }, { MODE: "link", ASSETS }, { MODE: "password", GATE_KEY: "key", ASSETS }, { ASSETS }, { MODE: "typo", ASSETS }]) await locked(env);
  for (const bad of ["__Host-letter=9999999999.x", "__Host-letter=.", "__Host-letter=9999999999", "x"]) await locked(make("link", "k"), { cookie: bad });
});

test("the full link opens the site, and a new link signs everyone out", async () => {
  const env = make("link", "right-key");
  const reply = await get(env, "/open/right-key");
  assert.equal(reply.status, 303);
  assert.equal(reply.headers.get("location"), "/");
  for (const part of ["Secure", "HttpOnly", "SameSite=Lax", "Path=/"]) assert.ok(reply.headers.get("set-cookie").includes(part));
  const page = await get(env, "/", { cookie: cookie(reply) });
  assert.equal(await page.text(), FILES["/index.html"]);
  assert.equal(page.headers.get("cache-control"), "private, no-cache");
  assert.match(page.headers.get("x-robots-tag"), /noindex/);
  await locked(make("link", "new-key"), { cookie: cookie(reply) });
  await locked(make("password", "right-key"), { cookie: cookie(reply) });
  const [expires, signed] = cookie(reply).split("=")[1].split(".");
  await locked(env, { cookie: `__Host-letter=${Number(expires) + 1}.${signed}` });
  const past = 1000;
  const old = createHmac("sha256", "key").update(`session:link:${env.GATE_HASH}:${past}`).digest("base64url");
  await locked(env, { cookie: `__Host-letter=${past}.${old}` });
});

test("the password opens the site however it is typed", async () => {
  const env = make("password", "abcdefgh2345");
  for (const typed of ["abcd-efgh-2345", " ABCD efgh2345 "]) {
    const reply = await unlock(env, typed);
    assert.equal(reply.status, 303);
    assert.equal((await get(env, "/img/a.jpg", { cookie: cookie(reply) })).status, 200);
  }
  for (const typed of ["", "wrong", "abcdefgh234"]) assert.equal((await unlock(env, typed)).status, 401);
  assert.equal((await unlock(env, "abcdefgh2345", { origin: "https://other.example" })).status, 403);
  assert.equal((await unlock({ ...env, TRIES: { limit: async () => ({ success: false }) } }, "abcdefgh2345")).status, 429);
});

test("video can be fetched in parts, as Safari needs", async () => {
  const env = { MODE: "public", ASSETS };
  for (const [range, status, body, header] of [["bytes=0-1", 206, "01", "bytes 0-1/10"], ["bytes=4-", 206, "456789", "bytes 4-9/10"], ["bytes=-3", 206, "789", "bytes 7-9/10"], ["bytes=8-99", 206, "89", "bytes 8-9/10"], ["bytes=10-", 416, "", "bytes */10"], ["bytes=-0", 416, "", "bytes */10"]]) {
    const reply = await get(env, "/video/a.mp4", { range });
    assert.deepEqual([reply.status, await reply.text(), reply.headers.get("content-range")], [status, body, header], range);
  }
  assert.equal((await get(env, "/video/a.mp4")).headers.get("content-type"), "video/mp4");
});

test("sign-in accepts only Cloudflare's signature for this site", async t => {
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 }), other = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const team = "example.cloudflareaccess.com", now = Math.floor(Date.now() / 1000);
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async url => { assert.equal(String(url), `https://${team}/cdn-cgi/access/certs`); return Response.json({ keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid: "one" }] }); };
  const token = (claims = {}, key = pair.privateKey, header = {}) => {
    const body = [{ alg: "RS256", kid: "one", ...header }, { iss: `https://${team}`, aud: ["site"], exp: now + 60, ...claims }].map(x => Buffer.from(JSON.stringify(x)).toString("base64url")).join(".");
    return `${body}.${sign("sha256", Buffer.from(body), key).toString("base64url")}`;
  };
  const env = { MODE: "access", ACCESS_TEAM: team, ACCESS_AUD: "site", ASSETS };
  const header = value => ({ "cf-access-jwt-assertion": value });
  assert.equal((await get(env, "/", header(token()))).status, 200);
  for (const bad of [token({ exp: now - 1 }), token({ exp: undefined }), token({ aud: ["other"] }), token({ iss: "https://evil.example" }), token({}, other.privateKey), token({}, pair.privateKey, { alg: "none" }), token({}, pair.privateKey, { kid: "two" }), token() + ".x", "junk"]) await locked(env, header(bad));
  await locked({ ...env, ACCESS_AUD: "" }, header(token({ aud: [""] })));
});
