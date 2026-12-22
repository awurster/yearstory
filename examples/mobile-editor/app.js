import {articleId,masthead,newspaperNavigation,updateContents} from "./themes/sandy/reader.mjs";
import {photoBlob,deletePhotosExcept,loadPhotos,photoURL,preparePhoto,savePhoto} from "./photos.mjs";
import {newsletterPage,zip,SITE_HEADERS} from "./newsletter.mjs";
// Local-only reference. No credentials, uploads, remote image requests or HTML rendering.
const $ = id => document.getElementById(id);
const clone = x => JSON.parse(JSON.stringify(x));
const KEY = "yearstory-demo-v1", VIEW_KEY = "yearstory-view-v1", STALE_KEY = "yearstory-stale-v1";
const OLD_SAMPLES = new Set(["13a0c7702213c71e4b6005cea29f3ac7cd927be16cca3748401a25bc908e1786","b13f1d184422a27532d5676ee71872f0b67a7363f6932a5f6d5a475fdcef6af7"]);
const stock = new Map([
  ["stock-spring", ["assets/spring.webp",900,1200]],
  ["stock-summer", ["assets/summer.webp",1200,800]],
  ["stock-autumn", ["assets/autumn.webp",1200,800]],
  ["stock-winter", ["assets/winter.webp",960,1200]]
]);
const languages = {en:["EN","English"],es:["ES","Español"],de:["DE","Deutsch"],uk:["UA","Українська"]};
const systemTheme=matchMedia("(prefers-color-scheme: dark)"), themes=["system","light","dark"];
let view={theme:"system",mono:false,newsprint:false,lang:"en"};
try{const v=JSON.parse(localStorage.getItem(VIEW_KEY));if(v&&typeof v==="object") view={theme:themes.includes(v.theme)?v.theme:typeof v.dark==="boolean"?(v.dark?"dark":"light"):"system",mono:v.mono===true,newsprint:v.newsprint===true,lang:typeof v.lang==="string"?v.lang:"en"};}catch{}
function saveView(){try{localStorage.setItem(VIEW_KEY,JSON.stringify(view));}catch{}}
function applyView(){
  document.body.dataset.appearance=view.theme==="dark"||view.theme==="system"&&systemTheme.matches?"dark":"light";document.body.dataset.monochrome=String(view.mono);
  $("appearance").value=view.theme;
  $("newsprint").setAttribute("aria-pressed",String(view.newsprint));
  $("story").dataset.photos=view.newsprint?"newsprint":view.mono?"grayscale":"color";
  $("monochrome").setAttribute("aria-pressed",String(view.mono));
}
async function oldSample(draft){if(!globalThis.crypto?.subtle)return false;const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(draft)));return OLD_SAMPLES.has(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join(""));}

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const LANG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const layouts = ["stack","split","reverse","full"];
const tones = ["paper","cream","dark"];
const kinds = ["section","text","photo","gallery","quote","stats","closing"];
const kindNames = {section:"Heading",text:"Text",photo:"Photo",gallery:"Gallery",quote:"Quote",stats:"Numbers",closing:"Closing"};
const coverFields = ["masthead","edition","byline","title","accent","deck","caption"];
const copyFields = ["title","body","label","caption","quote","signature","linkLabel"];
const reader = document.body.dataset.mode === "reader";
const LONG_BODY = 600;
const certaintyText = {approx:{en:"approx.",es:"aprox.",de:"ca.",uk:"прибл."},unknown:{en:"not confirmed",es:"sin confirmar",de:"nicht bestätigt",uk:"не підтверджено"}};
let story, lang, preview=reader, selected="", history=[], timer, dirty=false;
// Text changed in one language and not yet reviewed in the others: {es:["cover.title"]}. Browser-only, never part of the story.
let stale={};
try{const v=JSON.parse(localStorage.getItem(STALE_KEY));if(v&&typeof v==="object"&&!Array.isArray(v))stale=Object.fromEntries(Object.entries(v).filter(([k,a])=>Object.hasOwn(languages,k)&&Array.isArray(a)&&a.every(x=>typeof x==="string")));}catch{}
function saveStale(){try{localStorage.setItem(STALE_KEY,JSON.stringify(stale));}catch{}}
function markStale(path){for(const l of story.languages){const s=new Set(stale[l]??[]);if(l===lang)s.delete(path);else s.add(path);stale[l]=[...s];}saveStale();updateLanguage();}
function reviewed(path){if(stale[lang]?.includes(path)){stale[lang]=stale[lang].filter(x=>x!==path);saveStale();updateLanguage();return true;}return false;}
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
function checkpoint(before=clone(story),flags=clone(stale)){history.push({story:before,stale:flags});if(history.length>60)history.shift();$("undo").disabled=false;}
function mutate(fn){checkpoint();fn();changed();render();}
function el(tag,css,content){const e=document.createElement(tag);if(css)e.className=css;if(content!==undefined)e.textContent=content;return e;}
function edit(parent,tag,css,obj,key,placeholder,max=1000,owner=null,path=(owner?owner.id:"cover")+"."+key){
  const e=el(tag,css,obj[key]??"");
  if(key==="body"&&e.textContent.length>LONG_BODY)e.dataset.long="true";
  if(preview){if(e.textContent)parent.append(e);return e;}
  e.contentEditable="plaintext-only"; if(e.contentEditable!=="plaintext-only")e.contentEditable="true";
  e.setAttribute("role","textbox");e.setAttribute("aria-label",placeholder);e.setAttribute("aria-multiline","true");e.dataset.placeholder=placeholder;e.dataset.path=path;
  if(stale[lang]?.includes(path)){e.dataset.stale="true";e.title="Changed in another language. Click to check it here.";}
  let before=null, flags=null, original="";
  const read=()=>e.innerText.replace(/\r\n?/g,"\n");
  e.addEventListener("focus",()=>{before=clone(story);flags=clone(stale);original=obj[key]??"";if(owner){selected=owner.id;refreshControls();}});
  e.addEventListener("input",()=>{if(e.innerText.length>max){e.textContent=read().slice(0,max);const selection=getSelection();selection?.selectAllChildren(e);selection?.collapseToEnd();}obj[key]=read();if(owner)owner.approved=false;changed();});
  e.addEventListener("paste",ev=>{
    ev.preventDefault();const plain=(ev.clipboardData?.getData("text/plain")??"");
    // insertText preserves multiline edits and does not parse pasted markup.
    document.execCommand("insertText",false,plain);
  });
  e.addEventListener("keydown",ev=>{if(ev.key==="Escape"){ev.preventDefault();if(before){const previous=owner?before.modules.find(m=>m.id===owner.id):null;obj[key]=original;if(owner&&previous)owner.approved=previous.approved;story.stage=before.stage;e.textContent=original;dirty=true;save();}before=null;e.blur();}});
  e.addEventListener("blur",()=>{if(before&&obj[key]!==original){obj[key]=(obj[key]??"").replace(/\r\n?/g,"\n");checkpoint(before,flags);if(!/\.(value|unit)$/.test(path))markStale(path);save();}
    if(reviewed(path)||e.dataset.stale){delete e.dataset.stale;e.removeAttribute("title");}
    if(owner&&(key==="title"||key==="label"))updateContents($("story"),story,lang);before=null;});
  parent.append(e);return e;
}
function photoSource(media){
  // Imported addresses are never requested. Only bundled stock files and photos already on this device can load.
  if(!media?.approved)return null;
  const known=stock.get(media.id);
  if(known&&media.src===known[0])return {src:new URL(known[0],import.meta.url).href,width:known[1],height:known[2]};
  const local=media.src==="local:"+media.id&&photoURL(media.id);
  return local?{src:local,width:media.width,height:media.height}:null;
}
function choosePhoto(owner,index){
  const input=$("photo-file");
  input.onchange=async()=>{
    const file=input.files[0];input.value="";if(!file)return;
    status("Adding photo…");
    try{
      const photo=await preparePhoto(file), id="photo-"+Math.random().toString(36).slice(2,12);
      await savePhoto(id,photo.blob);
      mutate(()=>{
        const target=owner?story.modules.find(m=>m.id===owner.id):null;
        story.media.push({id,src:"local:"+id,alt:Object.fromEntries(story.languages.map(l=>[l,""])),approved:true,width:photo.width,height:photo.height});
        if(target){if(index<target.photoIds.length)target.photoIds[index]=id;else target.photoIds.push(id);}else story.coverPhotoId=id;
        dropUnusedMedia();
      });
    }catch(e){status(e.message);}
  };
  input.click();
}
function dropUnusedMedia(){const used=new Set([story.coverPhotoId,...story.modules.flatMap(m=>m.photoIds)]);story.media=story.media.filter(m=>used.has(m.id));}
function removePhoto(owner,index){mutate(()=>{const target=owner?story.modules.find(m=>m.id===owner.id):null;if(target)target.photoIds.splice(index,1);else story.coverPhotoId="";dropUnusedMedia();});}
function photoButtons(owner,index,filled){
  const row=el("div","photo-actions"), pick=el("button","",filled?"Change photo":"Add a photo");pick.type="button";pick.onclick=()=>choosePhoto(owner,index);row.append(pick);
  if(filled){const drop=el("button","","Remove photo");drop.type="button";drop.onclick=()=>removePhoto(owner,index);row.append(drop);}
  return row;
}
function figure(copy,owner,photoIds){
  const f=el("figure","photo");let shown=0;
  photoIds.forEach((id,index)=>{
    const media=story.media.find(m=>m.id===id), source=photoSource(media);
    if(source){
      const img=el("img","stock-photo");img.src=source.src;img.alt=media.alt[lang]??media.alt.en??"";if(source.width)img.width=source.width;if(source.height)img.height=source.height;img.loading="lazy";img.decoding="async";const print=el("div","sn-photo-print");print.append(img);f.append(print);shown++;
      if(!preview){
        f.append(photoButtons(owner,index,true));
        if(media.src.startsWith("local:"))edit(f,"div","alt-text",media.alt,lang,"Describe this photo for people who can't see it",1000,owner,(owner?owner.id:"cover")+".alt."+id);
      }
    }else if(!preview){const slot=el("div","frame","This photo isn't on this device");slot.append(photoButtons(owner,index,true));f.append(slot);}
  });
  if(!photoIds.length&&!preview){const slot=el("div","frame","No photo here yet");slot.append(photoButtons(owner,0,false));f.append(slot);}
  else if(!preview&&owner&&(owner.kind==="gallery"))f.append(photoButtons(owner,photoIds.length,false));
  if(!shown){if(preview)return null;f.classList.add("empty");}
  if(!preview||copy.caption)edit(f,"figcaption","",copy,"caption","Photo caption",1000,owner);
  return f;
}
function statistics(m){
  const group=el("div","stats");
  m.statItems?.forEach((t,index)=>{
    const item=el("div","stat"), figure=el("strong"), base=m.id+".stat."+index;
    if(preview)figure.textContent=[t.value,t.unit].filter(v=>v!=="").join(" ");
    else{edit(figure,"span","",t,"value","Number",40,m,base+".value");figure.append(" ");edit(figure,"span","",t,"unit","Unit (km, trips)",40,m,base+".unit");}
    item.append(figure);
    edit(item,"small","",t.label,lang,"What it counts",200,m,base+".label");
    const note=certaintyText[["estimated","mixed"].includes(t.certainty)?"approx":t.certainty];
    if(note)item.append(el("small","certainty",note[lang]??note.en));
    if(!preview){const drop=el("button","","Remove number");drop.type="button";drop.onclick=()=>mutate(()=>story.modules.find(x=>x.id===m.id).statItems.splice(index,1));item.append(drop);}
    group.append(item);
  });
  return group;
}
function addNumber(m){const button=el("button","add-number","Add a number");button.type="button";button.onclick=()=>{mutate(()=>{const target=story.modules.find(x=>x.id===m.id);(target.statItems??=[]).push({label:Object.fromEntries(story.languages.map(l=>[l,""])),value:"",unit:"",method:"Entered by hand",certainty:"count"});});[...document.querySelectorAll(`#${articleId(m.id)} .stat strong span:first-child`)].at(-1)?.focus();};return button;}
function render(){
  const root=$("story"); root.replaceChildren();root.lang=lang;root.dataset.palette=story.theme.palette;root.dataset.lettering=story.theme.lettering;root.dataset.format=story.theme.format;const sandy=story.theme.format==="sandy";root.classList.toggle("sandy",sandy);$("newsprint").hidden=!sandy;
  const c=story.cover[lang], cover=el("section","cover"), hero=el("div","hero"), hc=el("div","hero-copy");cover.dataset.layout=story.coverLayout;
  if(sandy)masthead(cover,story,lang,edit);else{edit(cover,"div","masthead",c,"masthead","Newspaper name");edit(cover,"div","edition",c,"edition","Place and date");}edit(hc,"div","byline",c,"byline","Who it's from");
  const h1=el("h1");edit(h1,"span","",c,"title","Headline");edit(h1,"span","accent",c,"accent","Headline, second line");hc.append(h1);edit(hc,"p","deck",c,"deck","Introduction");hero.append(hc);
  const coverPhoto=story.coverPhotoId?figure(c,null,[story.coverPhotoId]):null;
  if(coverPhoto){cover.classList.add("has-photo");hero.append(coverPhoto);}else if(!preview)hc.append(photoButtons(null,0,false));
  if(sandy)newspaperNavigation(cover,hero);cover.append(hero);root.append(cover);
  for(const m of story.modules){
    const c=m.copy[lang], sec=el("section","module"), copy=el("div","copy");sec.dataset.kind=m.kind;sec.dataset.layout=m.layout;sec.dataset.tone=m.tone;sec.dataset.id=m.id;sec.id=articleId(m.id);
    edit(copy,"div","label",c,"label","Date or section label",1000,m);
    edit(copy,"h2","",c,"title","Section headline",1000,m);
    if(m.kind!=="section"||c.body)edit(copy,"div","body",c,"body","Story paragraphs",10000,m);
    if(m.kind==="quote"||c.quote)edit(copy,"blockquote","quote",c,"quote","Quotation",1000,m);
    if(m.kind==="closing"||c.signature)edit(copy,"p","signature",c,"signature","Signature",1000,m);
    if(m.statItems?.length)copy.append(statistics(m));
    if(!preview&&m.kind==="stats")copy.append(addNumber(m));
    if(m.link){if(preview){const a=el("a","",c.linkLabel||"Read more");a.href=m.link;a.rel="noopener noreferrer";a.target="_blank";copy.append(a);}else edit(copy,"span","",c,"linkLabel","Link label",1000,m);}
    sec.append(copy);
    const wantsPhoto=m.kind==="photo"||m.kind==="gallery"||m.photoIds.length, photo=wantsPhoto?figure(c,m,m.photoIds):null;
    if(photo){sec.classList.add("has-photo");sec.append(photo);}
    else if(wantsPhoto){/* An unfilled slot is left out of the finished story. */}
    else if(c.caption)edit(copy,"p","caption",c,"caption","Caption",1000,m);
    if(!preview||sec.textContent.trim()||photo)root.append(sec);
  }
  if(sandy)updateContents(root,story,lang);
  if(!reader)refreshControls();
}
function refreshControls(){
  $("year").value=story.year;$("format").value=story.theme.format;$("palette").value=story.theme.palette;$("lettering").value=story.theme.lettering;
  const selector=$("module");selector.replaceChildren(new Option("Cover",""),...story.modules.map(m=>new Option(m.copy[lang].title||kindNames[m.kind],m.id)));
  if(!story.modules.some(m=>m.id===selected))selected="";selector.value=selected;
  const idx=story.modules.findIndex(m=>m.id===selected), m=story.modules[idx];
  $("layout").value=m?.layout??story.coverLayout;$("tone").value=m?.tone??"paper";$("tone").disabled=!m;$("up").disabled=idx<=0;$("down").disabled=idx<0||idx===story.modules.length-1;$("remove").disabled=!m;$("add").disabled=story.modules.length>=100;
  $("undo").disabled=!history.length||preview;
  document.querySelectorAll(".module").forEach(e=>e.classList.toggle("selected",!preview&&$("panel").hidden===false&&e.dataset.id===selected));
}
function updateLanguage(){for(const b of $("locale").children){
  b.setAttribute("aria-pressed",String(b.dataset.lang===lang));
  const count=reader?0:(stale[b.dataset.lang]??[]).length, name=b.dataset.name;
  b.toggleAttribute("data-stale",count>0);b.title=count?`${name}: ${count} ${count===1?"text":"texts"} to check`:name;b.setAttribute("aria-label",b.title);
}
  if(!reader)$("view").textContent="View · "+(languages[lang]?.[0]??lang.toUpperCase());
}
function selectLanguage(){
  $("locale").replaceChildren(...story.languages.map(l=>{
    const names=Object.hasOwn(languages,l)?languages[l]:[l.toUpperCase(),l], b=el("button","view-button",names[0]);
    b.type="button";b.dataset.lang=l;b.lang=l;b.dataset.name=names[1];
    b.onclick=()=>{lang=l;view.lang=l;saveView();updateLanguage();render();};return b;
  }));updateLanguage();
}
async function openStart(){
  const box=$("start-prompt");$("start-status").textContent="";
  if(!box.value)try{const response=await fetch(new URL("start-prompt.txt",import.meta.url));if(!response.ok)throw new Error();box.value=(await response.text()).trim();}catch{$("start-status").textContent="The prompt didn't load. Check your connection and try again.";}
  $("start-dialog").showModal();
}
function showSection(id){
  const section=document.getElementById(articleId(id));if(!section)return;
  section.querySelector("h2 [contenteditable],h2[contenteditable]")?.focus({preventScroll:true});section.scrollIntoView({block:"start"});
}
function trackHeader(){
  // Contents links and new sections stop below the sticky header, whatever its height.
  const header=document.querySelector(".studio"), set=()=>document.documentElement.style.setProperty("--studio-height",(getComputedStyle(header).position==="sticky"?header.offsetHeight:0)+"px");
  new ResizeObserver(set).observe(header);set();
}
function blankStory(){
  const next=clone(story), copy=()=>Object.fromEntries(copyFields.map(k=>[k,""]));
  next.languages=[lang];next.stage="draft";next.media=[];next.coverPhotoId="";next.coverLayout="stack";
  next.cover={[lang]:Object.fromEntries(coverFields.map(k=>[k,""]))};
  next.modules=["photo","photo","text","closing"].map((kind,i)=>({id:"mine-"+(i+1),kind,layout:kind==="photo"?(i%2?"reverse":"split"):"stack",tone:i%2?"cream":"paper",copy:{[lang]:copy()},photoIds:[],evidenceIds:[],approved:false}));
  return next;
}
// PDFs are made as soon as the dialog opens, so its buttons are plain links and pop-up blockers stay out of the way.
let pdfs=new Map();
function pdfFor(size){
  if(!pdfs.has(size))pdfs.set(size,(async()=>{
    const {buildPDF}=await import("./pdf.mjs"), sandy=story.theme.format==="sandy";
    const {file,pages}=await buildPDF({story:clone(story),lang,paper:size,gray:view.mono||sandy&&view.newsprint,photo:id=>{
      const source=photoSource(story.media.find(m=>m.id===id));
      return source&&{width:source.width,height:source.height,blob:async()=>photoBlob(id)??(await fetch(source.src)).blob()};
    }});
    return {file,url:URL.createObjectURL(file),summary:`Ready: ${pages} ${pages===1?"page":"pages"}, ${Math.max(.1,file.size/1e6).toFixed(1)} MB`};
  })());
  return pdfs.get(size);
}
async function showPDF(select,statusId,links){
  const size=$(select).value, made=pdfs, current=()=>pdfs===made&&$(select).value===size;
  links.forEach(id=>$(id).hidden=true);$(statusId).textContent="Making your PDF…";
  try{
    const pdf=await pdfFor(size);if(!current())return;
    for(const id of links)if($(id).tagName==="A"){$(id).href=pdf.url;$(id).hidden=false;}else $(id).hidden=!navigator.canShare?.({files:[pdf.file]});
    if($("pdf-download").href===pdf.url)$("pdf-download").download=pdf.file.name;
    $(statusId).textContent=pdf.summary;
  }catch(e){if(current())$(statusId).textContent="Couldn't make the PDF: "+e.message;}
}
const showPrint=()=>showPDF("paper","print-status",["print-open"]), showFile=()=>showPDF("pdf-size","pdf-status",["pdf-share","pdf-download"]);
async function openShare(){
  if(!reader)save();
  for(const old of pdfs.values())old.then(p=>URL.revokeObjectURL(p.url),()=>{});
  pdfs=new Map();$("share-dialog").showModal();
  await showPrint();showFile();
}
function saveFile(blob,name){const url=URL.createObjectURL(blob), a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
async function webPage(){
  const was=preview, y=scrollY;let copy;
  try{preview=true;render();copy=$("story").cloneNode(true);}finally{preview=was;render();scrollTo(0,y);}
  return newsletterPage(copy,story,lang);
}
async function copyText(box,note,done){try{await navigator.clipboard.writeText(box.value);note.textContent=done;}catch{box.focus();box.select();note.textContent="Press copy on your keyboard or phone.";}}
// Feedback opens a prefilled draft on GitHub. Nothing is sent from here, and the story is never read.
function feedbackDraft(){
  const context=[`Page: ${reader?"sample":"editor"}${!reader&&preview?" (preview)":""}`,`Browser: ${navigator.userAgent}`,`Window: ${innerWidth} × ${innerHeight}`,`Language shown: ${lang}`,`Format: ${story.theme.format}`,`Theme: ${view.theme}`].join("\n");
  const kind=$("feedback-kind").value, text=$("feedback-text").value.trim();
  const link=details=>"https://github.com/awurster/yearstory/issues/new?"+new URLSearchParams({template:kind+".yml",...(details?{details}:{}),context});
  // GitHub refuses very long addresses, so long text has to be pasted.
  const full=link(text), long=full.length>7000;
  $("feedback-context").textContent=context;$("feedback-open").href=long?link(""):full;
  $("feedback-status").textContent=long?"That's too long to carry over. Copy the text, then paste it on GitHub.":"";
  return text+"\n\n"+context;
}
async function copyFeedback(){
  const text=feedbackDraft();
  try{await navigator.clipboard.writeText(text);$("feedback-status").textContent="Copied.";}
  catch{$("feedback-text").focus();$("feedback-text").select();$("feedback-status").textContent="Press copy on your keyboard or phone.";}
}
function wire(){
  $("feedback").onclick=()=>{feedbackDraft();$("feedback-dialog").showModal();};$("feedback-close").onclick=()=>$("feedback-dialog").close();
  $("feedback-text").oninput=$("feedback-kind").onchange=feedbackDraft;$("feedback-copy").onclick=copyFeedback;
  $("appearance").onchange=()=>{view.theme=$("appearance").value;saveView();applyView();};
  systemTheme.addEventListener("change",applyView);
  $("monochrome").onclick=()=>{view.mono=!view.mono;view.newsprint=false;saveView();applyView();};
  $("newsprint").onclick=()=>{view.newsprint=!view.newsprint;view.mono=false;saveView();applyView();};
  $("print").onclick=openShare;$("share-close").onclick=()=>$("share-dialog").close();
  $("paper").value=/-(US|CA|MX)$/i.test(navigator.language)&&/^America\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone)?"Letter":"A4";
  $("paper").onchange=showPrint;$("pdf-size").onchange=showFile;
  $("pdf-share").onclick=async()=>{try{await navigator.share({files:[(await pdfFor($("pdf-size").value)).file]});}catch(e){if(e.name!=="AbortError")$("pdf-status").textContent="Sharing didn't work here. Download the PDF and attach it instead.";}};
  $("start").onclick=openStart;$("start-close").onclick=()=>$("start-dialog").close();
  $("start-copy").onclick=async()=>{const box=$("start-prompt");try{await navigator.clipboard.writeText(box.value);$("start-status").textContent="Copied. Now paste it into a new chat.";}catch{box.focus();box.select();$("start-status").textContent="Press copy on your keyboard or phone, then paste it into a new chat.";}};
  if(reader)return;
  $("view").onclick=()=>{const open=document.body.toggleAttribute("data-view-open");$("view").setAttribute("aria-expanded",String(open));};
  $("download").onclick=async()=>{
    $("web-status").textContent="Preparing your web page…";
    try{saveFile(new Blob([await webPage()],{type:"text/html"}),`family-newsletter-${story.year}.html`);$("web-status").textContent="Web page downloaded";}
    catch(e){$("web-status").textContent="Download failed: "+e.message;}
  };
  $("web-host").onchange=()=>{const host=$("web-host").value;for(const e of document.querySelectorAll("[data-host]"))e.hidden=!e.dataset.host.split(" ").includes(host);$("web-status").textContent="";};
  $("web-copy").onclick=()=>copyText($("web-prompt"),$("web-status"),"Copied. Paste it into a new chat and attach the file.");
  $("site").onclick=async()=>{
    $("site-status").textContent="Preparing your site…";
    try{
      const page=await webPage();if(new Blob([page]).size>25*1024*1024)throw new Error("it's over Cloudflare's 25 MB limit. Remove a few photos");
      saveFile(zip({"index.html":page,"_headers":SITE_HEADERS}),`family-newsletter-${story.year}-site.zip`);$("site-status").textContent="Site downloaded";
    }catch(e){$("site-status").textContent="Download failed: "+e.message;}
  };
  $("blank").onclick=()=>{if(!confirm("Clear the sample and start with an empty story? Undo brings it back until you close this page."))return;const next=blankStory();checkpoint();story=next;stale={};saveStale();selected="";selectLanguage();changed();render();scrollTo(0,0);};
  $("year").onchange=()=>{const y=Number($("year").value);if(Number.isInteger(y)&&y>=1900&&y<=2200)mutate(()=>story.year=y);else{status("Enter a year between 1900 and 2200");$("year").value=story.year;}};
  $("settings").onclick=()=>{$("panel").hidden=!$("panel").hidden;$("settings").setAttribute("aria-expanded",String(!$("panel").hidden));refreshControls();};
  $("mode").onclick=()=>{preview=!preview;document.body.toggleAttribute("data-preview",preview);$("mode").textContent=preview?"Back to editing":"Preview";$("mode").setAttribute("aria-pressed",String(preview));$("panel").hidden=true;$("settings").setAttribute("aria-expanded","false");$("settings").hidden=preview;render();};
  $("undo").onclick=()=>{if(history.length){({story,stale}=history.pop());saveStale();if(!story.languages.includes(lang))lang=story.languages[0];selectLanguage();changed();render();}};
  for(const id of ["format","palette","lettering"])$(id).onchange=()=>mutate(()=>story.theme[id]=$(id).value);
  $("module").onchange=()=>{selected=$("module").value;refreshControls();};
  $("layout").onchange=()=>mutate(()=>{const m=story.modules.find(m=>m.id===selected);if(m)m.layout=$("layout").value;else story.coverLayout=$("layout").value;});
  $("tone").onchange=()=>mutate(()=>{const m=story.modules.find(m=>m.id===selected);if(m)m.tone=$("tone").value;});
  for(const [id,delta] of [["up",-1],["down",1]])$(id).onclick=()=>mutate(()=>{const i=story.modules.findIndex(m=>m.id===selected),j=i+delta;if(i>=0&&j>=0&&j<story.modules.length)[story.modules[i],story.modules[j]]=[story.modules[j],story.modules[i]];});
  $("remove").onclick=()=>mutate(()=>{story.modules=story.modules.filter(m=>m.id!==selected);selected="";});
  $("add").onclick=()=>{mutate(()=>{let id;do{id="module-"+Math.random().toString(36).slice(2,12);}while(story.modules.some(m=>m.id===id));const m={id,kind:$("kind").value,layout:"stack",tone:"paper",copy:Object.fromEntries(story.languages.map(l=>[l,Object.fromEntries(copyFields.map(k=>[k,""]))])),photoIds:[],evidenceIds:[],approved:false};const i=story.modules.findIndex(m=>m.id===selected);story.modules.splice(i<0?story.modules.length:i+1,0,m);selected=id;});
    if(innerWidth<=600){$("panel").hidden=true;$("settings").setAttribute("aria-expanded","false");}
    requestAnimationFrame(()=>showSection(selected));};
  $("reset").onclick=async()=>{if(!confirm("Reset this browser’s demo edits? Export a backup first if you need them."))return;try{const response=await fetch("../demo.json");if(!response.ok)throw new Error("Sample unavailable");const sample=validate(await response.json());checkpoint();story=sample;stale={};saveStale();selected="";lang=story.languages[0];selectLanguage();changed();render();save();}catch(e){status(e.message);}};
  $("export").onclick=()=>{save();const url=URL.createObjectURL(new Blob([JSON.stringify(story,null,2)],{type:"application/json"})),a=el("a");a.href=url;a.download="yearstory-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $("import").onclick=()=>$("file").click();
  $("file").onchange=async()=>{try{const file=$("file").files[0];if(!file)return;if(file.size>1000000)throw new Error("File too large");const s=validate(JSON.parse(await file.text()));checkpoint();story=s;stale={};saveStale();lang=s.languages[0];selected="";selectLanguage();changed();render();}catch(e){status("Couldn't open that backup: "+e.message);}finally{$("file").value="";}};
  window.addEventListener("pagehide",save);
  window.addEventListener("beforeunload",e=>{save();if(dirty){e.preventDefault();e.returnValue="";}});
}
async function start(){
  try{const response=await fetch(reader?"demo.json":"../demo.json");if(!response.ok)throw new Error("Run the local server from README");story=validate(await response.json());
    if(reader){status("Sample reader");}else{let readable=true;try{const draft=localStorage.getItem(KEY);if(draft){const stored=validate(JSON.parse(draft));if(!await oldSample(stored))story=stored;}status("Local draft ready");}catch{readable=false;status("Stored draft unavailable · demo opened");}
      await loadPhotos();if(readable)await deletePhotosExcept(new Set(story.media.map(m=>m.id)));trackHeader();}
    lang=story.languages.includes(view.lang)?view.lang:story.languages[0];applyView();selectLanguage();wire();render();
  }catch(e){status("Unable to load story: "+e.message);}
}
start();
