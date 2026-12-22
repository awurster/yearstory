// Serves private letters at /newsletters/<key>/<version>/. The key in the address is the lock:
// every request, including photos and video, must carry it. Anything else gets the same "not found".
const ROOT = "/newsletters/";
const TYPES = { mp4: "video/mp4", webm: "video/webm", woff2: "font/woff2", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8" };
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "media-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function secured(headers) {
  const all = new Headers(headers);
  all.set("content-security-policy", POLICY);
  all.set("x-robots-tag", "noindex, nofollow, noarchive");
  all.set("referrer-policy", "no-referrer"); // the address holds the key, so never pass it to other sites
  all.set("x-content-type-options", "nosniff");
  return all;
}

const notFound = method => new Response(method === "HEAD" ? null : `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>This link doesn't work</title>
<style>:root{color-scheme:light dark}body{font:18px/1.5 Georgia,serif;max-width:24rem;margin:18vh auto;padding:0 1.25rem}h1{font-size:1.6rem}</style>
<main><h1>This link doesn't work</h1><p>It may be incomplete or out of date. Ask the person who sent it for the full link.</p></main></html>`,
{ status: 404, headers: secured({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }) });

// LETTERS maps a hash of each key to a letter's folder, so the keys themselves aren't stored here.
async function findLetter(env, key) {
  if (!/^[A-Za-z0-9]{32}$/.test(key)) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
  const letters = JSON.parse(env.LETTERS);
  return Object.hasOwn(letters, hash) ? letters[hash] : null;
}

async function answer(request, env) {
  const url = new URL(request.url), method = request.method;
  if (url.protocol === "http:") {
    url.protocol = "https:";
    return new Response(null, { status: 308, headers: secured({ location: url.href, "cache-control": "no-store" }) });
  }
  if ((method !== "GET" && method !== "HEAD") || !url.pathname.startsWith(ROOT)) return notFound(method);
  const [key, version, ...rest] = url.pathname.slice(ROOT.length).split("/");
  const letter = await findLetter(env, key);
  if (!letter || (version && !/^[a-z0-9][a-z0-9.-]*$/.test(version))) return notFound(method);
  if (!version || !rest.length) { // the site's own links need the last slash
    url.pathname = `${ROOT}${key}/${version || "live"}/`;
    return new Response(null, { status: 302, headers: secured({ location: url.pathname + url.search, "cache-control": "no-store" }) });
  }
  // Languages: /live/?lang=en shows en.html, and the page's own address leads back to the short one.
  const named = rest.length === 1 && /^(?:index|([a-z]{2}))\.html$/.exec(rest[0]);
  if (named) {
    if (named[1]) url.searchParams.set("lang", named[1]);
    return new Response(null, { status: 302, headers: secured({ location: `${ROOT}${key}/${version}/${url.search}`, "cache-control": "no-store" }) });
  }
  const lang = rest.length === 1 && rest[0] === "" && /^[a-z]{2}$/.test(url.searchParams.get("lang") || "") && url.searchParams.get("lang");
  const target = new URL(`/${letter}/${version}/${rest.join("/")}`, url.origin);
  if (target.pathname.endsWith("/")) target.pathname += "index.html";
  if (!target.pathname.startsWith(`/${letter}/${version}/`) || /%2f|%5c|%2e/i.test(target.pathname)) return notFound(method);

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") || "");
  const ask = new Headers();
  if (!range && request.headers.has("if-none-match")) ask.set("if-none-match", request.headers.get("if-none-match"));
  const load = to => env.ASSETS.fetch(new Request(to, { method: range ? "GET" : method, headers: ask }));
  let found = lang ? await load(new URL(`/${letter}/${version}/${lang}.html`, url.origin)) : null;
  if (!found || found.status === 404) found = await load(target); // no page in that language
  if (found.status !== 200 && found.status !== 304) return notFound(method);
  const headers = secured({ "cache-control": "private, no-cache", "accept-ranges": "bytes" });
  for (const name of ["content-type", "etag", "content-length"]) if (found.headers.has(name)) headers.set(name, found.headers.get(name));
  const type = TYPES[target.pathname.split(".").pop().toLowerCase()];
  if (type && found.status === 200) headers.set("content-type", type);
  if (!range || found.status !== 200) return new Response(found.body, { status: found.status, headers });

  // Safari only plays video when it can ask for part of a file, which static assets don't support.
  const bytes = await found.arrayBuffer(), size = bytes.byteLength;
  let start = Number(range[1]), end = range[2] === "" ? size - 1 : Math.min(Number(range[2]), size - 1);
  if (range[1] === "") { start = Math.max(0, size - Number(range[2])); end = size - 1; }
  if ((range[1] === "" && !Number(range[2])) || start >= size || start > end) {
    headers.delete("content-length");
    headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  headers.set("content-length", String(end - start + 1));
  return new Response(method === "HEAD" ? null : bytes.slice(start, end + 1), { status: 206, headers });
}

export default {
  async fetch(request, env) {
    try {
      return await answer(request, env);
    } catch {
      return notFound(request.method); // missing or broken settings must never open the door
    }
  },
};
