const reportHotels = new Map([
  ['ALGARA BEACH','ALG'],['GRAND VICTORIA','GRV'],['SAINT MINA','STM'],
  ['VILLA AZURA','AZR'],['MALINA RESIDENCE','MLN']
]);
const reportPlatforms = {
  'booking.com':['booking',10,/^www\.booking\.com$/],
  'google':['google',5,/^(www\.)?google\.(com|bg)$/],
  'holidaycheck':['holidaycheck',6,/^www\.holidaycheck\.(de|at|ch)$/],
  'tripadvisor':['tripadvisor',5,/^www\.tripadvisor\.(com|co\.uk|bg)$/]
};
function parseReviewReport(raw){
  const {received,body}=raw;
  const time=new Date(received);
  if(!Number.isFinite(+time)||typeof body!=='string'||body.length>100000)throw new Error('Невалидна справка.');
  const rows=[],seen=new Set();
  let hotel=null;
  const lines=body.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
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
