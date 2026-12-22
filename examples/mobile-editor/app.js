import {articleId,masthead,newspaperNavigation,updateContents} from "./themes/sandy/reader.mjs";
// Local-only reference. No credentials, uploads, remote image requests or HTML rendering.
const $ = id => document.getElementById(id);
const clone = x => JSON.parse(JSON.stringify(x));
const KEY = "yearstory-demo-v1", VIEW_KEY = "yearstory-view-v1";
const OLD_SAMPLES = new Set(["13a0c7702213c71e4b6005cea29f3ac7cd927be16cca3748401a25bc908e1786","b13f1d184422a27532d5676ee71872f0b67a7363f6932a5f6d5a475fdcef6af7"]);
const stock = new Map([
  ["stock-spring", ["assets/spring.webp",900,1200]],
  ["stock-summer", ["assets/summer.webp",1200,800]],
  ["stock-autumn", ["assets/autumn.webp",1200,800]],
  ["stock-winter", ["assets/winter.webp",960,1200]]
]);
const languages = {en:["EN","English"],es:["ES","Español"],de:["DE","Deutsch"],uk:["UA","Українська"]};
let view={dark:false,mono:false,newsprint:false,lang:"en"};
try{const v=JSON.parse(localStorage.getItem(VIEW_KEY));if(v&&typeof v==="object") view={dark:v.dark===true,mono:v.mono===true,newsprint:v.newsprint===true,lang:typeof v.lang==="string"?v.lang:"en"};}catch{}
function saveView(){try{localStorage.setItem(VIEW_KEY,JSON.stringify(view));}catch{}}
function applyView(){
  document.body.dataset.appearance=view.dark?"dark":"light";document.body.dataset.monochrome=String(view.mono);
  $("appearance").textContent=view.dark?"Dark":"Light";$("appearance").setAttribute("aria-pressed",String(view.dark));
  $("newsprint").setAttribute("aria-pressed",String(view.newsprint));
  $("story").dataset.photos=view.newsprint?"newsprint":view.mono?"grayscale":"color";
  $("monochrome").textContent=view.mono?"B&W":"Color";$("monochrome").setAttribute("aria-pressed",String(view.mono));
}
async function oldSample(draft){if(!globalThis.crypto?.subtle)return false;const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(draft)));return OLD_SAMPLES.has(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join(""));}

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const LANG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const layouts = ["stack","split","reverse","full"];
const tones = ["paper","cream","dark"];
const kinds = ["section","text","photo","gallery","quote","stats","closing"];
const coverFields = ["masthead","edition","byline","title","accent","deck","caption"];
const copyFields = ["title","body","label","caption","quote","signature","linkLabel"];
const reader = document.body.dataset.mode === "reader";
let story, lang, preview=reader, selected="", history=[], timer, dirty=false;
const record = x => x && typeof x === "object" && !Array.isArray(x);
const strings = (x, fields, required) => record(x) && required.every(k=>typeof x[k]==="string") && Object.entries(x).every(([k,v])=>fields.includes(k)&&typeof v==="string"&&v.length<=(k==="body"?10000:1000));
const ids = x => Array.isArray(x)&&x.every(v=>typeof v==="string"&&ID.test(v))&&new Set(x).size===x.length;
const validURL = v => {try{if(v==="")return true;const u=new URL(v);return v.length<=2048&&u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}};
function validate(s){
  const assert = (ok,msg)=>{if(!ok)throw new Error(msg);};
  assert(record(s)&&s.schemaVersion===1&&Number.isInteger(s.year)&&s.year>=1900&&s.year<=2200&&typeof s.timezone==="string","Unsupported story version");
  assert(Array.isArray(s.languages)&&s.languages.length>0&&s.languages.length<=20&&s.languages.every(x=>typeof x==="string"&&LANG.test(x))&&new Set(s.languages).size===s.languages.length,"Invalid languages");
  assert(["seasonal","monthly","event-led","thematic"].includes(s.grouping)&&["draft","approved"].includes(s.stage),"Invalid grouping or stage");
  assert(record(s.theme)&&["sandy","editorial-web","photo-journal","festive-letter","print"].includes(s.theme.format)&&["warm-paper","ink","pine","wine"].includes(s.theme.palette)&&["ink","shadow-black","shadow-wine","shadow-pine"].includes(s.theme.lettering),"Invalid theme");
  assert(record(s.cover)&&s.languages.every(l=>strings(s.cover[l],coverFields,["title","deck"]))&&layouts.includes(s.coverLayout),"Invalid cover");
  assert(Array.isArray(s.media)&&s.media.length<=200&&s.media.every(m=>record(m)&&typeof m.id==="string"&&ID.test(m.id)&&typeof m.src==="string"&&m.src.length<=2048&&record(m.alt)&&Object.values(m.alt).every(v=>typeof v==="string"&&v.length<=1000)&&typeof m.approved==="boolean"),"Invalid media");
  const media=s.media.map(m=>m.id); assert(ids(media)&&typeof s.coverPhotoId==="string"&&(!s.coverPhotoId||media.includes(s.coverPhotoId)),"Invalid cover/media references");
  assert(Array.isArray(s.modules)&&s.modules.length<=100,"Invalid modules");
  assert(ids(s.modules.map(m=>m?.id)),"Duplicate or invalid module ids");
  for(const m of s.modules){
    assert(kinds.includes(m.kind)&&layouts.includes(m.layout)&&tones.includes(m.tone)&&record(m.copy)&&s.languages.every(l=>strings(m.copy[l],copyFields,["title","body"]))&&ids(m.evidenceIds)&&ids(m.photoIds)&&m.photoIds.every(id=>media.includes(id))&&typeof m.approved==="boolean","Invalid module "+m.id);
    assert(m.link===undefined||(typeof m.link==="string"&&validURL(m.link)),"Invalid link");
    assert(m.statItems===undefined||(Array.isArray(m.statItems)&&m.statItems.every(t=>record(t)&&record(t.label)&&Object.values(t.label).every(v=>typeof v==="string")&&["string","number"].includes(typeof t.value)&&typeof t.unit==="string"&&typeof t.method==="string"&&["measured","estimated","mixed","count","unknown"].includes(t.certainty))),"Invalid statistics");
  } return s;
}
function status(s){$("status").textContent=s;}
function save(){clearTimeout(timer); if(!dirty)return;try{localStorage.setItem(KEY,JSON.stringify(story));dirty=false;status("Saved on this device");}catch{status("Save failed · export a backup");}}
function changed(){story.stage="draft";dirty=true;status("Saving…");clearTimeout(timer);timer=setTimeout(save,850);}
function checkpoint(before=clone(story)){history.push(before);if(history.length>60)history.shift();$("undo").disabled=false;}
function mutate(fn){checkpoint();fn();changed();render();}
function el(tag,css,content){const e=document.createElement(tag);if(css)e.className=css;if(content!==undefined)e.textContent=content;return e;}
function edit(parent,tag,css,obj,key,placeholder,max=1000,owner=null){
  const e=el(tag,css,obj[key]??"");
  if(preview){if(e.textContent)parent.append(e);return e;}
  e.contentEditable="plaintext-only"; if(e.contentEditable!=="plaintext-only")e.contentEditable="true";
  e.setAttribute("role","textbox");e.setAttribute("aria-label",placeholder);e.setAttribute("aria-multiline","true");e.dataset.placeholder=placeholder;
  let before=null, original="";
  const read=()=>e.innerText.replace(/\r\n?/g,"\n");
  e.addEventListener("focus",()=>{before=clone(story);original=obj[key]??"";if(owner){selected=owner.id;refreshControls();}});
  e.addEventListener("input",()=>{if(e.innerText.length>max){e.textContent=read().slice(0,max);const selection=getSelection();selection?.selectAllChildren(e);selection?.collapseToEnd();}obj[key]=read();if(owner)owner.approved=false;changed();});
  e.addEventListener("paste",ev=>{
    ev.preventDefault();const plain=(ev.clipboardData?.getData("text/plain")??"");
    // insertText preserves multiline edits and does not parse pasted markup.
    document.execCommand("insertText",false,plain);
  });
  e.addEventListener("keydown",ev=>{if(ev.key==="Escape"){ev.preventDefault();if(before){const previous=owner?before.modules.find(m=>m.id===owner.id):null;obj[key]=original;if(owner&&previous)owner.approved=previous.approved;story.stage=before.stage;e.textContent=original;dirty=true;save();}before=null;e.blur();}});
  e.addEventListener("blur",()=>{if(before&&obj[key]!==original){obj[key]=(obj[key]??"").replace(/\r\n?/g,"\n");checkpoint(before);save();}if(owner&&(key==="title"||key==="label"))updateContents($("story"),story,lang);before=null;});
  parent.append(e);return e;
}
function figure(copy,owner,photoIds){
  const f=el("figure","photo");
  for(const id of photoIds){
    const media=story.media.find(m=>m.id===id), known=stock.get(id);
    // Never use imported URLs for network requests, even if marked approved.
    if(media?.approved&&known&&media.src===known[0]){
      const img=el("img","stock-photo");img.src=new URL(known[0],import.meta.url).href;img.alt=media.alt[lang]??media.alt.en??"";img.width=known[1];img.height=known[2];img.loading="lazy";img.decoding="async";const print=el("div","sn-photo-print");print.append(img);f.append(print);
    }else f.append(el("div","frame","Photo reference · preview disabled in local demo"));
  }
  if(!photoIds.length)f.append(el("div","frame","Illustrative photo slot"));
  if(!preview||copy.caption)edit(f,"figcaption","",copy,"caption","Photo caption",1000,owner);
  return f;
}
function render(){
  const root=$("story"); root.replaceChildren();root.lang=lang;root.dataset.palette=story.theme.palette;root.dataset.lettering=story.theme.lettering;root.dataset.format=story.theme.format;const sandy=story.theme.format==="sandy";root.classList.toggle("sandy",sandy);$("newsprint").hidden=!sandy;
  const c=story.cover[lang], cover=el("section","cover"), hero=el("div","hero"), hc=el("div","hero-copy");cover.dataset.layout=story.coverLayout;
  if(sandy)masthead(cover,story,lang,edit);else{edit(cover,"div","masthead",c,"masthead","Masthead");edit(cover,"div","edition",c,"edition","Edition");}edit(hc,"div","byline",c,"byline","Byline");
  const h1=el("h1");edit(h1,"span","",c,"title","Headline");edit(h1,"span","accent",c,"accent","Headline accent");hc.append(h1);edit(hc,"p","deck",c,"deck","Introduction");hero.append(hc);
  if(story.coverPhotoId){cover.classList.add("has-photo");hero.append(figure(c,null,[story.coverPhotoId]));}if(sandy)newspaperNavigation(cover,hero);cover.append(hero);root.append(cover);
  for(const m of story.modules){
    const c=m.copy[lang], sec=el("section","module"), copy=el("div","copy");sec.dataset.kind=m.kind;sec.dataset.layout=m.layout;sec.dataset.tone=m.tone;sec.dataset.id=m.id;sec.id=articleId(m.id);
    edit(copy,"div","label",c,"label","Date or section label",1000,m);
    edit(copy,"h2","",c,"title","Section headline",1000,m);
    if(m.kind!=="section"||c.body)edit(copy,"div","body",c,"body","Story paragraphs",10000,m);
    if(m.kind==="quote"||c.quote)edit(copy,"blockquote","quote",c,"quote","Quotation",1000,m);
    if(m.kind==="closing"||c.signature)edit(copy,"p","signature",c,"signature","Signature",1000,m);
    if(m.statItems?.length){const group=el("div","stats");for(const t of m.statItems){const item=el("div","stat");item.append(el("strong","",String(t.value)+" "+t.unit),el("small","",t.label[lang]??""),el("small","",t.certainty));group.append(item);}copy.append(group);}
    if(m.link){if(preview){const a=el("a","",c.linkLabel||"Read more");a.href=m.link;a.rel="noopener noreferrer";a.target="_blank";copy.append(a);}else edit(copy,"span","",c,"linkLabel","Link label",1000,m);}
    sec.append(copy);
    if(m.kind==="photo"||m.kind==="gallery"||m.photoIds.length){sec.classList.add("has-photo");sec.append(figure(c,m,m.photoIds));}
    else if(c.caption)edit(copy,"p","caption",c,"caption","Caption",1000,m);
    root.append(sec);
  }
  if(sandy)updateContents(root,story,lang);
  if(!reader)refreshControls();
}
function refreshControls(){
  $("format").value=story.theme.format;$("palette").value=story.theme.palette;$("lettering").value=story.theme.lettering;
  const selector=$("module");selector.replaceChildren(new Option("Cover",""),...story.modules.map(m=>new Option(m.copy[lang].title||m.kind,m.id)));
  if(!story.modules.some(m=>m.id===selected))selected="";selector.value=selected;
  const idx=story.modules.findIndex(m=>m.id===selected), m=story.modules[idx];
  $("layout").value=m?.layout??story.coverLayout;$("tone").value=m?.tone??"paper";$("tone").disabled=!m;$("up").disabled=idx<=0;$("down").disabled=idx<0||idx===story.modules.length-1;$("remove").disabled=!m;$("add").disabled=story.modules.length>=100;
  $("undo").disabled=!history.length||preview;
  document.querySelectorAll(".module").forEach(e=>e.classList.toggle("selected",!preview&&$("panel").hidden===false&&e.dataset.id===selected));
}
function updateLanguage(){for(const b of $("locale").children)b.setAttribute("aria-pressed",String(b.dataset.lang===lang));}
function selectLanguage(){
  $("locale").replaceChildren(...story.languages.map(l=>{
    const names=Object.hasOwn(languages,l)?languages[l]:[l.toUpperCase(),l], b=el("button","view-button",names[0]);
    b.type="button";b.dataset.lang=l;b.lang=l;b.title=names[1];b.setAttribute("aria-label",names[1]);
    b.onclick=()=>{lang=l;view.lang=l;saveView();updateLanguage();render();};return b;
  }));updateLanguage();
}
function wire(){
  $("appearance").onclick=()=>{view.dark=!view.dark;saveView();applyView();};
  $("monochrome").onclick=()=>{view.mono=!view.mono;view.newsprint=false;saveView();applyView();};
  $("newsprint").onclick=()=>{view.newsprint=!view.newsprint;view.mono=false;saveView();applyView();};
  $("print").onclick=()=>window.print();
  if(reader)return;
  $("settings").onclick=()=>{$("panel").hidden=!$("panel").hidden;$("settings").setAttribute("aria-expanded",String(!$("panel").hidden));refreshControls();};
  $("mode").onclick=()=>{preview=!preview;$("mode").textContent=preview?"Back to editing":"Preview";$("mode").setAttribute("aria-pressed",String(preview));$("panel").hidden=true;$("settings").setAttribute("aria-expanded","false");$("settings").hidden=preview;render();};
  $("undo").onclick=()=>{if(history.length){story=history.pop();if(!story.languages.includes(lang))lang=story.languages[0];selectLanguage();changed();render();}};
  for(const id of ["format","palette","lettering"])$(id).onchange=()=>mutate(()=>story.theme[id]=$(id).value);
  $("module").onchange=()=>{selected=$("module").value;refreshControls();};
  $("layout").onchange=()=>mutate(()=>{const m=story.modules.find(m=>m.id===selected);if(m)m.layout=$("layout").value;else story.coverLayout=$("layout").value;});
  $("tone").onchange=()=>mutate(()=>{const m=story.modules.find(m=>m.id===selected);if(m)m.tone=$("tone").value;});
  for(const [id,delta] of [["up",-1],["down",1]])$(id).onclick=()=>mutate(()=>{const i=story.modules.findIndex(m=>m.id===selected),j=i+delta;if(i>=0&&j>=0&&j<story.modules.length)[story.modules[i],story.modules[j]]=[story.modules[j],story.modules[i]];});
  $("remove").onclick=()=>mutate(()=>{story.modules=story.modules.filter(m=>m.id!==selected);selected="";});
  $("add").onclick=()=>mutate(()=>{let id;do{id="module-"+Math.random().toString(36).slice(2,12);}while(story.modules.some(m=>m.id===id));const m={id,kind:$("kind").value,layout:"stack",tone:"paper",copy:Object.fromEntries(story.languages.map(l=>[l,Object.fromEntries(copyFields.map(k=>[k,""]))])),photoIds:[],evidenceIds:[],approved:false};const i=story.modules.findIndex(m=>m.id===selected);story.modules.splice(i<0?story.modules.length:i+1,0,m);selected=id;});
  $("reset").onclick=async()=>{if(!confirm("Reset this browser’s demo edits? Export a backup first if you need them."))return;try{const response=await fetch("../demo.json");if(!response.ok)throw new Error("Sample unavailable");const sample=validate(await response.json());checkpoint();story=sample;selected="";lang=story.languages[0];selectLanguage();changed();render();save();}catch(e){status(e.message);}};
  $("export").onclick=()=>{save();const url=URL.createObjectURL(new Blob([JSON.stringify(story,null,2)],{type:"application/json"})),a=el("a");a.href=url;a.download="yearstory-draft.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $("import").onclick=()=>$("file").click();
  $("file").onchange=async()=>{try{const file=$("file").files[0];if(!file)return;if(file.size>1000000)throw new Error("File too large");const s=validate(JSON.parse(await file.text()));checkpoint();story=s;lang=s.languages[0];selected="";selectLanguage();changed();render();}catch(e){status("Import rejected: "+e.message);}finally{$("file").value="";}};
  window.addEventListener("pagehide",save);
  window.addEventListener("beforeunload",e=>{save();if(dirty){e.preventDefault();e.returnValue="";}});
}
async function start(){
  try{const response=await fetch(reader?"demo.json":"../demo.json");if(!response.ok)throw new Error("Run the local server from README");story=validate(await response.json());
    if(reader){status("Sample reader");}else{try{const draft=localStorage.getItem(KEY);if(draft){const stored=validate(JSON.parse(draft));if(!await oldSample(stored))story=stored;}status("Local draft ready");}catch{status("Stored draft unavailable · demo opened");}}
    lang=story.languages.includes(view.lang)?view.lang:story.languages[0];applyView();selectLanguage();wire();render();
  }catch(e){status("Unable to load story: "+e.message);}
}
start();
