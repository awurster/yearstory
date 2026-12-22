// The door in front of a private static site. Every request, including photos and video,
// comes through here first. If anything is missing or unclear, the answer is "locked".
const COOKIE = "__Host-letter";
const DAYS = 90;
const TYPES = { mp4: "video/mp4", webm: "video/webm", woff2: "font/woff2", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8" };
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "media-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const text = new TextEncoder();

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

async function mac(key, message) {
  const k = await crypto.subtle.importKey("raw", text.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, text.encode(message)));
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// The tool that makes the password or link key stores only this keyed hash of it.
const matches = async (env, value) => same(text.encode(b64url(await mac(env.GATE_KEY, `${env.MODE}:${value}`))), text.encode(env.GATE_HASH));

// Signing with the hash as well means a new password or link signs everyone out.
const signature = async (env, expires) => b64url(await mac(env.GATE_KEY, `session:${env.MODE}:${env.GATE_HASH}:${expires}`));

async function hasSession(request, env) {
  const found = (request.headers.get("cookie") || "").split(/;\s*/).find(part => part.startsWith(COOKIE + "="));
  const [expires, signed] = (found ? found.slice(COOKIE.length + 1) : "").split(".");
  if (!/^\d{1,12}$/.test(expires || "") || !signed || Number(expires) * 1000 < Date.now()) return false;
  return same(text.encode(signed), text.encode(await signature(env, expires)));
}

async function letIn(env) {
  const expires = Math.floor(Date.now() / 1000) + DAYS * 86400;
  return new Response(null, { status: 303, headers: secured({
    location: "/", "cache-control": "no-store",
    "set-cookie": `${COOKIE}=${expires}.${await signature(env, expires)}; Path=/; Max-Age=${DAYS * 86400}; Secure; HttpOnly; SameSite=Lax`,
  }) });
}

function secured(headers) {
  const all = new Headers(headers);
  all.set("content-security-policy", POLICY);
  all.set("x-robots-tag", "noindex, nofollow, noarchive");
  all.set("referrer-policy", "no-referrer");
  all.set("x-content-type-options", "nosniff");
  all.set("strict-transport-security", "max-age=31536000");
  return all;
}

function page(status, title, body) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>:root{color-scheme:light dark}body{font:18px/1.5 Georgia,serif;max-width:24rem;margin:18vh auto;padding:0 1.25rem}h1{font-size:1.6rem}label{display:block}input,button{font:inherit;box-sizing:border-box;width:100%;min-height:48px;padding:.5rem .75rem;margin-top:.5rem}</style>
<main><h1>${title}</h1>${body}</main></html>`, { status, headers: secured({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }) });
}

const passwordPage = (status, note = "") => page(status, "This page is private",
  `${note && `<p role="alert">${note}</p>`}<form method="post" action="/unlock"><label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="100" required autofocus><button>Open</button></form>`);

let keys = { team: "", until: 0, list: [] };
async function accessAllows(request, env) {
  // Cloudflare Access checks who the visitor is. This confirms that it really did, for this site.
  try {
    if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM || "") || !env.ACCESS_AUD) return false;
    const [head, body, sig, extra] = (request.headers.get("cf-access-jwt-assertion") || "").split(".");
    if (!sig || extra !== undefined) return false;
    const header = JSON.parse(new TextDecoder().decode(unb64url(head)));
    const claims = JSON.parse(new TextDecoder().decode(unb64url(body)));
    if (header.alg !== "RS256" || claims.iss !== `https://${env.ACCESS_TEAM}` || ![].concat(claims.aud).includes(env.ACCESS_AUD)) return false;
    const now = Date.now() / 1000;
    if (!(claims.exp > now) || (claims.nbf && claims.nbf > now + 60)) return false;
    let key = keys.team === env.ACCESS_TEAM && keys.until > now && keys.list.find(k => k.kid === header.kid);
    if (!key) {
      const reply = await fetch(`https://${env.ACCESS_TEAM}/cdn-cgi/access/certs`);
      if (!reply.ok) return false;
      keys = { team: env.ACCESS_TEAM, until: now + 3600, list: (await reply.json()).keys || [] };
      key = keys.list.find(k => k.kid === header.kid);
    }
    if (!key) return false;
    const rsa = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const publicKey = await crypto.subtle.importKey("jwk", { kty: key.kty, n: key.n, e: key.e }, rsa, false, ["verify"]);
    return await crypto.subtle.verify(rsa, publicKey, unb64url(sig), text.encode(`${head}.${body}`));
  } catch {
    return false;
  }
}

