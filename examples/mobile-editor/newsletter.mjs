// Turns the previewed story into one HTML file that opens offline and requests nothing.
import {photoBlob,photoURL} from "./photos.mjs";
const base = new URL(".",import.meta.url);
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
const escape = s => s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const dataURL = blob => new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
async function get(url){
  if(url.origin!==base.origin)throw new Error("Unexpected file address");
  const response=await fetch(url);if(!response.ok)throw new Error("A design file didn't load");return response;
}
async function replaceAsync(text,pattern,work){const parts=await Promise.all([...text.matchAll(pattern)].map(work));let i=0;return text.replace(pattern,()=>parts[i++]);}
async function styles(url){
  let text=await (await get(url)).text();
  text=await replaceAsync(text,/@import\s+url\(['"]?([^'")]+)['"]?\);/g,m=>styles(new URL(m[1],url)));
  return replaceAsync(text,/url\(['"]?([^'")]+\.woff2)['"]?\)/g,async m=>`url(${await dataURL(await (await get(new URL(m[1],url))).blob())})`);
}
export async function downloadNewsletter(root,story,lang){
  for(const node of [root,...root.querySelectorAll("*")])for(const name of ["data-id","data-path","data-stale","contenteditable"])node.removeAttribute(name);
  for(const img of root.querySelectorAll("img")){
    const media=story.media.find(m=>photoURL(m.id)===img.src);
    img.src=await dataURL(media?photoBlob(media.id):await (await get(new URL(img.src))).blob());
    img.removeAttribute("loading");img.removeAttribute("decoding");
  }
  const css=(await styles(new URL("styles.css",base)))+(await styles(new URL("themes/sandy/sandy.css",base)));
  const cover=story.cover[lang], title=(cover.masthead||[cover.title,cover.accent].filter(Boolean).join(" ")||"Our year")+" "+story.year;
  const page=`<!doctype html>\n<html lang="${escape(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="robots" content="noindex"><title>${escape(title)}</title><style>${css}</style></head><body data-mode="newsletter" data-appearance="light" data-monochrome="${document.body.dataset.monochrome}">${root.outerHTML}</body></html>`;
  const url=URL.createObjectURL(new Blob([page],{type:"text/html"})), a=document.createElement("a");
  a.href=url;a.download=`family-newsletter-${story.year}.html`;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
