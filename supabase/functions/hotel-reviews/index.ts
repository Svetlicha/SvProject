const hotels = ['ALG','GRV','STM','AZR','MLN'];
const env = (key: string) => Deno.env.get(key);
const headers = {
  'Access-Control-Allow-Origin': 'https://svetlicha.github.io',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json'
};
const response = (data: unknown, status=200) => Response.json(data,{headers,status});
const day = 86400000;

async function request(url: string, options: RequestInit={}) {
  const res=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw new Error('Request failed');
  const body=await res.json();
  if(body.errors?.length||body.error)throw new Error('Provider error');
  return body;
}

const tokens=new Map<string,{until:number,value:Promise<string>}>();
function accessToken(provider: string){
  const cached=tokens.get(provider);
  if(cached&&cached.until>Date.now())return cached.value;
  const google=provider==='google';
  const client_id=env(google?'GOOGLE_CLIENT_ID':'BOOKING_CLIENT_ID');
  const client_secret=env(google?'GOOGLE_CLIENT_SECRET':'BOOKING_CLIENT_SECRET');
  const refresh_token=env('GOOGLE_REFRESH_TOKEN');
  if(!client_id||!client_secret||(google&&!refresh_token))throw new Error('Not configured');
  const value=request(google?'https://oauth2.googleapis.com/token':'https://connectivity-authentication.booking.com/token-based-authentication/exchange',{
    method:'POST',
    headers:{'Content-Type':google?'application/x-www-form-urlencoded':'application/json'},
    body:google?new URLSearchParams({client_id,client_secret,refresh_token:refresh_token!,grant_type:'refresh_token'}):JSON.stringify({client_id,client_secret})
  }).then(data=>{
    const token=google?data.access_token:data.jwt;
    if(!token)throw new Error('Missing token');
    return token;
  }).catch(err=>{tokens.delete(provider);throw err;});
  tokens.set(provider,{until:Date.now()+45*60000,value});
  return value;
}

async function googleReviews(location: string, since: number){
  if(!/^accounts\/\d+\/locations\/\d+$/.test(location))throw new Error('Invalid location');
  const auth={headers:{Authorization:'Bearer '+await accessToken('google')}};
  const url=new URL('https://mybusiness.googleapis.com/v4/'+location+'/reviews');
  url.searchParams.set('pageSize','50');
  url.searchParams.set('orderBy','updateTime desc');
  const reviews=[];
  let score=null;
  for(let i=0;i<10;i++){
    const data=await request(url.href,auth);
    score=data.averageRating??null;
    const batch=data.reviews??[];
    for(const r of batch){
      if((r.comment||r.starRating)&&Date.parse(r.createTime)>=since)reviews.push({
        id:r.reviewId,date:r.createTime,text:r.comment,author:r.reviewer?.displayName??'',score:['','ONE','TWO','THREE','FOUR','FIVE'].indexOf(r.starRating)||null
      });
    }
    if(!data.nextPageToken||batch.some((r:{updateTime:string})=>Date.parse(r.updateTime)<since))return {score,reviews};
    url.searchParams.set('pageToken',data.nextPageToken);
  }
  throw new Error('Incomplete Google reviews');
}

async function bookingReviews(property: string, since: number){
  if(!/^\d+$/.test(property))throw new Error('Invalid property');
  const auth={headers:{Authorization:'Bearer '+await accessToken('booking')}};
  const root='https://supply-xml.booking.com/review-api/properties/'+property;
  const url=new URL(root+'/reviews');
  url.searchParams.set('from_date',new Date(since).toISOString().slice(0,10));
  url.searchParams.set('limit','100');
  const scores=await request(root+'/score',auth);
  const score=scores.data?.scores?.review_score?.score??null;
  const reviews=[];
  for(let i=0;i<10;i++){
    const data=await request(url.href,auth);
    const batch=data.data?.reviews;
    if(!Array.isArray(batch))throw new Error('Invalid response');
    for(const r of batch){
      const date=r.created_timestamp?.replace(' ','T')+'Z';
      const {headline,positive,negative}=r.content||{};
      if((headline||positive||negative||r.scoring?.review_score!=null)&&Date.parse(date)>=since)reviews.push({
        id:r.review_id,date,title:headline,text:positive,negative,author:r.reviewer?.name??'',
        score:r.scoring?.review_score??null,
        details:Object.fromEntries(Object.entries({ 'Чистота':r.scoring?.clean,'Удобства':r.scoring?.facilities,'Местоположение':r.scoring?.location,'Обслужване':r.scoring?.services,'Персонал':r.scoring?.staff,'Цена и качество':r.scoring?.value }).filter(([,n])=>Number.isFinite(n)))
      });
    }
    if(!batch.length||!data.meta?.next_page)return {score,reviews};
    const cursor=new URL(data.meta.next_page).searchParams.get('cursor');
    if(!cursor||cursor===url.searchParams.get('cursor'))throw new Error('Invalid cursor');
    url.searchParams.set('cursor',cursor);
  }
  throw new Error('Incomplete Booking reviews');
}

Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='GET')return response({},405);
  const owner=env('REVIEWS_OWNER_ID'),authorization=req.headers.get('Authorization');
  if(!owner||!authorization?.startsWith('Bearer '))return response({},403);
  try{
    const user=await request(env('SUPABASE_URL')+'/auth/v1/user',{headers:{authorization,apikey:env('SUPABASE_ANON_KEY')!}});
    if(user.id!==owner)return response({},403);
  }catch{return response({},403);}
  const feeds:Record<string,Record<string,unknown>>={};
  let connected=false,partial=false;
  const since=Date.now()-30*day;
  await Promise.all(hotels.map(async hotel=>{
    feeds[hotel]={};
    for(const source of ['booking','google']){
      const id=env('REVIEWS_'+source.toUpperCase()+'_'+hotel);
      if(!id)continue;
      connected=true;
      try{
        const data=await (source==='booking'?bookingReviews:googleReviews)(id,since);
        data.reviews.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
        feeds[hotel][source]=data;
      }catch{partial=true;feeds[hotel][source]={error:true};}
    }
  }));
  return response({hotels:feeds,connected,partial});
});