async function serve(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") return page(405, "Not available", "<p>This page can only be read.</p>");
  const target = new URL(url);
  if (target.pathname.endsWith("/")) target.pathname += "index.html";
  target.search = "";
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") || "");
  const ask = new Headers();
  if (!range && request.headers.has("if-none-match")) ask.set("if-none-match", request.headers.get("if-none-match"));
  const found = await env.ASSETS.fetch(new Request(target, { method: range ? "GET" : request.method, headers: ask }));
  if (found.status !== 200 && found.status !== 304) return page(404, "Page not found", '<p><a href="/">Go to the first page</a></p>');
  const headers = secured({ "cache-control": env.MODE === "public" ? "public, no-cache" : "private, no-cache" });
  for (const name of ["content-type", "etag", "content-length"]) if (found.headers.has(name)) headers.set(name, found.headers.get(name));
  const type = TYPES[target.pathname.split(".").pop().toLowerCase()];
  if (type && found.status === 200) headers.set("content-type", type);
  headers.set("accept-ranges", "bytes");
  if (!range || found.status !== 200) return new Response(found.body, { status: found.status, headers });
  // Safari only plays video when it can ask for part of a file, which static assets don't support.
  const bytes = await found.arrayBuffer(), size = bytes.byteLength;
  let start = Number(range[1]), end = range[2] === "" ? size - 1 : Math.min(Number(range[2]), size - 1);
  if (range[1] === "") { start = Math.max(0, size - Number(range[2])); end = size - 1; }
  if ((range[1] === "" && !Number(range[2])) || start >= size || start > end) {
    headers.delete("content-length"); headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  headers.set("content-length", String(end - start + 1));
  return new Response(request.method === "HEAD" ? null : bytes.slice(start, end + 1), { status: 206, headers });
}

async function tooMany(request, env) {
  if (!env.TRIES) return false; // Keys are random and long, so this is an extra, not the lock itself.
  const { success } = await env.TRIES.limit({ key: request.headers.get("cf-connecting-ip") || "unknown" });
  return !success;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (env.MODE === "public") return serve(request, env, url);
    if (env.MODE === "access") {
      return await accessAllows(request, env) ? serve(request, env, url) : page(403, "This page is private", "<p>Ask the person who sent it to add your email address.</p>");
    }
    if ((env.MODE !== "link" && env.MODE !== "password") || !env.GATE_KEY || !env.GATE_HASH) return page(503, "Not ready yet", "<p>This page isn't open yet.</p>");

    if (env.MODE === "link" && url.pathname.startsWith("/open/") && (request.method === "GET" || request.method === "HEAD")) {
      if (await tooMany(request, env)) return page(429, "Too many tries", "<p>Wait a minute, then open the link again.</p>");
      if (await matches(env, url.pathname.slice(6).replace(/\/$/, ""))) return letIn(env);
      return page(403, "This link doesn't work", "<p>It may be incomplete or out of date. Ask the person who sent it for a new one.</p>");
    }
    if (env.MODE === "password" && url.pathname === "/unlock" && request.method === "POST") {
      const origin = request.headers.get("origin");
      if (origin && origin !== "null" && origin !== url.origin) return passwordPage(403, "Try again from this page.");
      if (await tooMany(request, env)) return passwordPage(429, "Too many tries. Wait a minute, then try again.");
      if (Number(request.headers.get("content-length") || 0) > 2000) return passwordPage(413, "That password is too long.");
      let typed = "";
      try { typed = String((await request.formData()).get("password") || ""); } catch { /* counts as wrong */ }
      if (await matches(env, typed.toLowerCase().replace(/[^a-z0-9]/g, ""))) return letIn(env);
      return passwordPage(401, "That password isn't right. Check it and try again.");
    }
    if (await hasSession(request, env)) return serve(request, env, url);
    if (env.MODE === "password") return passwordPage(401);
    return page(401, "This page is private", "<p>Open it with the full link you were sent. If you don't have it, ask the person who told you about this page.</p>");
  },
};
