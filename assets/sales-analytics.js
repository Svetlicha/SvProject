"use strict";
const DB=JSON.parse(document.getElementById('data').textContent).hotels, HOTEL_LABELS={ALG:'Effect Algara Beach Resort',GRV:'Effect Grand Victoria Hotel',STM:'Effect Saint Mina',AZR:'Boutique Villa Azura','MLN-S':'Effect Malina Residence · Лято','MLN-W':'Effect Malina Residence · Зима'}, HOTEL_BUTTONS=[['ALG','Алгара Бийч'],['GRV','Гранд Виктория'],['STM','Св. Мина'],['AZR','Вила Азура'],['MLN-S','Малина · Лято'],['MLN-W','Малина · Зима']];let hotel='ALG',D=DB[hotel].snapshots,dates=Object.keys(D).sort(),months=[4,5,6,7,8,9,10];const names={1:'Януари',2:'Февруари',3:'Март',4:'Април',5:'Май',6:'Юни',7:'Юли',8:'Август',9:'Септември',10:'Октомври',11:'Ноември',12:'Декември'};
const $=id=>document.getElementById(id), E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), num=x=>x==null?'—':new Intl.NumberFormat('bg-BG',{maximumFractionDigits:0}).format(x), money=x=>x==null?'—':num(x)+' €', adr=x=>x==null?'—':new Intl.NumberFormat('bg-BG',{minimumFractionDigits:2,maximumFractionDigits:2}).format(x)+' €', dateFmt=x=>x?x.split('-').reverse().join('.'):'—', day=x=>new Date(x+'T12:00:00Z'), iso=x=>x.toISOString().slice(0,10), add=(x,n)=>iso(new Date(day(x).getTime()+n*86400000)), diff=(a,b)=>a==null||b==null?null:a-b, sign=(x,f=num)=>x==null?'—':(x>0?'+':'')+f(x), cls=x=>x==null||!x?'neutral':x>0?'pos':'neg', pct=(a,b)=>a==null||b==null||!b?'—':((a-b)>0?'+':'')+((a-b)/b*100).toFixed(1)+'%', share=(a,b)=>a==null||!b?'—':(a/b*100).toFixed(1)+'%', sum=x=>x.some(v=>v==null)?null:x.reduce((a,b)=>a+b,0), delta=(a,b,f=num)=>'<span class="'+cls(diff(a,b))+'">'+E(sign(diff(a,b),f))+'</span>';
let ALL_PARTNERS=[...new Set(Object.values(D).flatMap(a=>Object.keys(a.partner)))].filter(g=>g!=='Grand Total').sort();
const roomCounts={ALG:155,STM:17,AZR:4,'MLN-S':16,'MLN-W':16};
const grandVictoriaRooms={2026:249,2027:254};
const roomCount=d=>!d?null:hotel==='GRV'?(grandVictoriaRooms[D[d].season]??null):roomCounts[hotel];
const inBGN=d=>d && d<'2026-01-01' && D[d].source==='XLS';
const S={date:dates.at(-1),season:2027,month:'all',compare:'yoy',metric:0,tab:'overview',channel:'all',sort:'desc',search:'',dp:'all',dr:'all',group:false,cal:null,drill:null};
const tabs=[['overview','Общ преглед'],['partners','ТО и канали'],['rooms','Типове стаи'],['segments','Royal / Standard'],['daily','Дневна разбивка'],['history','История']], metricLabels=['Нощувки','Човеконощувки','Нетен приход','ADR'], mf=x=>S.metric===2?money(x):S.metric===3?adr(x):num(x);
const available=(s=S.season)=>dates.filter(d=>D[d].season===s), current=()=>D[S.date], previous=()=>available().filter(d=>d<S.date).at(-1)||null, matchingDate=(season,target)=>{
  const distance=d=>Math.abs(day(d)-day(target))/86400000;
  const closest=available(season).sort((a,b)=>distance(a)-distance(b))[0];
  return closest&&distance(closest)<=3?closest:null;
}, prior=()=>matchingDate(S.season-1,add(S.date,-364)), comp=()=>S.compare==='week'?previous():S.compare==='yoy'?prior():null;
function v(d,dim,g,m=S.month,i=S.metric){if(!d)return null;let a=D[d],o=dim==='monthly'?a.monthly:a[dim]?.[g];if(!o){if(dim==='partner'&&g!=='Grand Total'&&i===0&&((a.source==='XLS'&&a.partner?.['Grand Total']&&!a.emailPartners)||(m==='all'&&completePartners(a))))return 0;return a.source==='XLS'&&dim==='partner'&&a.partner?.['Grand Total']&&!a.emailPartners&&i!==3?0:null;}if(o[m]){
  const value=o[m][i]??null;
  return value!=null && (i===2||i===3) && inBGN(d) ? value/1.95583 : value;
}return a.source==='XLS'&&!a.emailPartners&&i!==3?0:null}
function completePartners(a){const rows=Object.entries(a.partner).filter(([g])=>g!=='Grand Total');return rows.length>0&&rows.every(([g,o])=>o.all?.[0]!=null)&&Math.abs(rows.reduce((n,[g,o])=>n+o.all[0],0)-(a.monthly.all?.[0]??-1))<0.01}
const prevOf=d=>{if(!d)return null;let p=previous();if(!p)return null;let gap=Math.round((day(S.date)-day(p))/86400000),candidate=add(d,-gap);return D[candidate]?.season===D[d].season?candidate:null};
const total=(d,m=S.month,i=0)=>v(d,'monthly','Grand Total',m,i), occFor=(d,m)=>d&&D[d].emailRN?.[m]===total(d,m)?D[d].occ?.[m]??null:null, occ=m=>occFor(S.date,m), ch=g=>['WEBSITE','INDIVIDUAL','INDIVIDUAL SP'].includes(g)?'direct':g==='BOOKING.COM'?'booking':['AIRBNB','EXPEDIA','AGODA','HOTELS.COM','HOTELBEDS'].includes(g)?'ota':['COMPLIMENTARY','OWNERS','GROUPS'].includes(g)?'other':'to', display=g=>g==='BRAND'?'Royal · BRAND':g==='Location (LAG)'?'Standard · Location':g;

