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
export async function newsletterPage(root,story,lang){
  for(const node of [root,...root.querySelectorAll("*")])for(const name of ["data-id","data-path","data-stale","contenteditable"])node.removeAttribute(name);
  for(const img of root.querySelectorAll("img")){
    const media=story.media.find(m=>photoURL(m.id)===img.src);
    img.src=await dataURL(media?photoBlob(media.id):await (await get(new URL(img.src))).blob());
    img.removeAttribute("loading");img.removeAttribute("decoding");
  }
  const css=(await styles(new URL("styles.css",base)))+(await styles(new URL("themes/sandy/sandy.css",base)));
  const cover=story.cover[lang], title=(cover.masthead||[cover.title,cover.accent].filter(Boolean).join(" ")||"Our year")+" "+story.year;
  return `<!doctype html>\n<html lang="${escape(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="robots" content="noindex"><title>${escape(title)}</title><style>${css}</style></head><body data-mode="newsletter" data-appearance="light" data-monochrome="${document.body.dataset.monochrome}">${root.outerHTML}</body></html>`;
}
// A small ZIP, without compression, that a static host can unpack.
const TABLE=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n;});
const checksum=bytes=>{let c=~0;for(const b of bytes)c=TABLE[(c^b)&255]^c>>>8;return ~c>>>0;};
const record=(size,fields)=>{const view=new DataView(new ArrayBuffer(size));let at=0;for(const [bytes,value] of fields){view[bytes===2?"setUint16":"setUint32"](at,value,true);at+=bytes;}return new Uint8Array(view.buffer);};
export function zip(files){
  const parts=[], index=[];let at=0;
  for(const [name,text] of Object.entries(files)){
    const title=new TextEncoder().encode(name), body=new TextEncoder().encode(text);
    // Version, UTF-8 names, stored, 1 January 1980, checksum and sizes.
    const shared=[[2,20],[2,0x800],[2,0],[2,0],[2,33],[4,checksum(body)],[4,body.length],[4,body.length],[2,title.length],[2,0]];
    parts.push(record(30,[[4,0x04034b50],...shared]),title,body);
    index.push(record(46,[[4,0x02014b50],[2,20],...shared,[2,0],[2,0],[2,0],[4,0],[4,at]]),title);
    at+=30+title.length+body.length;
  }
  const size=index.reduce((n,p)=>n+p.length,0), count=Object.keys(files).length;
  return new Blob([...parts,...index,record(22,[[4,0x06054b50],[2,0],[2,0],[2,count],[2,count],[4,size],[4,at],[2,0]])],{type:"application/zip"});
}
// Asks search engines to stay away. It doesn't keep anyone out.
export const SITE_HEADERS="/*\n  X-Robots-Tag: noindex\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: DENY\n";
