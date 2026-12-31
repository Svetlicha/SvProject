// Midnight on 31 December 2026 in Sofia. Only imports, not stay/review dates, count.
const unreadSince=Date.parse('2026-12-30T22:00:00Z');

async function loadReviewReports(client,owner){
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
    // Keep the first import time even when a later batch repeats the same reviews.
    if(row.summary.startsWith(originalPrefix)||!items.some(x=>x.summary===row.summary&&x.score===row.score))items.push(row);
  }
  return {history,data};
}

function reviewInbox(owner){
  const storageKey='sv-review-read-v1:'+owner;
  let read=new Set();
  function sync(){
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(Array.isArray(saved))read=new Set(saved);
    }catch{}
  }
  sync();
  function mark(ids){
    sync();
    for(const id of ids)read.add(id);
    try{localStorage.setItem(storageKey,JSON.stringify([...read]));}catch{}
  }
  function collect(history){
    const result=[];
    for(const [hotel,platforms] of Object.entries(history)){
      for(const [key,reports] of Object.entries(platforms)){
        const shown=new Set(),booked=new Map(),first=new Map();
        for(const entry of [...reports].reverse()){
          if(!entry.summary.startsWith(originalPrefix))continue;
          const items=readOriginals(entry);
          items.forEach((item,index)=>{
            const identity=JSON.stringify([item.date,item.author,item.score,item.text]);
            if(!first.has(identity))first.set(identity,Date.parse(entry.reported_at)>=unreadSince
              ?[hotel,key,entry.reported_at,index].join(':'):null);
          });
        }
        for(const entry of reports){
          if(!entry.summary.startsWith(originalPrefix))continue;
          for(const item of readOriginals(entry)){
            const id=first.get(JSON.stringify([item.date,item.author,item.score,item.text]));
            const record={hotel,key,item,id,received:Date.parse(item.observedAt||entry.reported_at)};
            if(key==='booking'){
              const day=JSON.stringify([item.date.slice(0,10),item.score]);
              const name=item.author.trim().toLowerCase().replace(/^(.)\1/,'$1');
              if(entry.archive){
                const identity=JSON.stringify([item.date,item.author,item.score]);
                if(shown.has(identity))continue;
                shown.add(identity);
                if(!booked.has(day))booked.set(day,new Set());
                booked.get(day).add(name);
                result.push(record);
                continue;
              }
              if([...booked.get(day)||[]].some(n=>n===name||n.startsWith(name+' ')||name.startsWith(n+' ')))continue;
            }
            const bookingKey=key==='booking'&&item.author&&item.date&&item.score!=null
              ?JSON.stringify([key,item.author,item.date,item.score]):null;
            if(bookingKey&&!item.text&&shown.has(bookingKey))continue;
            if(bookingKey)shown.add(bookingKey);
            const base=JSON.stringify([key,item.text,item.details,item.date]);
            const fingerprint=item.author?JSON.stringify([base,item.author]):base;
            if(shown.has(fingerprint))continue;
            shown.add(fingerprint);
            shown.add(base);
            result.push(record);
          }
        }
      }
    }
    return result;
  }
  return {storageKey,sync,mark,collect,unread:entry=>!!entry.id&&!read.has(entry.id)};
}

window.startReviewCounter=(client,owner)=>{
  const link=document.querySelector('.reviews-link');
  if(!link)return;
  const badge=link.querySelector('.review-count');
  const inbox=reviewInbox(owner);
  let entries=[],last='',busy=false;
  function paint(){
    inbox.sync();
    const count=entries.filter(inbox.unread).length;
    badge.textContent=count||'';
    badge.hidden=!count;
    link.classList.toggle('has-unread',count>0);
    link.title=count?'Непрочетени отзиви: '+count:'Отзиви';
    link.setAttribute('aria-label',link.title);
  }
  async function check(){
    if(document.hidden||busy)return;
    busy=true;
    try{
      const {data,error}=await client.from('hotel_review_reports').select('reported_at')
        .eq('owner_id',owner).gte('reported_at',new Date(unreadSince).toISOString())
        .order('reported_at',{ascending:false}).limit(1);
      if(error)throw error;
      const latest=data[0]?.reported_at||'';
      if(latest!==last){
        entries=latest?inbox.collect((await loadReviewReports(client,owner)).history):[];
        last=latest;
      }
      paint();
    }catch{ /* Keep the last verified count until the next check. */ }
    finally{busy=false;}
  }
  window.addEventListener('storage',event=>{if(event.key===inbox.storageKey)paint();});
  document.addEventListener('visibilitychange',check);
  window.addEventListener('pageshow',check);
  setInterval(check,30000);
  check();
};
