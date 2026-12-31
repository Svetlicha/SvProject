const hotels = [['ALG','Алгара Бийч'],['GRV','Гранд Виктория'],['STM','Свети Мина'],['AZR','Вила Азура'],['MLN','Малина']];
const platforms = [['booking','Booking.com',10],['google','Google',5],['holidaycheck','HolidayCheck',6],['tripadvisor','Tripadvisor',5]];
const byId = id => document.getElementById(id);
const score = n => new Intl.NumberFormat('bg-BG',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n);
const date = value => new Date(value).toLocaleDateString('bg-BG',{timeZone:'Europe/Sofia'});
function element(tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}

function localizeReviewDate(value){
  if(typeof value!=='string')return value;
  const text=value.trim();
  const german=text.match(/^vor\s+(\d+|ein(?:em|er|en)?)\s+(tag(?:en)?|woche[n]?|monat(?:en)?|jahr(?:en)?|stunde[n]?|minute[n]?)$/i);
  const english=text.match(/^(\d+|a|an|one)\s+(minute|hour|day|week|month|year)s?\s+ago$/i);
  const match=german||english;
  if(!match)return value;
  const n=Number(match[1])||1;
  const unit=match[2].toLowerCase();
  const units=unit.startsWith('tag')||unit==='day'?['\u0434\u0435\u043d','\u0434\u043d\u0438']:
    unit.startsWith('woch')||unit==='week'?['\u0441\u0435\u0434\u043c\u0438\u0446\u0430','\u0441\u0435\u0434\u043c\u0438\u0446\u0438']:
    unit.startsWith('monat')||unit==='month'?['\u043c\u0435\u0441\u0435\u0446','\u043c\u0435\u0441\u0435\u0446\u0430']:
    unit.startsWith('jahr')||unit==='year'?['\u0433\u043e\u0434\u0438\u043d\u0430','\u0433\u043e\u0434\u0438\u043d\u0438']:
    unit.startsWith('stund')||unit==='hour'?['\u0447\u0430\u0441','\u0447\u0430\u0441\u0430']:['\u043c\u0438\u043d\u0443\u0442\u0430','\u043c\u0438\u043d\u0443\u0442\u0438'];
  return '\u043f\u0440\u0435\u0434\u0438 '+n+' '+units[n===1?0:1];
}
function reviewDateInfo(value,received,approximate=false){
  const raw=String(value||'').trim();
  if(/^\d{4}-(0[1-9]|1[0-2])$/.test(raw))return reviewDateInfo(raw+'-15',received,true);
  const iso=raw.match(/^(\d{4}-\d{2}-\d{2})(?:T.*)?$/);
  if(iso)return {day:iso[1],approximate,time:Date.parse(raw)};
  const text=localizeReviewDate(raw).toLowerCase();
  const relative=text.match(/^преди (?:около )?(?:(\d+) )?(минута|минути|час|часа|ден|дни|седмица|седмици|месец|месеца|година|години)$/);
  if(!Number.isFinite(received)||(!relative&&text&&!['днес','вчера','today','yesterday','heute','gestern'].includes(text)))
    return {day:'',approximate:false,time:received};
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(received);
  const number=type=>Number(parts.find(p=>p.type===type).value);
  let day=new Date(Date.UTC(number('year'),number('month')-1,number('day')));
  if(relative){
    const n=Number(relative[1])||1,unit=relative[2];
    if(n>100000||unit.startsWith('годин')&&n>9999)return {day:'',approximate:false,time:received};
    if(unit.startsWith('месец')||unit.startsWith('годин')){
      day.setUTCDate(15);
      day.setUTCMonth(day.getUTCMonth()-n*(unit.startsWith('годин')?12:1));
    }else if(unit.startsWith('час')||unit.startsWith('минут')){
      return reviewDateInfo('',received-n*(unit.startsWith('час')?3600000:60000),true);
    }else day.setUTCDate(day.getUTCDate()-n*(unit.startsWith('седмиц')?7:1));
  }else if(['вчера','yesterday','gestern'].includes(text))day.setUTCDate(day.getUTCDate()-1);
  return {day:day.toISOString().slice(0,10),approximate:!!relative||!text||approximate,time:day.getTime()};
}
function reviewRow(item,platform,isNew,onRead,published){
  const [key,label,max]=platform;
  const article=element('article',null,'review-row');
  article.dataset.source=key;
  const categories=Object.entries(item.details||{});
  const rating=item.score!=null?new Intl.NumberFormat('bg-BG',{maximumFractionDigits:1}).format(item.score):null;
  const copy=[item.title,item.text,item.negative].filter(Boolean).join('\n');
  const ratings=categories.map(([name,value])=>name+': '+value+'/'+max);
  const expanded=!!(categories.length||item.note||item.translation||isNew);
  const line=element(expanded||copy?'button':'div',null,'review-line');
  if(expanded||copy){
    line.type='button';
    line.setAttribute('aria-expanded','false');
    line.disabled=!expanded;
  }
  const value=element('strong',rating??'—','review-score');
  value.setAttribute('aria-label',rating==null?'Няма индивидуална оценка':rating+' от '+max);
  if(rating==null)value.classList.add('review-score-missing');
  const marks=element('span',null,'review-marks');
  marks.append(value);
  const badge=isNew?element('span','Ново','review-new'):null;
  if(badge)marks.append(badge);
  line.append(marks);
  const main=element('span',null,'review-content');
  if(copy){
    main.append(element('span',item.translation||copy,'review-text review-preview'));
    main.append(element('span','Покажи още','review-toggle'));
  }
  else if(rating==null)main.append(element('strong',ratings.join(' · '),'review-text'));
  const meta=element('span',null,'review-meta');
  if(item.author)meta.append(element('span',item.author,'review-author'));
  const reviewDate=published.day?published.day.split('-').reverse().join('.'):item.date;
  const dateLabel=element('span',(published.approximate?'≈ ':'')+(reviewDate||'Дата не е посочена'),'review-date');
  if(published.approximate)dateLabel.title='Приблизителна дата'+(item.date?' · '+localizeReviewDate(item.date):'');
  meta.append(dateLabel);
  main.append(meta);
  line.append(main);
  const brand=element('span',null,'review-brand');
  if(key==='booking'||key==='google'){
    const image=element('img');
    image.src='assets/'+key+'-wordmark.svg';
    image.alt=label;
    brand.append(image);
  }else brand.textContent=label;
  line.append(brand);
  if(expanded)line.append(element('span','›','review-arrow'));
  article.append(line);
  if(expanded||copy){
    const detail=element('div',null,'review-details');
    detail.hidden=true;
    if(item.translation)detail.append(element('span','Оригинал: '+copy,'review-text'));
    for(const text of ratings)detail.append(element('span',text));
    if(item.note)detail.append(element('span',item.note));
    if(!detail.childNodes.length&&expanded)detail.append(element('span',label+' · '+(rating??'—')+' / '+max));
    line.onclick=()=>{
      detail.hidden=!detail.hidden;
      line.setAttribute('aria-expanded',String(!detail.hidden));
      const arrow=line.querySelector('.review-arrow');
      if(arrow)arrow.textContent=detail.hidden?'›':'⌄';
      const toggle=line.querySelector('.review-toggle');
      if(toggle)toggle.textContent=detail.hidden?'Покажи още':'Покажи по-малко';
      if(!detail.hidden&&isNew){
        isNew=false;
        badge.remove();
        onRead();
      }
    };
    if(expanded)article.append(detail);
  }
  return article;
}


