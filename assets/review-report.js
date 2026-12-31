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
const archiveFormat='sv-booking-archive-v1';
const archivePrefix=archiveFormat+':';
const originalPartPrefix=originalFormat+'-part:';
// Keep each database row below the existing 4000-character limit.
function archiveRows(row,payload,prefix){
  const parts=[];
  for(let start=0;start<payload.length;){
    let end=Math.min(start+3900,payload.length);
    if(/[\uD800-\uDBFF]/.test(payload[end-1]))end--;
    parts.push(payload.slice(start,end));
    start=end;
  }
  const stamp=Date.parse(row.reported_at);
  return parts.map((part,index)=>({...row,reported_at:new Date(stamp+index).toISOString(),
    summary:prefix+stamp+':'+index+':'+parts.length+':'+part}));
}
function restoreArchives(rows){
  const groups=new Map(),restored=[];
  for(const row of rows){
    const prefix=row.summary.startsWith(archivePrefix)?archivePrefix:
      row.summary.startsWith(originalPartPrefix)?originalPartPrefix:null;
    if(!prefix){restored.push(row);continue;}
    const match=row.summary.slice(prefix.length).match(/^(-?\d+):(\d+):(\d+):([\s\S]*)$/);
    if(!match)throw new Error('Невалиден архив.');
    const [,stamp,index,count,part]=match;
    const key=prefix+row.hotel+':'+row.platform+':'+stamp;
    if(Number(count)>rows.length||Number(count)<1||Date.parse(row.reported_at)!==Number(stamp)+Number(index))throw new Error('Непълен архив.');
    if(!groups.has(key))groups.set(key,{row,stamp,archive:prefix===archivePrefix,parts:new Array(Number(count))});
    const group=groups.get(key);
    if(group.parts.length!==Number(count)||Number(index)>=group.parts.length||group.parts[index]!=null)throw new Error('Невалиден архив.');
    group.parts[index]=part;
  }
  for(const {row,stamp,archive,parts} of groups.values()){
    if(parts.includes(undefined))throw new Error('Непълен архив.');
    // Only Booking CSV archives use the special Booking matching rules.
    restored.push({...row,reported_at:new Date(Number(stamp)).toISOString(),summary:originalPrefix+parts.join(''),archive});
  }
  return restored.sort((a,b)=>Date.parse(b.reported_at)-Date.parse(a.reported_at));
}
function originalReports(data,reported_at){
  const archive=data?.format===archiveFormat;
  if((!archive&&data?.format!==originalFormat)||!Array.isArray(data.reports)||!data.reports.length)throw new Error('Липсва оригинален текст на отзивите.');
  const seen=new Set();
  return data.reports.flatMap(group=>{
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
      const {text='',score=null,date='',details={},note='',author='',observedAt='',translation=''}=item;
      if(typeof translation!=='string'||(archive&&(platform!=='booking'||score==null||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))))throw new Error('Невалиден отзив.');
      if(typeof author!=='string'||author.length>180||typeof observedAt!=='string'||typeof text!=='string'||typeof date!=='string'||typeof note!=='string'||!rating(score)||!details||typeof details!=='object'||Array.isArray(details))throw new Error('Невалиден отзив.');
      if(Object.entries(details).some(([label,value])=>!label.trim()||!Number.isFinite(value)||!rating(value)))throw new Error('Невалидна оценка по категория.');
      if(!text.trim()&&score==null&&!Object.keys(details).length)throw new Error('Липсва текст или оценка.');
      if(item.approximate!=null&&typeof item.approximate!=='boolean')throw new Error('Невалиден отзив.');
      return {text,score,date,details,note,author,observedAt,...(translation?{translation}:{}),...(item.approximate?{approximate:true}:{})};
    });
    const row={hotel,platform,reported_at,score,source_url:url.href};
    const payload=JSON.stringify(items);
    if(archive)return archiveRows(row,payload,archivePrefix);
    const summary=originalPrefix+payload;
    if(summary.length>4000)return archiveRows(row,payload,originalPartPrefix);
    return {...row,summary};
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
  if(raw.reviews||raw.format===originalFormat||raw.format===archiveFormat||typeof body==='string'&&body.trim().startsWith('{')){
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
