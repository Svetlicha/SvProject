const hotels = [['ALG','Алгара Бийч'],['GRV','Гранд Виктория'],['STM','Свети Мина'],['AZR','Вила Азура'],['MLN','Малина']];
const platforms = [['booking','Booking.com',10],['google','Google',5]];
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
  let selected='MLN', active=null, feeds={}, busy=false;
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
    const connected=platforms.filter(([p])=>current[p]?.reviews||current[p]?.error);
    const list=byId('platforms'), output=byId('reviewsList');
    list.replaceChildren();output.replaceChildren();
    byId('hotelName').textContent=hotels.find(([h])=>h===selected)[1];
    if(!connected.length){
      output.append(element('p',busy?'Зареждане…':'Няма свързани платформи за този хотел.','muted'));
      return;
    }
    for(const [p,label,max] of connected){
      const feed=current[p];
      const title=label+' · '+(feed.score==null?'—':score(feed.score)+' / '+max);
      const b=button(title,p===active,unread(selected,p),()=>{active=p;markRead();render();});
      b.dataset.platform=p;list.append(b);
    }
    if(!active||!current[active])return;
    const feed=current[active];
    if(feed.error){output.append(element('p','Временно няма достъп до отзивите от тази платформа.'));return;}
    if(!feed.reviews.length)output.append(element('p','Няма коментари за последните 30 дни.','muted'));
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
  async function refresh(){
    if(busy||document.hidden)return;
    busy=true;byId('refreshReviews').disabled=true;
    const status=byId('reviewsStatus');
    status.textContent='Проверявам…';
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
    finally{busy=false;byId('refreshReviews').disabled=false;render();}
  }
  byId('refreshReviews').onclick=refresh;
  if(document.referrer.endsWith('/mobile.html'))byId('backLink').href='mobile.html';
  render();
  refresh();
  setInterval(refresh,300000);
  document.addEventListener('visibilitychange',refresh);
};
