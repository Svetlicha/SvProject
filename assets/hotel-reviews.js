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

window.openHotelReviews = async (client,owner) => {
  let selected='MLN', active=null, feeds={}, reports={}, busy=false;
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
        selected=h;active=null;render();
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
    for(const [p,label,max] of connected){
      const feed=current[p];
      const rating=feed?.score??history[p]?.find(item=>item.score!=null)?.score;
      const title=label+' · '+(rating==null?'—':score(rating)+' / '+max);
      const b=button(title,p===active,unread(selected,p),()=>{active=p;markRead();render();});
      b.dataset.platform=p;list.append(b);
    }
    if(!active)return;
    for(const item of history[active]||[]){
      const article=element('article',null,'report-item');
      const head=element('div',null,'row');
      const paragraphs=item.summary.split('\n');
      head.append(element('strong',paragraphs.length>1?'Преразказани отзиви от имейл':'Обобщение от имейл','report-title'),element('time',date(item.reported_at),'report-date'));
      article.append(head,...paragraphs.map(text=>element('p',text)));
      const link=element('a','Източник','report-link');
      const host=reportPlatforms[platforms.find(([key])=>key===active)[1].toLowerCase()][2];
      try{
        const url=new URL(item.source_url);
        if(url.protocol==='https:'&&host.test(url.hostname)&&!url.username&&!url.password){
          link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';article.append(link);
        }
      }catch{}
      output.append(article);
    }
    if(!current[active])return;
    const feed=current[active];
    if(feed.error){output.append(element('p','Временно няма достъп до отзивите от тази платформа.'));return;}
    if(!feed.reviews.length&&!history[active])output.append(element('p','Няма коментари за последните 30 дни.','muted'));
    for(const item of feed.reviews){
      const article=element('article');
      const head=element('div',null,'row');
      head.append(element('strong',item.score!=null?score(item.score)+' / '+(active==='google'?5:10):'—'),element('time',date(item.date),'muted'));
      article.append(head);
      if(item.title)article.append(element('h3',item.title));
      if(item.text)article.append(element('p',item.text));
      if(item.negative)article.append(element('p',item.negative,'negative-note'));
      output.append(article);
    }
  }
  async function readReports(){
    const {data,error}=await client.from('hotel_review_reports').select('hotel,platform,reported_at,summary,score,source_url')
      .eq('owner_id',owner).order('reported_at',{ascending:false}).limit(500);
    if(error)throw error;
    const history={};
    for(const row of data){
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
      status.textContent='Проверени обобщения: '+rows.length;
      selected=rows[0].hotel;active=rows[0].platform;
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
