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

function reviewRow(item,platform){
  const [key,label,max]=platform;
  const article=element('article',null,'review-row');
  article.dataset.source=key;
  const categories=Object.entries(item.details||{});
  const rating=item.score!=null?new Intl.NumberFormat('bg-BG',{maximumFractionDigits:1}).format(item.score):null;
  const copy=[item.title,item.text,item.negative].filter(Boolean).join('\n');
  const ratings=categories.map(([name,value])=>name+': '+value+'/'+max);
  const expanded=!!(categories.length||item.note||item.translation);
  const line=element(expanded?'button':'div',null,'review-line');
  if(expanded){
    line.type='button';
    line.setAttribute('aria-expanded','false');
  }
  const value=element('strong',rating??'—','review-score');
  value.setAttribute('aria-label',rating==null?'Няма индивидуална оценка':rating+' от '+max);
  if(rating==null)value.classList.add('review-score-missing');
  line.append(value);
  const main=element('span',null,'review-content');
  if(copy)main.append(element('span',item.translation||copy,'review-text'));
  else if(rating==null)main.append(element('strong',ratings.join(' · '),'review-text'));
  const meta=element('span',null,'review-meta');
  if(item.author)meta.append(element('span',item.author,'review-author'));
  const reviewDate=/^\d{4}-\d{2}-\d{2}(T|$)/.test(item.date)?item.date.slice(0,10).split('-').reverse().join('.'):item.date;
  meta.append(element('span',reviewDate||'Дата не е посочена','review-date'));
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
  if(expanded){
    const detail=element('div',null,'review-details');
    detail.hidden=true;
    if(item.translation)detail.append(element('span','Оригинал: '+copy,'review-text'));
    for(const text of ratings)detail.append(element('span',text));
    if(item.note)detail.append(element('span',item.note));
    line.onclick=()=>{
      detail.hidden=!detail.hidden;
      line.setAttribute('aria-expanded',String(!detail.hidden));
      line.querySelector('.review-arrow').textContent=detail.hidden?'›':'⌄';
    };
    article.append(detail);
  }
  return article;
}

function reviewTime(value,received){
  const stamp=Date.parse(value);
  if(Number.isFinite(stamp))return stamp;
  const match=value?.match(/^преди (?:(\d+) )?(ден|дни|седмица|седмици|месец|месеца)$/i);
  if(!match)return received;
  const days=match[2].startsWith('седмиц')?7:match[2].startsWith('месец')?30:1;
  return received-(Number(match[1])||1)*days*86400000;
}