function actualWindow(d){if(!d)return null;let a=D[d],raw=a.dailyCoverage;if(raw)return raw;let other=available(a.season).slice().reverse().find(x=>D[x].dailyCoverage);return other?D[other].dailyCoverage:null}
function capacity(d,m){const count=roomCount(d);if(!count)return null;let win=actualWindow(d),a=D[d];if(!win)return null;let from=day(win[0]),to=day(win[1]);if(hotel==='ALG'&&a.season===2026&&from>day('2026-04-27'))from=day('2026-04-27');if(m!=='all'){let mn=Number(m),year=hotel==='MLN-W'&&mn>=11?a.season-1:a.season;from=new Date(Math.max(+from,Date.UTC(year,mn-1,1,12)));to=new Date(Math.min(+to,Date.UTC(year,mn,0,12)))}let days=Math.max(0,Math.round((to-from)/86400000)+1),rn=total(d,m);return days&&rn!=null?{days,rooms:days*count,occ:rn/(days*count)*100,from:iso(from),to:iso(to)}:null}
function occText(x){return x==null?'—':x+'%'}
function capText(x){return x?x.occ.toFixed(1)+'%':'—'}

function buttons(id,a,sel,fn){$(id).replaceChildren(...a.map(([v,t])=>{let b=document.createElement('button');b.textContent=t;b.dataset.value=String(v);b.className=v===sel?'on':'';b.setAttribute('aria-pressed',String(v===sel));b.onclick=()=>fn(v);return b}))}
function seasonResult(){
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Sofia'});
  const seasons=[...new Set(dates.map(d=>D[d].season))].sort((a,b)=>b-a);
  for(const season of seasons){
    const reports=available(season);
    const end=reports.map(d=>D[d].dailyCoverage?.[1]).filter(Boolean).sort().at(-1);
    if(!end||end>=today)continue;
    const date=reports.filter(d=>d<=today && D[d].source==='XLS' && total(d,'all')!=null).at(-1);
    if(date)return {date,end};
  }
  return null;
}
function seasonControls(){
  const result=seasonResult(),button=$('seasonEnd'),summary=$('seasonSummary');
  const active=!!result&&S.result&&S.date===result.date&&S.month==='all';
  button.disabled=!result;
  button.title=active?'Върни предишната справка':result?'Сезон '+D[result.date].season+' · '+dateFmt(result.date):'Няма приключил отчетен период';
  button.setAttribute('aria-pressed',String(!!active));
  button.onclick=()=>{
    if(!result)return;
    if(active){
      const previousView=S.result;
      Object.assign(S,previousView);
      choose(previousView.date);
      return;
    }
    const previousView={date:S.date,month:S.month,tab:S.tab,compare:S.compare};
    S.month='all';S.tab='overview';S.compare='none';
    choose(result.date,previousView);
  };
  summary.hidden=!active;
  if(!active)return;
  const {date,end}=result;
  const status=date>end?'Справка след края на отчетния период':date===end?'Справка в последния ден на отчетния период':'Последна налична справка преди края на отчетния период';
  const data=D[date].daily;
  const realized=data?.length?sum(data.map(row=>row[5])):null;
  const booked=data?.length?sum(data.map(row=>row[4])):null;
  summary.innerHTML='<strong>Сезон '+S.season+' · '+dateFmt(date)+'</strong> · '+status+' ('+dateFmt(end)+').'+
    (realized!=null?' <span>AgentsRanking: <b>'+num(realized)+'</b> реализирани нощувки · '+num(booked)+' резервирани.</span>':'');
}
function choose(d,result=false){S.result=result;S.date=d;S.season=D[d].season;S.dp=S.dr='all';S.drill=null;closeCal();render()}
function closeCal(){$('cal').classList.remove('open');$('date').setAttribute('aria-expanded','false')}
function calendar(){let y=S.cal.getUTCFullYear(),m=S.cal.getUTCMonth(),f=new Date(Date.UTC(y,m,1)),shift=(f.getUTCDay()+6)%7,n=new Date(Date.UTC(y,m+1,0)).getUTCDate(),a=available();$('cal').innerHTML='<div class="calhead"><button id="cp">‹</button><strong>'+E(new Intl.DateTimeFormat('bg-BG',{month:'long',year:'numeric',timeZone:'UTC'}).format(f))+'</strong><button id="cn">›</button></div><div class="calgrid">'+['Пн','Вт','Ср','Чт','Пт','Сб','Нд'].map(x=>'<span>'+x+'</span>').join('')+'<span></span>'.repeat(shift)+Array.from({length:n},(_,i)=>{let d=iso(new Date(Date.UTC(y,m,i+1)));return '<button data-date="'+d+'" '+(a.includes(d)?'':'disabled')+' class="'+(S.date===d?'on':'')+'">'+(i+1)+'</button>'}).join('')+'</div><p class="note">Активни са само дати с налични справки.</p>';$('cp').onclick=()=>{S.cal=new Date(Date.UTC(y,m-1,1));calendar()};$('cn').onclick=()=>{S.cal=new Date(Date.UTC(y,m+1,1));calendar()};$('cal').querySelectorAll('[data-date]:not(:disabled)').forEach(b=>b.onclick=()=>choose(b.dataset.date))}
$('date').onclick=e=>{e.stopPropagation();if($('cal').classList.contains('open'))return closeCal();S.cal=day(S.date);calendar();$('cal').classList.add('open');$('date').setAttribute('aria-expanded','true')};document.addEventListener('click',e=>{if(!e.target.closest('.datewrap'))closeCal()});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeCal()});
function switchHotel(h){hotel=h;D=DB[h].snapshots;dates=Object.keys(D).sort();months=h==='MLN-W'?[11,12,1,2,3,4]:[4,5,6,7,8,9,10];ALL_PARTNERS=[...new Set(Object.values(D).flatMap(a=>Object.keys(a.partner)))].filter(g=>g!=='Grand Total').sort();S.month='all';S.channel='all';S.search='';$('search').value='';S.dp=S.dr='all';S.drill=null;S.tab='overview';choose(dates.at(-1))}
function controls(){buttons('hotels',HOTEL_BUTTONS,hotel,switchHotel);$('hotelName').textContent=HOTEL_LABELS[hotel];$('fileCount').textContent=DB[hotel].files+' XLS справки';$('dateCount').textContent=DB[hotel].dates+' исторически дати';let seasons=[...new Set(Object.values(D).map(a=>a.season))].sort((a,b)=>b-a);buttons('seasons',seasons.map(y=>[y,hotel==='MLN-W'?(y-1)+' / '+y:String(y)]),S.season,s=>choose(available(s).at(-1)));buttons('monthButtons',[['all','Цял сезон'],...months.map(m=>[String(m),names[m]])],S.month,m=>{S.result=false;S.month=m;render()});buttons('compareButtons',[['yoy','Минал сезон'],['week','Предишна справка'],['none','Без сравнение']],S.compare,c=>{S.compare=c;render()});buttons('metrics',[[0,'RN'],[2,'Приход €'],[3,'ADR'],[1,'GN']],S.metric,m=>{S.metric=m;render()});buttons('tabs',tabs.filter(x=>x[0]!=='segments'||hotel==='ALG'),S.tab,t=>{S.tab=t;render()});for(let [id] of tabs)$(id).classList.toggle('show',S.tab===id);let a=available(),i=a.indexOf(S.date),c=comp();$('date').textContent=dateFmt(S.date);$('prev').disabled=i===0;$('next').disabled=i===a.length-1;$('prev').onclick=()=>choose(a[i-1]);$('next').onclick=()=>choose(a[i+1]);$('latest').onclick=()=>choose(a.at(-1));$('source').textContent=current().source==='XLS'?'Clock PMS · XLS':current().source==='AgentsRanking'?'Clock PMS · AgentsRanking':'Текстова справка';$('compareDate').textContent=c?'спрямо '+dateFmt(c):S.compare==='none'?'':'Няма съпоставима дата';let p=previous(),gap=p?(day(S.date)-day(p))/86400000:null,msg=[current().warning,current().emailWarning,S.compare==='yoy'&&c&&!prevOf(c)?'Няма предходна съпоставима дата за Pickup LY; показано е тире.':null,inBGN(S.date)||inBGN(c)?'Приходите и ADR от XLS преди 01.01.2026 са преизчислени в евро по курс 1 € = 1,95583 лв.':null,current().source==='Email'?'Липсващите полета за текстова справка са отбелязани с тире.':null,gap!==null&&gap!==7?'Pickup е за '+gap+' дни, а не за 7.':null].filter(Boolean).join(' ');$('alert').hidden=!msg;$('alert').textContent=msg}
function card(l,value,foot,col){return '<div class="panel kpi" style="--a:'+col+'"><div class="muted">'+l+'</div><div class="value">'+value+'</div><div class="foot">'+foot+'</div></div>'}
function kpis(){let d=S.date,c=comp(),p=previous(),rn=total(d),cr=total(c),pu=diff(rn,total(p)),r=total(d,S.month,2),a=total(d,S.month,3),gn=total(d,S.month,1),o=occ(S.month);$('kpis').innerHTML=card('Записани нощувки',num(rn),c?delta(rn,cr)+' · '+pct(rn,cr):dateFmt(d),'#326ebb')+card('Pickup · '+(p?Math.round((day(d)-day(p))/86400000):'—')+' дни',sign(pu),p?'спрямо '+dateFmt(p)+(S.compare==='yoy'&&c&&prevOf(c)?' · LY '+sign(diff(total(c),total(prevOf(c)))):''):'Няма предходна справка','#c3a36a')+card('Нетен приход по Clock',money(r),c?delta(r,total(c,S.month,2),money):'Източник XLS','#6d9cd6')+card('ADR',adr(a),c?delta(a,total(c,S.month,3),adr):'Приход / стая-нощ','#9876bd')+card('Заетост',o==null?(S.result?capText(capacity(d,S.month)):'—'):o+'%',o==null?(capacity(d,S.month)?'По '+roomCount(d)+' стаи'+(S.result?'':': '+capText(capacity(d,S.month))):roomCount(d)?'Няма отчетен период за изчисление':'Няма потвърден капацитет'):'По имейл · '+(c&&occFor(c,S.month)!=null?'преди '+occText(occFor(c,S.month))+' · '+sign(o-occFor(c,S.month))+' п.п.':(roomCount(d)?roomCount(d)+' стаи':'По имейл')),'#78ad84')+card('Човеконощувки',num(gn),c?delta(gn,total(c,S.month,1)):'Източник XLS','#8aa5c0')}
function table(id,heads,rows){let t=$(id);t.innerHTML='<thead><tr>'+heads.map(h=>'<th>'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr'+(r.key?' tabindex="0" data-key="'+E(r.key)+'"':'')+(r.total?' class="total"':'')+'>'+r.cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join(''):'<tr><td class="empty" colspan="'+heads.length+'">Няма данни за този избор.</td></tr>')+'</tbody>';return t}
function mix(items,t){let colors=['#326ebb','#6d9cd6','#a48ac8','#d0a45f','#c885a2'];if(!t||items.some(x=>x[1]==null))return '<div class="empty">Няма пълна разбивка за този период.</div>';return '<div class="mix">'+items.map((x,i)=>'<span style="width:'+Math.max(0,x[1]/t*100)+'%;background:'+colors[i]+'"></span>').join('')+'</div>'+items.map((x,i)=>'<div class="mixrow"><i class="dot" style="background:'+colors[i]+'"></i><span>'+E(x[0])+'</span><b>'+num(x[1])+'</b><span>'+share(x[1],t)+'</span></div>').join('')}
function occupancyPanel(){
  const d=S.date,c=comp(),a=capacity(d,S.month),b=capacity(c,S.month),o=occFor(d,S.month),p=occFor(c,S.month);
  const count=roomCount(d),other=roomCount(c);
  const label=count?count+' стаи':'Няма потвърден капацитет за сезон '+S.season;
  const period=x=>x?dateFmt(x.from)+' – '+dateFmt(x.to):'—';
  const rows=[['Отчетено в имейла',occText(o),occText(p),delta(o,p)]];
  if(count||other) rows.push(
    ['Капацитет (стаи)',num(count),num(other),'—'],
    ['Изчислена заетост',capText(a),capText(b),delta(a?.occ,b?.occ,x=>x.toFixed(1))],
    ['Стая-нощи (отчетен период)',num(a?.rooms),num(b?.rooms),'—'],
    ['Период за изчисление',period(a),period(b),'—']
  );
  $('occupancyPanel').innerHTML='<div class="head"><div><h2>Заетост · '+label+'</h2><p>Записани нощувки / налични стая-нощи</p></div></div><div class="tablewrap"><table><thead><tr><th>Методика</th><th>'+dateFmt(d)+'</th><th>'+dateFmt(c)+'</th><th>Δ п.п.</th></tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
    (count||other?'<p class="note">Изчислената заетост използва отчетния диапазон, а не потвърдени дати на работа. '+(hotel==='ALG'?'За сезон 2026 се включва и 27.04. ':'')+'Заетостта по имейл е отделна.</p>':'');
}
function monthlyChart(ms,d,c){
  // Keep the older season on the left even when selected.
  let left=c,right=d;
  if(S.compare==='yoy'&&S.season===2026){
    left=d;
    right=matchingDate(2027,add(d,364));
  }
  if(S.season===2026&&!c&&S.compare!=='yoy'){left=d;right=null;}
  const series=[left,right].filter(Boolean);
  const label=x=>S.compare==='week'?dateFmt(x):String(D[x].season);
  $('chartLegend').innerHTML=series.map(x=>'<span title="'+dateFmt(x)+'"><i class="dot '+(x===left?'earlier':'later')+'"></i>'+label(x)+'</span>').join('');
  const points=ms.map(m=>[m,...series.map(x=>total(x,String(m),S.metric))]);
  const max=Math.max(1,...points.flatMap(r=>r.slice(1).map(x=>x??0)));
  $('chartTitle').textContent=metricLabels[S.metric]+' по месеци';
  $('chart').innerHTML=points.map(([m,...values])=>'<div class="barcol"><div class="barzone">'+values.map((value,i)=>{
    const x=series[i],title=label(x)+' · '+dateFmt(x)+' · '+mf(value);
    return '<div class="bar '+(x===left?'earlier':'later')+'" title="'+E(title)+'" style="height:'+((value??0)/max*85)+'%">'+(value?'<span>'+E(mf(value))+'</span>':'')+'</div>';
  }).join('')+'</div><div class="barlabel">'+names[m]+'</div></div>').join('');
}
function overview(){occupancyPanel();let d=S.date,c=comp(),p=previous(),ms=S.month==='all'?months:[Number(S.month)];monthlyChart(ms,d,c);let gs=Object.keys(current().partner).filter(g=>g!=='Grand Total');$('mix').innerHTML=mix([['Директни','direct'],['Booking.com','booking'],['ТО / пазари','to'],['Други OTA','ota'],['Други','other']].map(([n,k])=>[n,sum(gs.filter(g=>ch(g)===k).map(g=>v(d,'partner',g,S.month,0)))]),total(d));table('monthTable',['Месец','RN','Сравнение RN','Δ RN','Δ %','Pickup RN','Pickup LY','Приход','ADR','Заетост отчет','Сравнение заетост',...(roomCount(d)||roomCount(c)?['Изчислена заетост','Сравнение (изчислена)']:[])],[...ms.map(String),...(S.month==='all'?['all']:[])].map(m=>{let a=total(d,m),b=total(c,m),o=occ(m);return {total:m==='all',cells:[m==='all'?'Общо':names[m],num(a),num(b),delta(a,b),'<span class="'+cls(diff(a,b))+'">'+pct(a,b)+'</span>',delta(a,total(p,m)),S.compare==='yoy'&&c?sign(diff(total(c,m),total(prevOf(c),m))):'—',money(total(d,m,2)),adr(total(d,m,3)),occText(o),occText(occFor(c,m)),...(roomCount(d)||roomCount(c)?[capText(capacity(d,m)),capText(capacity(c,m))]:[])]}}));requestAnimationFrame(trend)}
function trend(){let c=$('trend'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;let px=devicePixelRatio||1;c.width=w*px;c.height=h*px;let ctx=c.getContext('2d');ctx.scale(px,px);let a=available(),lo=+day(a[0]),hi=+day(a.at(-1));if(hi===lo)hi+=86400000;let now=a.map(d=>[d,total(d)]).filter(x=>x[1]!=null),p=available(S.season-1).map(d=>[add(d,364),total(d)]).filter(x=>x[1]!=null&&+day(x[0])>=lo&&+day(x[0])<=hi),max=Math.max(1,...now.map(x=>x[1]),...p.map(x=>x[1])),X=d=>55+(+day(d)-lo)/(hi-lo)*(w-75),Y=v=>h-32-v/max*(h-57);ctx.font='11px Segoe UI';for(let i=0;i<=4;i++){let y=Y(max*i/4);ctx.fillStyle='#50647b';ctx.textAlign='right';ctx.fillText(num(max*i/4),48,y+4);ctx.strokeStyle='#d3deec';ctx.beginPath();ctx.moveTo(55,y);ctx.lineTo(w-12,y);ctx.stroke()}for(let [data,col] of [[p,'#9db3cc'],[now,'#326ebb']]){ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();data.forEach((v,i)=>i?ctx.lineTo(X(v[0]),Y(v[1])):ctx.moveTo(X(v[0]),Y(v[1])));ctx.stroke();data.forEach(([d,v])=>{ctx.beginPath();ctx.arc(X(d),Y(v),d===S.date?5:2.5,0,Math.PI*2);ctx.fillStyle=col;ctx.fill()})}ctx.fillStyle='#50647b';ctx.textAlign='center';let n=Math.min(6,a.length);for(let i=0;i<n;i++){let d=a[Math.round(i*(a.length-1)/Math.max(1,n-1))];ctx.fillText(dateFmt(d).slice(0,5),X(d),h-10)}}
function groups(dim){if(dim==='partner')return [...ALL_PARTNERS];let c=comp();return [...new Set([...Object.keys(current()[dim]||{}),...Object.keys(c?D[c][dim]||{}:{})])].filter(g=>g!=='Grand Total')}
function sortGroups(dim,g){return g.sort((a,b)=>{if(S.sort==='name')return a.localeCompare(b);let f=x=>S.sort==='pickup'?diff(v(S.date,dim,x,S.month,0),v(previous(),dim,x,S.month,0)):v(S.date,dim,x);return (f(b)??-Infinity)-(f(a)??-Infinity)})}
function dimTable(dim,id,g){let d=S.date,c=comp(),p=previous(),t=v(d,dim,'Grand Total',S.month,0),rows=g.map(x=>{let a=v(d,dim,x,S.month,0),b=v(c,dim,x,S.month,0);return {key:dim==='partner'?x:null,cells:[E(display(x)),num(a),num(b),delta(a,b),'<span class="'+cls(diff(a,b))+'">'+pct(a,b)+'</span>',delta(a,v(p,dim,x,S.month,0)),S.compare==='yoy'&&c?sign(diff(b,v(prevOf(c),dim,x,S.month,0))):'—',share(a,t),share(b,v(c,dim,'Grand Total',S.month,0)),money(v(d,dim,x,S.month,2)),adr(v(d,dim,x,S.month,3))]}});if(current()[dim]?.['Grand Total']&&g.length===groups(dim).length){let b=v(c,dim,'Grand Total',S.month,0);rows.push({total:true,cells:['Общо',num(t),num(b),delta(t,b),pct(t,b),delta(t,v(p,dim,'Grand Total',S.month,0)),S.compare==='yoy'&&c?sign(diff(b,v(prevOf(c),dim,'Grand Total',S.month,0))):'—',t==null?'—':'100%',b==null?'—':'100%',money(v(d,dim,'Grand Total',S.month,2)),adr(v(d,dim,'Grand Total',S.month,3))]})}let el=table(id,['Група','RN '+dateFmt(d),'RN '+dateFmt(c),'Δ RN','Δ %','Pickup RN','Pickup LY','Дял сега','Дял сравнение','Приход','ADR'],rows);if(dim==='partner')el.querySelectorAll('[data-key]').forEach(r=>{let f=()=>{S.drill=r.dataset.key;partners();$('partnerMatrix').scrollIntoView({block:'nearest'})};r.onclick=f;r.onkeydown=e=>{if(e.key==='Enter'){f()}}})}
function matrix(dim,id,g){let ms=S.month==='all'?months:[Number(S.month)], d=S.date,c=comp(),max=Math.max(1,...g.flatMap(x=>ms.map(m=>v(d,dim,x,String(m))??0)));table(id,['Група',...ms.map(x=>names[x]),'Общо за периода'],g.map(x=>({cells:[E(display(x)),...ms.map(m=>{let a=v(d,dim,x,String(m)),b=v(c,dim,x,String(m));return '<span class="heat" title="'+E(c?'Сравнение: '+mf(b)+' | Δ '+sign(diff(a,b),mf):'')+'" style="background:rgba(65,118,190,'+Math.max(0,Math.min(.6,(a??0)/max*.5))+')">'+E(mf(a))+'</span>'}),E(mf(v(d,dim,x)))]})))}

function channelOverview(){let d=S.date,c=comp(),p=previous(),groups=[['Директни','direct'],['Booking.com','booking'],['ТО / пазари','to'],['Други OTA','ota'],['Други','other']];const f=(date,k)=>date?sum(ALL_PARTNERS.filter(g=>ch(g)===k).map(g=>v(date,'partner',g,S.month,0))):null;table('channelTable',['Канал','RN '+dateFmt(d),'RN '+dateFmt(c),'Δ RN','Δ %','Pickup RN','Дял сега','Дял сравнение'],groups.map(([n,k])=>{let a=f(d,k),b=f(c,k);return {cells:[n,num(a),num(b),delta(a,b),pct(a,b),delta(a,f(p,k)),share(a,total(d)),share(b,total(c))]}}))}

function partners(){channelOverview();buttons('channels',[['all','Всички'],['direct','Директни'],['booking','Booking.com'],['to','ТО / пазари'],['ota','Други OTA'],['other','Други']],S.channel,k=>{S.channel=k;S.drill=null;partners()});buttons('sort',[['desc','По стойност'],['pickup','По Pickup'],['name','А–Я']],S.sort,k=>{S.sort=k;partners()});let g=sortGroups('partner',groups('partner').filter(x=>(S.channel==='all'||ch(x)===S.channel)&&x.toLowerCase().includes(S.search.toLowerCase())));dimTable('partner','partnerTable',g);matrix('partner','partnerMatrix',S.drill&&g.includes(S.drill)?[S.drill]:g)}
$('search').oninput=e=>{S.search=e.target.value;S.drill=null;partners()};$('allMatrix').onclick=()=>{S.drill=null;partners()};
function rooms(){let g=sortGroups('room',groups('room'));dimTable('room','roomTable',g);matrix('room','roomMatrix',g)}
function segments(){let g=groups('segment');$('segmentMix').innerHTML=mix(g.map(x=>[display(x),v(S.date,'segment',x,S.month,0)]),v(S.date,'segment','Grand Total',S.month,0));dimTable('segment','segmentTable',g);matrix('segment','segmentMatrix',g)}
function daily(){let a=current(),data=a.daily||[],ps=[...new Set(data.map(r=>r[0]))].sort(),rs=[...new Set(data.map(r=>r[2]))].sort();buttons('dailyPartners',[['all','Всички'],...ps.map(x=>[x,x])],S.dp,v=>{S.dp=v;daily()});buttons('dailyRooms',[['all','Всички'],...rs.map(x=>[x,x])],S.dr,v=>{S.dr=v;daily()});let rows=data.filter(r=>(S.dp==='all'||r[0]===S.dp)&&(S.dr==='all'||r[2]===S.dr)&&(S.month==='all'||Number(r[1].slice(5,7))===Number(S.month))),agg=new Map;for(let r of rows){let k=S.group?r[0]+' | '+r[2]:r[1],a=agg.get(k)||[0,0,0];for(let i=0;i<3;i++)a[i]+=r[3+i];agg.set(k,a)}$('dailyTotal').textContent='Нощувки: '+(a.daily?num(rows.reduce((n,r)=>n+r[3],0)):'—');$('dailyCoverage').textContent=a.dailyCoverage?'Покритие: '+a.dailyCoverage.map(dateFmt).join(' – '):'Няма AgentsRanking за тази дата.';$('dailyView').textContent=S.group?'Покажи по дни':'Покажи по ТО / стая';table('dailyTable',[S.group?'ТО / Стая':'Дата на престой','Общо RN','Резервирани RN','Реализирани RN'],[...agg].sort((a,b)=>a[0].localeCompare(b[0])).map(([k,x])=>({cells:[E(S.group?k:dateFmt(k)),...x.map(num)]})))}
$('dailyView').onclick=()=>{S.group=!S.group;daily()};
function history(){let a=available(),t=table('historyTable',['Дата','Източник','RN','Pickup RN','Приход','ADR'],a.slice().reverse().map(d=>({key:d,cells:[dateFmt(d),E(D[d].source),num(total(d)),sign(diff(total(d),total(a[a.indexOf(d)-1]))),money(total(d,S.month,2)),adr(total(d,S.month,3))]})));t.querySelectorAll('[data-key]').forEach(r=>r.onclick=()=>choose(r.dataset.key))}
$('export').onclick=()=>{let id={overview:'monthTable',partners:'partnerTable',rooms:'roomTable',segments:'segmentTable',daily:'dailyTable',history:'historyTable'}[S.tab],csv=Array.from($(id).rows,r=>Array.from(r.cells,c=>'"'+c.innerText.replace(/"/g,'""')+'"').join(';')).join('\r\n'),url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=hotel+'-'+S.tab+'-'+S.date+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
function render(){controls();seasonControls();kpis();({overview,partners,rooms,segments,daily,history}[S.tab])()}
window.addEventListener('resize',()=>{if(S.tab==='overview')trend()});render();
