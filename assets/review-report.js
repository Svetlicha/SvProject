const reportHotels = new Map([
  ['ALGARA BEACH','ALG'],['GRAND VICTORIA','GRV'],['SAINT MINA','STM'],
  ['VILLA AZURA','AZR'],['VILLA AZZURA','AZR'],['MALINA RESIDENCE','MLN']
]);
const reportPlatforms = {
  'booking.com':['booking',10,/^www\.booking\.com$/],
  'google':['google',5,/^(www\.)?google\.(com|bg)$/],
  'holidaycheck':['holidaycheck',6,/^www\.holidaycheck\.(de|at|ch)$/],
  'tripadvisor':['tripadvisor',5,/^www\.tripadvisor\.(com|co\.uk|bg)$/]
};
function detailedReports(lines,reported_at){
  const rows=[];
  let hotel=null;
  const groups=new Map();
  function flush(){
    for(const entry of groups.values()){
      if(!entry.source_url)continue;
      const summary=entry.comments.join('\n');
      if(!summary||summary.length>4000)throw new Error('Невалидно обобщение.');
      rows.push({hotel,reported_at,platform:entry.platform,score:entry.score,summary,source_url:entry.source_url});
    }
    groups.clear();
  }
  for(const line of lines){
    if(reportHotels.has(line.toUpperCase())){
      flush();hotel=reportHotels.get(line.toUpperCase());continue;
    }
    if(!hotel)continue;
    if(/^https:\/\//.test(line)){
      const url=new URL(line);
      if(url.username||url.password||url.port)throw new Error('Невалиден адрес.');
      for(const entry of groups.values())if(entry.host.test(url.hostname))entry.source_url=url.href;
      continue;
    }
    const match=line.match(/^(Booking\.com|Google|HolidayCheck|Tripadvisor)(?:,\s*(.+?))?\s+[—–]\s+(.+)$/i);
    if(!match)continue;
    const [platform,max,host]=reportPlatforms[match[1].toLowerCase()];
    const group=groups.get(platform)||{platform,host,comments:[],score:null};
    const rating=match[3].match(/обща оценка\s+(\d+(?:[.,]\d+)?)\s*\/\s*(\d+)/i);
    if(rating){
      group.score=Number(rating[1].replace(',','.'));
      if(+rating[2]!==max||group.score>max)throw new Error('Невалидна оценка.');
    }
    const period=match[2]?.match(/^[а-я]+\s+20\d{2}/i)?.[0];
    if(!/не успях да потвърдя|не успях да проверя|не е потвърден|остават непотвърдени/i.test(match[3])){
      group.comments.push((period?period+' · ':'')+match[3]);
    }else if(rating)group.comments.push('Обща оценка: '+rating[1]+' / '+max);
    if(group.comments.length)groups.set(platform,group);
  }
  flush();
  if(!rows.length)throw new Error('Няма разпознати справки.');
  return rows;
}
const originalFormat='sv-original-reviews-v1';
const originalPrefix=originalFormat+':';
function originalReports(data,reported_at){
  if(data?.format!==originalFormat||!Array.isArray(data.reports)||!data.reports.length)throw new Error('Липсва оригинален текст на отзивите.');
  const seen=new Set();
  return data.reports.map(group=>{
    const {hotel,platform,source_url,score=null,reviews}=group;
    const source=Object.values(reportPlatforms).find(([key])=>key===platform);
    const key=hotel+':'+platform;
    if(!source||![...reportHotels.values()].includes(hotel)||seen.has(key)||!Array.isArray(reviews)||!reviews.length)throw new Error('Невалидна група отзиви.');
    seen.add(key);
    const [,maximum,host]=source;
    const url=new URL(source_url);
    if(url.protocol!=='https:'||!host.test(url.hostname)||url.username||url.password||url.port)throw new Error('Невалиден източник.');
    const rating=n=>n==null||Number.isFinite(n)&&n>=0&&n<=maximum;
    if(!rating(score))throw new Error('Невалидна обща оценка.');
    const items=reviews.map(item=>{
      const {text='',score=null,date='',details={},note='',author='',observedAt=''}=item;
      if(typeof author!=='string'||author.length>180||typeof observedAt!=='string'||typeof text!=='string'||typeof date!=='string'||typeof note!=='string'||!rating(score)||!details||typeof details!=='object'||Array.isArray(details))throw new Error('Невалиден отзив.');
      if(Object.entries(details).some(([label,value])=>!label.trim()||!Number.isFinite(value)||!rating(value)))throw new Error('Невалидна оценка по категория.');
      if(!text.trim()&&score==null&&!Object.keys(details).length)throw new Error('Липсва текст или оценка.');
      return {text,score,date,details,note,author,observedAt};
    });
    const summary=originalPrefix+JSON.stringify(items);
    if(summary.length>4000)throw new Error('Справката е твърде голяма за една група.');
    return {hotel,platform,reported_at,score,summary,source_url:url.href};
  });
}
function readOriginals(row){
  if(!row.summary.startsWith(originalPrefix))return [];
  try{
    const items=JSON.parse(row.summary.slice(originalPrefix.length));
    return Array.isArray(items)?items.filter(item=>item&&typeof item.text==='string'&&item.details&&typeof item.details==='object'):[];
  }catch{return [];}
}
function parseReviewReport(raw){
  const {received,body}=raw;
  const receivedDate=new Date(received);
  if(raw.reviews||raw.format===originalFormat||typeof body==='string'&&body.trim().startsWith('{')){
    const data=typeof body==='string'?JSON.parse(body):raw;
    return originalReports(data,receivedDate.toISOString());
  }
  const time=new Date(received);
  if(!Number.isFinite(+time)||typeof body!=='string'||body.length>100000)throw new Error('Невалидна справка.');
  const rows=[],seen=new Set();
  let hotel=null;
  const lines=body.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(lines.some(x=>/^(Booking\.com|Google|HolidayCheck|Tripadvisor)(?:,.*?)?\s+[—–]\s+/i.test(x)))return detailedReports(lines,time.toISOString());
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(reportHotels.has(line.toUpperCase())){hotel=reportHotels.get(line.toUpperCase());continue;}
    if(/^Ограничения:/i.test(line))break;
    const match=line.match(/^(Booking\.com|Google|HolidayCheck|Tripadvisor):\s*(.+)$/i);
    if(!match)continue;
    const [platform,max,host]=reportPlatforms[match[1].toLowerCase()];
    const key=hotel+':'+platform,summary=match[2];
    let url;
    try{url=new URL(lines[++i]);}catch{throw new Error('Липсва адрес на източника.');}
    if(!hotel||seen.has(key)||url.protocol!=='https:'||!host.test(url.hostname)||url.username||url.password||url.port||summary.length>4000)throw new Error('Провери хотела, платформата и адреса.');
    const rating=summary.match(/(\d{1,2}(?:[.,]\d+)?)\s*\/\s*(\d{1,2})\b/);
    const score=rating?Number(rating[1].replace(',','.')):null;
    if(rating&&(Number(rating[2])!==max||score>max))throw new Error('Невалидна оценка.');
    seen.add(key);
    rows.push({reported_at:time.toISOString(),hotel,platform,score,summary,source_url:url.href});
  }
  if(!rows.length)throw new Error('Няма разпознати справки.');
  return rows;
}