window.openHotelReviews = async (client,owner) => {
  let selected='MLN', active='all', feeds={}, reports={}, busy=false;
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
  function markRead(){
    const feed=feeds[selected]?.[active];
    if(!feed?.reviews)return;
    const key=storageKey(selected,active);
    try{localStorage.setItem(key,JSON.stringify(ids(feed)));}catch{}
    fresh.delete(key);
  }
  function button(label,on,unread,action){
    const b=element('button',label,on?'on':'');
    b.type='button'; b.setAttribute('aria-pressed',String(on));
    if(unread){
      b.append(element('span',null,'new-dot'));
      b.setAttribute('aria-label',label+' · Нови отзиви');
    }
    b.onclick=action;
    return b;
  }
  function render(){
    const unread=(h,p)=>fresh.get(storageKey(h,p))?.size>0;
    byId('hotels').replaceChildren(...hotels.map(([h,label])=>{
      const b=button(label,h===selected,platforms.some(([p])=>unread(h,p)),()=>{
        selected=h;active='all';render();
      });
      b.dataset.value=h;return b;
    }));
    const current=feeds[selected]||{};
    const history=reports[selected]||{};
    const connected=platforms.filter(([p])=>current[p]?.reviews||current[p]?.error||history[p]?.length);
    const list=byId('platforms'), output=byId('reviewsList');
    list.replaceChildren();output.replaceChildren();
    byId('hotelName').textContent=hotels.find(([h])=>h===selected)[1];
    if(!connected.length){
      output.append(element('p',busy?'Зареждане…':'Няма свързани платформи за този хотел.','muted'));
      return;
    }
    const combined=active==='all';
    list.append(button('Всички',combined,false,()=>{active='all';render();}));
    for(const [p,label,max] of connected){
      const feed=current[p];
      const rating=feed?.score??history[p]?.find(item=>item.score!=null)?.score;
      const title=label+' · '+(rating==null?'—':score(rating)+' / '+max);
      const b=button(title,p===active,unread(selected,p),()=>{active=p;markRead();render();});
      b.dataset.platform=p;list.append(b);
    }
    const visible=connected.filter(([key])=>combined||active===key);
    const entries=[],summaries=[];
    const shown=new Set(),booked=new Map();
    for(const platform of visible){
      const [key]=platform,feed=current[key];
      for(const item of feed?.reviews||[]){
        entries.push({platform,item:{...item,date:date(item.date)},time:Date.parse(item.date)});
      }
      for(const entry of history[key]||[]){
        if(!entry.summary.startsWith(originalPrefix)){
          summaries.push({...entry,platform});
          continue;
        }
        for(const item of readOriginals(entry)){
          if(key==='booking'){
            const day=JSON.stringify([item.date.slice(0,10),item.score]);
            const name=item.author.trim().toLowerCase().replace(/^(.)\1/,'$1');
            if(entry.archive){
              const identity=JSON.stringify([item.date,item.author,item.score]);
              if(shown.has(identity))continue;
              shown.add(identity);
              if(!booked.has(day))booked.set(day,new Set());
              booked.get(day).add(name);
              entries.push({platform,item,time:Date.parse(item.date)});
              continue;
            }
            if([...booked.get(day)||[]].some(n=>n===name||n.startsWith(name+' ')||name.startsWith(n+' ')))continue;
          }
          // Keep the newest version when a later report adds the guest's rating.
          // A Booking score-only import can be followed by the full guest comment.
          const bookingKey=key==='booking'&&item.author&&item.date&&item.score!=null
            ?JSON.stringify([key,item.author,item.date,item.score]):null;
          if(bookingKey&&!item.text&&shown.has(bookingKey))continue;
          if(bookingKey)shown.add(bookingKey);
          const base=JSON.stringify([key,item.text,item.details,item.date]);
          const fingerprint=item.author?JSON.stringify([base,item.author]):base;
          if(shown.has(fingerprint))continue;
          shown.add(fingerprint);
          shown.add(base);
          entries.push({platform,item,time:reviewTime(item.date,Date.parse(item.observedAt||entry.reported_at))});
        }
      }
    }
    entries.sort((a,b)=>b.time-a.time);
    let offset=0;
    const more=element('button','Още отзиви','reviews-more');
    const appendPage=()=>{
      more.remove();
      output.append(...entries.slice(offset,offset+100).map(({item,platform})=>reviewRow(item,platform)));
      offset+=100;
      if(offset<entries.length)output.append(more);
    };
    more.type='button';more.onclick=appendPage;appendPage();
    if(!entries.length)output.append(element('p','Няма оригинални отзиви.','muted'));
    if(!summaries.length)return;
    const archive=element('details',null,'mail-reports');
    archive.append(element('summary','Справки от имейл ('+summaries.length+')'));
    output.append(archive);
    for(const item of summaries){
      const article=element('article',null,'report-item');
      const head=element('div',null,'row');
      const paragraphs=item.summary.split('\n');
      head.append(element('strong',item.platform[1]+' · '+(paragraphs.length>1?'Преразказани отзиви от имейл':'Обобщение от имейл'),'report-title'),element('time',date(item.reported_at),'report-date'));
      article.append(head,...paragraphs.map(text=>element('p',text)));
      const link=element('a','Източник','report-link');
      const host=reportPlatforms[item.platform[1].toLowerCase()][2];
      try{
        const url=new URL(item.source_url);
        if(url.protocol==='https:'&&host.test(url.hostname)&&!url.username&&!url.password){
          link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';article.append(link);
        }
      }catch{}
      archive.append(article);
    }
  }
  async function readReports(){
    const data=[];
    for(let start=0;;start+=500){
      const {data:page,error}=await client.from('hotel_review_reports').select('hotel,platform,reported_at,summary,score,source_url')
        .eq('owner_id',owner).order('reported_at',{ascending:false}).order('hotel').order('platform').range(start,start+499);
      if(error)throw error;
      data.push(...page);
      if(page.length<500)break;
    }
    const history={};
    for(const row of restoreArchives(data)){
      const group=history[row.hotel]??={};
      const items=group[row.platform]??=[];
      if(!items.some(x=>x.summary===row.summary&&x.score===row.score))items.push(row);
    }
    reports=history;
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
      const {error}=await client.from('hotel_review_reports').upsert(rows.map(row=>({...row,owner_id:owner})),{
        onConflict:'owner_id,reported_at,hotel,platform',ignoreDuplicates:true
      });
      if(error)throw error;
      const saved=await readReports();
      if(!rows.every(row=>saved.some(item=>item.hotel===row.hotel&&item.platform===row.platform&&
        Date.parse(item.reported_at)===Date.parse(row.reported_at)&&item.summary===row.summary&&item.score===row.score)))throw new Error('Провери записа на справката.');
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
      if(active)markRead();
      status.textContent=data.partial?'Непълно обновяване':data.connected?'Обновено · '+new Date().toLocaleTimeString('bg-BG',{hour:'2-digit',minute:'2-digit'}):'Няма свързани профили';
    }catch{status.textContent='Връзката с платформите не е активна.';}
    finally{
      const loaded=await reportRequest;
      if(loaded&&Object.keys(reports).length)status.textContent='Справки от имейл · '+date(Object.values(reports).flatMap(Object.values).flat().sort((a,b)=>Date.parse(b.reported_at)-Date.parse(a.reported_at))[0].reported_at);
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
