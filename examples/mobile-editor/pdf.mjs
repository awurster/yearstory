// Lays the story out as a paged PDF on this device. Nothing is uploaded.
// The page design lives here, separate from the web layout, so every reader and printer gets the same pages.
const base = new URL(".",import.meta.url);
// Phone pages are screen-sized with one column, because A4 text is too small to read on a phone.
const SIZES = {A4:[595.28,841.89],Letter:[612,792],Phone:[390,720]};
const GAP = 18, DPI = 210, MAX_BESIDE = 215;
const FACES = {
  serif:["lora-latin-400-normal","lora-cyrillic-400-normal",'400 1px "Lora",Georgia,serif'],
  italic:["lora-latin-400-italic","lora-cyrillic-400-italic",'italic 400 1px "Lora",Georgia,serif'],
  bold:["lora-latin-700-normal","lora-cyrillic-700-normal",'700 1px "Lora",Georgia,serif'],
  sans:["arimo-latin-400-normal","arimo-cyrillic-400-normal",'400 1px "Arimo",Arial,sans-serif'],
  sansBold:["arimo-latin-700-normal","arimo-cyrillic-700-normal",'700 1px "Arimo",Arial,sans-serif'],
  script:["marck-script-latin-400-normal","marck-script-cyrillic-400-normal",'400 1px "Marck Script","Lora",cursive'],
  nameplate:["unifrakturmaguntia-latin-400-normal",null,'400 1px "UnifrakturMaguntia",Georgia,serif'],
  nameplateCyrillic:["monomakh-latin-400-normal","monomakh-cyrillic-400-normal",'400 1px "Monomakh",Georgia,serif']
};
const ACCENTS = {"warm-paper":"#a3201f",ink:"#34322f",pine:"#2f5a3c",wine:"#8c2f45"};
const INK = "#1c1a17", MUTED = "#4f4b44", HAIRLINE = "#b9b09f";
const WORDS = {
  en:{contents:"Read today",year:"Annual edition",approx:"approx.",unknown:"not confirmed",more:"Read more"},
  es:{contents:"En este número",year:"Edición anual",approx:"aprox.",unknown:"sin confirmar",more:"Leer más"},
  de:{contents:"Heute lesen",year:"Jahresausgabe",approx:"ca.",unknown:"nicht bestätigt",more:"Weiterlesen"},
  uk:{contents:"Читайте сьогодні",year:"Річний випуск",approx:"прибл.",unknown:"не підтверджено",more:"Читати далі"}
};
const clean = s => String(s??"").normalize("NFC").replace(/\r\n?/g,"\n").replace(/[\t\u00a0\u2000-\u200a\u202f]/g," ").replace(/[\u00ad\u200b\ufeff\u0000-\u0009\u000b-\u001f]/g,"");
const graphemes = s => globalThis.Intl?.Segmenter?Array.from(new Intl.Segmenter().segment(s),x=>x.segment):Array.from(s);

async function load(url,kind){const response=await fetch(new URL(url,base));if(!response.ok)throw new Error("A PDF design file didn't load");return response[kind]();}
let libraries;
function loadLibraries(){
  return libraries??=(async()=>{
    const lib=await import("./vendor/pdf/pdf-lib.esm.min.js");
    await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=new URL("vendor/pdf/fontkit.umd.min.js",base);s.onload=resolve;s.onerror=()=>reject(new Error("A PDF design file didn't load"));document.head.append(s);});
    return lib;
  })().catch(e=>{libraries=undefined;throw e;});
}