window.openHotelReviews = async (client,owner) => {
  let selected='MLN', active='all', feeds={}, reports={}, busy=false;
  const inbox=reviewInbox(owner),markAll=byId('markReviewsRead');
  const compact=matchMedia('(max-width: 720px)');
  const previews=new ResizeObserver(entries=>{
    for(const {target} of entries){
      const line=target.closest('.review-line');
      if(!line)continue;
      if(compact.matches&&line.getAttribute('aria-expanded')==='true')continue;
      const long=compact.matches&&target.scrollHeight>target.clientHeight+1;
      line.classList.toggle('has-preview',long);
      if(!line.querySelector('.review-arrow'))line.disabled=!long;
    }
  });
  compact.addEventListener('change',()=>{
    for(const line of document.querySelectorAll('.review-line.has-preview[aria-expanded=true]'))line.click();
    for(const text of document.querySelectorAll('.review-preview')){previews.unobserve(text);previews.observe(text);}
  });
  let imported=[];
  function updateUnread(){
    const pending=imported.filter(inbox.unread);
    const count=pending.length+[...fresh.values()].reduce((sum,ids)=>sum+ids.size,0);
    markAll.disabled=!count;
    markAll.textContent='Маркирай всички като прочетени'+(count?' ('+count+')':'');
    for(const button of document.querySelectorAll('#hotels button,#platforms button')){
      const hotel=button.dataset.value||selected,platform=button.dataset.platform;
      const hasNew=pending.some(e=>e.hotel===hotel&&(!platform||platform===e.key))||
        platforms.some(([p])=>(!platform||platform===p)&&fresh.get(storageKey(hotel,p))?.size);
      button.querySelector('.new-dot')?.remove();
      if(hasNew)button.append(element('span',null,'new-dot'));
      button.setAttribute('aria-label',button.textContent+(hasNew?' · Нови отзиви':''));
    }
  }
  markAll.onclick=()=>{
    inbox.mark(imported.filter(inbox.unread).map(e=>e.id));
    for(const [h,groups] of Object.entries(feeds))for(const [p,feed] of Object.entries(groups)){
      if(feed.reviews)markRead(h,p);
    }
    render();
  };
  window.addEventListener('storage',event=>{
    if(event.key===inbox.storageKey){inbox.sync();render();}
  });
  const fresh=new Map();
  const storageKey=(h,p)=>'sv-reviews-v1:'+owner+':'+h+':'+p;
  const ids=feed=>feed.reviews.map(r=>r.id);
  function track(h,p,feed){
    const key=storageKey(h,p);
    let known;
    try{known=JSON.parse(localStorage.getItem(key));}catch{}
    if(!Array.isArray(known)){
      known=ids(feed);
      try{localStorage.setItem(key,JSON.stringify(known));}catch{}
    }
    fresh.set(key,new Set(ids(feed).filter(id=>!known.includes(id))));
  }
  function markRead(h,p,id){
    const feed=feeds[h]?.[p];
    if(!feed?.reviews)return;
    const key=storageKey(h,p);
    if(id==null)fresh.delete(key);
    else fresh.get(key)?.delete(id);
    try{localStorage.setItem(key,JSON.stringify(ids(feed).filter(value=>!fresh.get(key)?.has(value))));}catch{}
  }
  function button(label,on,action){
    const b=element('button',label,on?'on':'');
    b.type='button'; b.setAttribute('aria-pressed',String(on));
    b.onclick=action;
    return b;
  }
  function render(){
    byId('hotels').replaceChildren(...hotels.map(([h,label])=>{
      const b=button(label,h===selected,()=>{
        selected=h;active='all';render();
      });
      b.dataset.value=h;return b;
    }));
    const current=feeds[selected]||{};
    const history=reports[selected]||{};
    const connected=platforms.filter(([p])=>current[p]?.reviews||current[p]?.error||history[p]?.length);
    const list=byId('platforms'), output=byId('reviewsList');
    previews.disconnect();
    list.replaceChildren();output.replaceChildren();
    byId('hotelName').textContent=hotels.find(([h])=>h===selected)[1];
    if(!connected.length){
      updateUnread();
      output.append(element('p',busy?'Зареждане…':'Няма свързани платформи за този хотел.','muted'));
      return;
    }
    const combined=active==='all';
    list.append(button('Всички',combined,()=>{active='all';render();}));
    for(const [p,label,max] of connected){
      const feed=current[p];
      const rating=feed?.score??history[p]?.find(item=>item.score!=null)?.score;
      const title=label+' · '+(rating==null?'—':score(rating)+' / '+max);
      const b=button(title,p===active,()=>{active=p;render();});
      b.dataset.platform=p;list.append(b);
    }
    updateUnread();
    const visible=connected.filter(([key])=>combined||active===key);
    const entries=[];
    for(const platform of visible){
      const [key]=platform,feed=current[key];
      for(const item of feed?.reviews||[]){
        const published=reviewDateInfo(item.date,Date.parse(item.date));
        entries.push({platform,item,published,time:published.time,
          live:fresh.get(storageKey(selected,key))?.has(item.id)});
      }
      for(const entry of imported){
        if(entry.hotel!==selected||entry.key!==key)continue;
        const published=reviewDateInfo(entry.item.date,entry.received,entry.item.approximate);
        entries.push({...entry,platform,published,time:published.time});
      }
    }
    entries.sort((a,b)=>b.time-a.time);
    let offset=0;
    const more=element('button','Още отзиви','reviews-more');
    const appendPage=()=>{
      more.remove();
      const rows=entries.slice(offset,offset+100).map(entry=>reviewRow(entry.item,entry.platform,entry.live||inbox.unread(entry),()=>{
        if(entry.live)markRead(selected,entry.platform[0],entry.item.id);
        else inbox.mark([entry.id]);
        updateUnread();
      },entry.published));
      output.append(...rows);
      for(const row of rows){
        const text=row.querySelector('.review-preview');
        if(text)previews.observe(text);
      }
      offset+=100;
      if(offset<entries.length)output.append(more);
    };
    more.type='button';more.onclick=appendPage;appendPage();
    if(!entries.length)output.append(element('p','Няма оригинални отзиви.','muted'));
  }
  async function readReports(){
    const {history,data}=await loadReviewReports(client,owner);
    reports=history;
    inbox.sync();
    imported=inbox.collect(history);
    return data;
  }
  const input=byId('reportFile'),importButton=byId('importReviews');
  importButton.onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file||busy)return;
    busy=true;importButton.disabled=true;byId('refreshReviews').disabled=true;
    const status=byId('reviewsStatus');
    status.textContent='Импортирам…';
    try{
      const rows=parseReviewReport(JSON.parse(await file.text()));
      const keyOf=row=>JSON.stringify([row.hotel,row.platform,Date.parse(row.reported_at)]);
      const matches=(a,b)=>a?.summary===b.summary&&a.score===b.score&&a.source_url===b.source_url;
      if(rows.some(row=>row.summary.startsWith(originalPartPrefix))){
        // A conflicting timestamp must not leave a partially inserted group.
        const existing=new Map((await readReports()).map(row=>[keyOf(row),row]));
        if(rows.some(row=>existing.has(keyOf(row))&&!matches(existing.get(keyOf(row)),row)))
          throw new Error('Има друга справка със същия час. Използвай различен час на импорта.');
      }
      const {error}=await client.from('hotel_review_reports').upsert(rows.map(row=>({...row,owner_id:owner})),{
        onConflict:'owner_id,reported_at,hotel,platform',ignoreDuplicates:true
      });
      if(error)throw error;
      const saved=new Map((await readReports()).map(row=>[keyOf(row),row]));
      if(!rows.every(row=>matches(saved.get(keyOf(row)),row)))throw new Error('Провери записа на справката.');
      const originals=restoreArchives(rows).flatMap(readOriginals);
      status.textContent=originals.length?'Проверени отзиви: '+originals.length:'Проверени обобщения: '+rows.length;
      selected=rows[0].hotel;active='all';
    }catch(error){
      status.textContent=error.code==='PGRST205'?'Таблицата за справки още не е активна.':error instanceof SyntaxError?'Невалиден JSON файл.':error instanceof Error?error.message:'Неуспешен импорт.';
    }finally{
      input.value='';busy=false;importButton.disabled=false;byId('refreshReviews').disabled=false;render();
    }
  };
  async function refresh(){
    if(busy||document.hidden)return;
    busy=true;byId('refreshReviews').disabled=true;
    const status=byId('reviewsStatus');
    importButton.disabled=true;
    status.textContent='Проверявам…';
    const reportRequest=readReports().then(()=>true,()=>false);
    try{
      const {data,error}=await client.functions.invoke('hotel-reviews',{method:'GET'});
      if(error||!data?.hotels)throw new Error();
      const next=data.hotels;
      for(const [h] of hotels)for(const [p] of platforms){
        const feed=next[h]?.[p];
        if(feed?.reviews)track(h,p,feed);
        else if(feed?.error&&feeds[h]?.[p]?.reviews)next[h][p]=feeds[h][p];
      }
      feeds=next;
      status.textContent=data.partial?'Непълно обновяване':data.connected?'Обновено · '+new Date().toLocaleTimeString('bg-BG',{hour:'2-digit',minute:'2-digit'}):'Няма свързани профили';
    }catch{status.textContent='Връзката с платформите не е активна.';}
    finally{
      const loaded=await reportRequest;
      if(!loaded)status.textContent='Неуспешно зареждане на запазените отзиви.';
      else if(Object.keys(reports).length)status.textContent='Заредени отзиви';
      busy=false;importButton.disabled=false;byId('refreshReviews').disabled=false;render();
    }
  }
  byId('refreshReviews').onclick=refresh;
  if(document.referrer.endsWith('/mobile.html'))byId('backLink').href='mobile.html';
  render();
  refresh();
  setInterval(refresh,300000);
  document.addEventListener('visibilitychange',refresh);
};
