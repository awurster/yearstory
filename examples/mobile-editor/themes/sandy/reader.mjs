// Sandy newspaper presentation adapter. Story content stays in canonical JSON;
// only textContent and validated, stable internal anchors are used here.
const words = {
  en:{inside:'In this issue',contents:'Read today',year:'Annual edition',section:'Story'},
  es:{inside:'En esta edición',contents:'En este número',year:'Edición anual',section:'Historia'},
  de:{inside:'In dieser Ausgabe',contents:'Heute lesen',year:'Jahresausgabe',section:'Geschichte'},
  uk:{inside:'У цьому випуску',contents:'Читайте сьогодні',year:'Річний випуск',section:'Історія'}
};
const label = (m,lang) => (m.copy[lang].label||'').split('·')[0].trim() || m.copy[lang].title;
const create = (tag, cls, content) => {const e=document.createElement(tag);e.className=cls;if(content!==undefined)e.textContent=content;return e;};
const anchor = id=>`story-${id}`;
export function articleId(id){return anchor(id);}
export function masthead(cover,story,lang,edit){
  const w=words[lang]??words.en,c=story.cover[lang];
  const nameplate=create('div','sn-masthead');
  const year=create('div','sn-issue');year.append(create('small','',w.year),create('strong','',String(story.year)));
  nameplate.append(year);edit(nameplate,'div','masthead',c,'masthead','Newspaper name');
  const edition=create('div','sn-issue sn-edition');edit(edition,'div','edition',c,'edition','Place and date');nameplate.append(edition);
  cover.append(nameplate);
}
export function updateContents(root,story,lang){
  const nav=root.querySelector('.sn-contents'),ticker=root.querySelector('.sn-ticker');if(!nav||!ticker)return;
  const w=words[lang]??words.en;nav.replaceChildren();ticker.replaceChildren();
  nav.setAttribute("aria-label",w.contents);ticker.setAttribute("aria-label",w.inside);
  const modules=story.modules.filter(m=>m.copy[lang].title||m.copy[lang].label);
  if(!modules.length){nav.hidden=ticker.hidden=true;return;}nav.hidden=ticker.hidden=false;
  const heading=create('h2','sn-contents-heading',w.contents),list=create('ol','sn-contents-list');nav.append(heading,list);
  ticker.append(create('strong','',w.inside));
  for(const m of modules){
    const title=m.copy[lang].title||label(m,lang)||w.section, short=label(m,lang)||w.section;
    const a=create('a','sn-ticker-link',short);a.href=`#${anchor(m.id)}`;ticker.append(a);
    const li=create('li','');const link=create('a','',short);link.href=`#${anchor(m.id)}`;
    if(title!==short)link.append(create('small','',title));li.append(link);list.append(li);
  }
}
export function newspaperNavigation(cover,hero){
  const ticker=create('nav','sn-ticker');ticker.setAttribute('aria-label','Issue headlines');
  cover.prepend(ticker);
  const contents=create('nav','sn-contents');contents.setAttribute('aria-label','Table of contents');hero.append(contents);
}