// photo(id) returns {width,height,blob()} for a photo that may be shown, or null.
export async function buildPDF({story,lang,paper="A4",photo,gray=false}){
  const lib=await loadLibraries(), pdf=await lib.PDFDocument.create();
  pdf.registerFontkit(globalThis.fontkit);
  const narrow=paper==="Phone", MARGIN=narrow?22:44, FOOT=narrow?48:60, MAX_PHOTO=narrow?430:300;
  const [PW,PH]=SIZES[paper]??SIZES.A4, W=PW-2*MARGIN, BOTTOM=PH-FOOT;
  const words=WORDS[lang]??WORDS.en, cover=story.cover[lang], accent=ACCENTS[story.theme.palette]??ACCENTS["warm-paper"];
  const color=hex=>lib.rgb(...[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));

  // Fonts. Latin and Cyrillic letters live in separate files.
  const fonts={};
  await Promise.all(Object.entries(FACES).map(async([face,[latin,cyrillic]])=>{
    const files=await Promise.all([latin,cyrillic].filter(Boolean).map(n=>load(`themes/sandy/pdf-fonts/${n}.ttf`,"arrayBuffer")));
    fonts[face]=files.map(bytes=>({bytes,chars:null,font:null}));
  }));
  // Parse and embed only what the story uses.
  const parsed=new Map(), drawn=new Map();
  const charsOf=f=>f.chars??=new Set(globalThis.fontkit.create(new Uint8Array(f.bytes)).characterSet);
  const embeds=[];
  function fontFor(face,ch){const cp=ch.codePointAt(0);return fonts[face].find(f=>charsOf(f).has(cp));}
  const pen=document.createElement("canvas").getContext("2d");
  const cssFont=(face,size)=>FACES[face][2].replace("1px",size+"px");
  // A word is drawn as text, or as a small picture when no bundled font has one of its characters (emoji, other alphabets).
  await Promise.all(Object.keys(FACES).map(face=>document.fonts.load(cssFont(face,16)).catch(()=>{})));
  function measure(word,style){
    const key=style.face+"|"+word;let m=parsed.get(key);
    if(!m){
      const runs=[];let known=true;
      for(const ch of word){const f=fontFor(style.face,ch);if(!f){known=false;break;}const last=runs[runs.length-1];if(last?.f===f)last.text+=ch;else runs.push({f,text:ch});}
      if(known){for(const r of runs){r.f.font??=globalThis.fontkit.create(new Uint8Array(r.f.bytes));r.width=r.f.font.layout(r.text,{liga:false,clig:false,kern:false}).glyphs.reduce((n,g)=>n+g.advanceWidth,0)/r.f.font.unitsPerEm;r.f.used=true;}m={runs,width:runs.reduce((n,r)=>n+r.width,0)};}
      else{pen.font=cssFont(style.face,100);m={picture:word,width:pen.measureText(word).width/100+.06};}
      parsed.set(key,m);
    }
    return m;
  }
  const widthOf=(word,style)=>measure(word,style).width*style.size+(style.track??0)*Array.from(word).length;
  const spaceOf=style=>widthOf(" ",style);

  // Pages. Layout runs first and queues the drawing, so page numbers and links are known at the end.
  const pages=[], jobs=[], links=[], anchors=new Map();
  let page, y, float=null;
  const newPage=()=>{page=pdf.addPage([PW,PH]);pages.push(page);y=MARGIN;float=null;};
  const fits=h=>y+h<=BOTTOM;
  const need=h=>{if(!fits(h)&&y>MARGIN)newPage();};
  newPage();
  const box=()=>float&&y<float.bottom?{x:float.side==="left"?MARGIN+float.width+GAP:MARGIN,w:W-float.width-GAP}:{x:MARGIN,w:W};
  const rule=(x1,x2,at,thickness=.6,hex=HAIRLINE,on=page)=>jobs.push(()=>on.drawLine({start:{x:x1,y:PH-at},end:{x:x2,y:PH-at},thickness,color:color(hex)}));

  function chunks(text,style,w){
    return text.split(/ +/).filter(Boolean).flatMap(word=>{
      if(widthOf(word,style)<=w)return [{text:word,space:true}];
      const parts=[];let part="";
      for(const g of graphemes(word)){if(part&&widthOf(part+g,style)>w){parts.push(part);part="";}part+=g;}
      parts.push(part);return parts.map((text,i)=>({text,space:i===parts.length-1}));
    });
  }
  function takeLine(list,from,w,style){
    let i=from,width=0;const space=spaceOf(style);
    while(i<list.length){const add=widthOf(list[i].text,style)+(i>from&&list[i-1].space?space:0);if(i>from&&width+add>w)break;width+=add;i++;}
    return {items:list.slice(from,i),width,next:i};
  }
  const styled=(text,style)=>style.upper?clean(text).toLocaleUpperCase(lang):clean(text);
  function lines(text,style,w){
    const out=[];
    for(const paragraph of styled(text,style).split("\n")){const list=chunks(paragraph,style,w);if(!list.length)continue;let i=0;while(i<list.length){const line=takeLine(list,i,w,style);out.push(line);i=line.next;}}
    return out;
  }
  const height=(text,style,w)=>text?lines(text,style,w).length*style.lead:0;
  function drawLine(line,x,top,style,on=page){
    const at=top+style.size*.98, hex=style.color??INK, space=spaceOf(style);let cursor=x;
    line.items.forEach((item,index)=>{
      const m=measure(item.text,style), start=cursor, gap=item.space&&index<line.items.length-1;
      if(m.picture)jobs.push(async()=>{
        const scale=4,pad=.3*style.size,c=document.createElement("canvas"),w=m.width*style.size,key=[style.face,style.size,hex,m.picture].join("|");
        c.width=Math.ceil((w+2*pad)*scale);c.height=Math.ceil(style.size*1.7*scale);
        const g=c.getContext("2d");g.scale(scale,scale);g.font=cssFont(style.face,style.size);g.fillStyle=hex;g.fillText(m.picture,pad,style.size*1.2);
        if(!drawn.has(key))drawn.set(key,await pdf.embedPng(c.toDataURL("image/png")));
        const image=drawn.get(key);
        on.drawImage(image,{x:start-pad,y:PH-at-(c.height/scale-style.size*1.2),width:c.width/scale,height:c.height/scale});
      });
      else jobs.push(()=>{
        let cx=start;
        for(const r of m.runs){
          if(style.track)on.pushOperators(lib.setCharacterSpacing(style.track));
          on.drawText(r.text,{x:cx,y:PH-at,size:style.size,font:r.f.embedded,color:color(hex)});
          if(style.track)on.pushOperators(lib.setCharacterSpacing(0));
          cx+=r.width*style.size+(style.track??0)*Array.from(r.text).length;
        }
        // A real space keeps words apart when someone copies or searches the text.
        if(gap)on.drawText(" ",{x:cx,y:PH-at,size:style.size,font:fontFor(style.face," ").embedded});
      });
      cursor+=widthOf(item.text,style)+(gap?space:0);
    });
    if(style.underline)rule(x,x+line.width,at+style.size*.16,.7,hex,on);
  }
  const alignedX=(line,x,w,style)=>style.align==="center"?x+(w-line.width)/2:style.align==="right"?x+w-line.width:x;
  // Text in a fixed column, on the current page.
  function block(text,style,x,top,w){let at=top;for(const line of lines(text,style,w)){drawLine(line,alignedX(line,x,w,style),at,style);at+=style.lead;}return at;}
  // Text that wraps beside a photo and carries on over pages.
  function flow(text,style){
    const paragraphs=styled(text,style).split("\n");
    paragraphs.forEach((paragraph,p)=>{
      if(!paragraph.trim()){if(p&&p<paragraphs.length-1)y+=style.lead*.5;return;}
      const list=chunks(paragraph,style,narrow?W:W/3);let i=0,first=true;
      while(i<list.length){
        if(!fits(style.lead)){
          // Finish on this page when a single line is left over.
          const b=box(), rest=takeLine(list,i,b.w,style);
          if(first||rest.next<list.length||y+style.lead>BOTTOM+style.lead)newPage();
        }
        const b=box(), line=takeLine(list,i,b.w,style);
        drawLine(line,alignedX(line,b.x,b.w,style),y,style);y+=style.lead;i=line.next;first=false;
      }
    });
  }
  const shrink=(text,style,w,min)=>{const s={...style};while(s.size>min&&(lines(text,s,w).length>1||widthOf(clean(text),s)>w)){s.size-=1;s.lead=s.size*1.12;}return s;};

  // Photos keep their shape. Each is resized for print as it is drawn, one at a time.
  const pictures=ids=>ids.map(photo).filter(p=>p&&p.width&&p.height);
  function scaled(p,w,max){const h=Math.min(max,w*p.height/p.width);return {w:h*p.width/p.height,h};}
  function drawPhoto(p,x,top,w,h,on=page){
    jobs.push(async()=>{
      const bitmap=await createImageBitmap(await p.blob());
      const px=Math.min(bitmap.width,Math.round(w*DPI/72)), c=document.createElement("canvas");
      c.width=Math.max(1,px);c.height=Math.max(1,Math.round(px*bitmap.height/bitmap.width));
      const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality="high";g.drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
      if(gray){const d=g.getImageData(0,0,c.width,c.height),a=d.data;for(let i=0;i<a.length;i+=4)a[i]=a[i+1]=a[i+2]=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];g.putImageData(d,0,0);}
      const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",.84));c.width=c.height=1;
      if(!blob)throw new Error("A photo couldn't be prepared");
      on.drawImage(await pdf.embedJpg(await blob.arrayBuffer()),{x,y:PH-top-h,width:w,height:h});
    });
  }
  const CAPTION={face:"italic",size:narrow?12:9,lead:narrow?16.5:12.5,align:"center",color:MUTED};
  function framed(p,caption,x,top,w,max){
    const s=scaled(p,w-10,max), captionH=height(caption,CAPTION,w-14), total=s.h+10+(captionH?captionH+5:0), on=page;
    jobs.push(()=>on.drawRectangle({x,y:PH-top-total,width:w,height:total,borderColor:color(HAIRLINE),borderWidth:.6}));
    drawPhoto(p,x+(w-s.w)/2,top+5,s.w,s.h);
    if(captionH)block(caption,CAPTION,x+7,top+s.h+8,w-14);
    return total;
  }
  const framedHeight=(p,caption,w,max)=>{const c=height(caption,CAPTION,w-14);return scaled(p,w-10,max).h+10+(c?c+5:0);};
  // One photo across the page, or rows of two. Photos shrink a little before they force a new page.
  function photosBelow(list,caption){
    if(!list.length)return;
    y+=8;
    if(list.length===1){
      let max=MAX_PHOTO;const full=framedHeight(list[0],caption,W,max);
      if(!fits(full)){const photoH=scaled(list[0],W-10,max).h, room=BOTTOM-y-(full-photoH);if(room>=photoH*.6)max=room;else newPage();}
      y+=framed(list[0],caption,MARGIN,y,W,max)+8;return;
    }
    const across=narrow?1:2, cell=narrow?W:(W-GAP)/2, tall=narrow?MAX_PHOTO:230;
    for(let i=0;i<list.length;i+=across){
      const row=list.slice(i,i+across), last=i+across>=list.length, captionH=last?height(caption,CAPTION,W)+8:0;
      const h=Math.max(...row.map(p=>framedHeight(p,"",cell,tall)));need(h+captionH);
      row.forEach((p,k)=>framed(p,"",row.length===1?MARGIN+(W-cell)/2:MARGIN+k*(cell+GAP),y,cell,tall));y+=h+8;
      if(last&&caption)y=block(caption,CAPTION,MARGIN,y,W)+4;
    }
  }

  const LABEL={face:"sansBold",size:narrow?10:8,lead:narrow?14:11,track:.9,upper:true,color:accent};
  const BODY={face:"serif",size:narrow?15:10.8,lead:narrow?22.5:16.2}, CONTENTS={face:"sansBold",size:narrow?13:11,lead:narrow?18:15,track:.5,upper:true};

  // Cover
  const side=narrow?120:82, plate=/[\u0400-\u052f]/.test(cover.masthead??"")?"nameplateCyrillic":"nameplate";
  const mid=narrow?W:W-2*side-24, name=cover.masthead?shrink(cover.masthead,{face:plate,size:46,lead:50,align:"center"},mid,24):null;
  const tiny={face:"sansBold",size:narrow?8:7,lead:narrow?11:9.5,track:.4,upper:true,align:"center"};
  const yearH=height(words.year,tiny,side-12)+20, editionH=height(cover.edition,tiny,side-12), nameH=name?height(cover.masthead,name,mid):0;
  if(narrow&&name){block(cover.masthead,name,MARGIN,y,mid);y+=nameH+10;}
  const topH=Math.max(50,narrow?0:nameH,yearH+12,editionH+14), start=y;
  const frame=(x,h)=>{const on=page,top=start+(topH-h)/2;jobs.push(()=>on.drawRectangle({x,y:PH-top-h,width:side,height:h,borderColor:color(INK),borderWidth:.8}));return top;};
  let at=frame(MARGIN,yearH+12)+6;at=block(words.year,tiny,MARGIN+6,at,side-12);block(String(story.year),{face:"bold",size:16,lead:20,align:"center"},MARGIN,at,side);
  if(cover.edition)block(cover.edition,tiny,PW-MARGIN-side+6,frame(PW-MARGIN-side,editionH+14)+7,side-12);
  if(name&&!narrow)block(cover.masthead,name,MARGIN+side+12,start+(topH-nameH)/2,mid);
  y=start+topH+10;rule(MARGIN,PW-MARGIN,y,1.4,INK);rule(MARGIN,PW-MARGIN,y+3,.6,INK);y+=GAP;

  const shown=story.modules.map((m,index)=>{
    const c=m.copy[lang]??{}, pics=pictures(m.photoIds), stats=m.statItems??[];
    const empty=!pics.length&&!stats.length&&!m.link&&!["label","title","body","quote","signature"].some(k=>clean(c[k]).trim());
    return empty?null:{m,c,pics,stats,index};
  }).filter(Boolean);
  const entries=shown.filter(({c})=>c.title||c.label).map(({m,c})=>{const short=clean(c.label).split("·")[0].trim()||clean(c.title);return {id:m.id,short,title:c.title&&clean(c.title)!==short?clean(c.title):""};});
  const list=entries.length>30?[]:entries, beside=!narrow&&list.length>0&&list.length<=8, columns=narrow?1:3;
  const listW=beside?150:(W-(columns-1)*GAP)/columns;
  function entry(e,n,x,top,w){
    const h={face:"bold",size:narrow?15:10.5,lead:narrow?20:14}, s={face:"sans",size:narrow?11:7.8,lead:narrow?15:10.5,color:MUTED}, on=page;
    const indent=narrow?24:16;
    block(n+".",{face:"sansBold",size:narrow?11:8,lead:14,color:accent},x,top+(narrow?3:1),indent);
    let end=block(e.short,h,x+indent,top,w-indent);if(e.title)end=block(e.title,s,x+indent,end,w-indent);
    links.push({on,rect:[x,PH-end-2,x+w,PH-top],id:e.id});rule(x,x+w,end+3);return end+7;
  }
  if(beside){
    const x=PW-MARGIN-listW;let top=block(words.contents,CONTENTS,x,y,listW)+3;
    rule(x,x+listW,top,1.4,INK);top+=6;list.forEach((e,i)=>{top=entry(e,i+1,x,top,listW);});
    const on=page, from=y;jobs.push(()=>on.drawLine({start:{x:x-GAP,y:PH-from},end:{x:x-GAP,y:PH-top},thickness:.6,color:color(HAIRLINE)}));
    float={side:"right",width:listW+GAP,bottom:top};
  }
  const splash={face:"bold",size:38,lead:41};
  if(clean(cover.byline).trim()){flow(cover.byline,{face:"script",size:narrow?18:14,lead:narrow?24:19,color:accent});y+=2;}
  if(clean(cover.title).trim())flow(cover.title,splash);
  if(clean(cover.accent).trim())flow(cover.accent,{...splash,color:accent});
  if(clean(cover.deck).trim()){y+=7;flow(cover.deck,{face:"italic",size:narrow?16:13,lead:narrow?23:19,color:MUTED});}
  if(float)y=Math.max(y,float.bottom);
  float=null;
  if(!beside&&list.length){
    y+=GAP;need(80);y=block(words.contents,CONTENTS,MARGIN,y,W)+3;rule(MARGIN,PW-MARGIN,y,1.4,INK);y+=6;
    for(let i=0;i<list.length;i+=columns){need(45);y=Math.max(...list.slice(i,i+columns).map((e,k)=>entry(e,i+k+1,MARGIN+k*(listW+GAP),y,listW)));}
  }
  photosBelow(pictures(story.coverPhotoId?[story.coverPhotoId]:[]),cover.caption);
  y+=GAP;

  // Sections
  for(const {m,c,pics,stats,index} of shown){
    const look=(index+2)%3, heading=m.kind==="section"?{face:"bold",size:24,lead:28,align:"center"}:
      look===0?{face:"sansBold",size:20,lead:24}:look===1?{face:"sansBold",size:18,lead:23,upper:true,underline:true}:{face:"bold",size:21,lead:25};
    const text=["label","title","body","quote","signature"].some(k=>clean(c[k]).trim())||stats.length||m.link;
    const floating=!narrow&&pics.length===1&&text&&["split","reverse"].includes(m.layout);
    const fw=(W-GAP)*.47, w=floating?W-fw-GAP:W;
    const head=(c.label?height(c.label,LABEL,w)+9:0)+(c.title?height(c.title,heading,w)+8:0);
    const least=GAP+head+Math.min(c.body?3*BODY.lead:0,height(c.body,BODY,w))+(!c.body&&(c.quote||stats.length)?60:0);
    let max=MAX_BESIDE, side=0;
    if(floating){
      side=framedHeight(pics[0],c.caption,fw,max);
      if(!fits(GAP+side)){const photoH=scaled(pics[0],fw-10,max).h, room=BOTTOM-y-GAP-(side-photoH);if(room>=photoH*.6&&fits(least)){max=room;side=framedHeight(pics[0],c.caption,fw,max);}}
    }
    need(Math.max(least,floating?GAP+side:0));
    rule(MARGIN,PW-MARGIN,y,1.4,INK);y+=GAP-4;anchors.set(m.id,[page,PH-y+8]);
    const top=y;
    if(floating){float={side:m.layout==="reverse"?"left":"right",width:fw,bottom:top+side+8};framed(pics[0],c.caption,m.layout==="reverse"?MARGIN:PW-MARGIN-fw,top,fw,max);}
    if(clean(c.label).trim()){flow(c.label,LABEL);const b=box();rule(b.x,b.x+b.w,y+2);y+=9;}
    if(clean(c.title).trim()){flow(c.title,heading);y+=8;}
    if(clean(c.body).trim()){flow(c.body,BODY);y+=8;}
    if(clean(c.quote).trim()){const q={face:"italic",size:16,lead:23,align:"center"};need(60);let b=box();rule(b.x,b.x+b.w,y+2);y+=9;flow(c.quote,q);b=box();rule(b.x,b.x+b.w,y+5);y+=14;}
    if(clean(c.signature).trim()){flow(c.signature,{face:"script",size:19,lead:25,color:accent});y+=4;}
    if(stats.length){
      const columns=Math.min(stats.length,narrow||floating&&box().w<W?2:4);
      for(let i=0;i<stats.length;i+=columns){
        const b=box(), cw=(b.w-(columns-1)*12)/columns, small={face:"sans",size:narrow?12:8.5,lead:narrow?16:11.5,color:MUTED}, big={face:"bold",size:20,lead:25,color:accent};
        const row=stats.slice(i,i+columns).map(s=>({value:[s.value,s.unit].filter(v=>v!=="").join(" "),label:s.label[lang]??"",note:["estimated","mixed"].includes(s.certainty)?words.approx:s.certainty==="unknown"?words.unknown:""}));
        const h=Math.max(...row.map(s=>height(s.value,big,cw)+height(s.label,small,cw)+height(s.note,small,cw)))+14;
        const before=page;need(h);const now=page===before?b:box();
        rule(now.x,now.x+now.w,y+2);
        row.forEach((s,k)=>{const x=now.x+k*(cw+12);let t=block(s.value,big,x,y+7,cw);t=block(s.label,small,x,t,cw);if(s.note)block(s.note,{...small,face:"italic"},x,t,cw);});y+=h;
      }
      y+=6;
    }
    if(m.link){
      const s={face:"sansBold",size:narrow?14:9.5,lead:narrow?20:14,color:accent,underline:true};need(s.lead);const b=box(), label=clean(c.linkLabel).trim()||words.more, on=page;
      const end=block(label,s,b.x,y,b.w);links.push({on,rect:[b.x,PH-end,b.x+b.w,PH-y],url:m.link});y=end+8;
    }
    if(floating&&float)y=Math.max(y,float.bottom);
    float=null;
    if(!floating)photosBelow(pics,c.caption);
    y+=GAP-6;
  }

  // Footers
  const footer={face:"sans",size:narrow?9:7.5,lead:12,color:MUTED}, titleText=clean(cover.masthead||[cover.title,cover.accent].filter(Boolean).join(" ")).replace(/\n/g," ").trim();
  const footText=titleText+(titleText?" · ":"")+story.year;
  pages.forEach((p,i)=>{
    rule(MARGIN,PW-MARGIN,PH-34,.5,HAIRLINE,p);
    const left=lines(footText,footer,W-60)[0], right=lines(`${i+1} / ${pages.length}`,footer,50)[0];
    drawLine(left,MARGIN,PH-29,footer,p);drawLine(right,PW-MARGIN-right.width,PH-29,footer,p);
  });

  for(const f of Object.values(fonts).flat())if(f.used)f.embedded=await pdf.embedFont(f.bytes,{features:{liga:false,clig:false}});
  for(const job of jobs)await job();
  // Hex keeps brackets and backslashes in an address from being read as PDF code.
  const address=url=>{try{return lib.PDFHexString.of(Array.from(new TextEncoder().encode(new URL(url).href),b=>b.toString(16).padStart(2,"0")).join(""));}catch{return null;}};
  for(const link of links){
    const target=link.id&&anchors.get(link.id), uri=link.url&&address(link.url);if(!target&&!uri)continue;
    const note=pdf.context.obj({Type:"Annot",Subtype:"Link",Rect:link.rect,Border:[0,0,0],...(target?{Dest:[target[0].ref,"XYZ",null,target[1],null]}:{A:{Type:"Action",S:"URI",URI:uri}})});
    link.on.node.addAnnot(pdf.context.register(note));
  }
  pdf.setTitle(footText,{showInWindowTitleBar:true});pdf.setLanguage(lang);pdf.setCreator("YearStory");pdf.setProducer("YearStory (pdf-lib)");
  return {pages:pages.length,file:new File([await pdf.save()],`family-newsletter-${story.year}${narrow?"-phone":""}.pdf`,{type:"application/pdf"})};
}
