const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const failure=(code,status=503)=>Object.assign(Error(code),{code,status});

export function tiktokUsername(value){
 const name=String(value||'').trim().replace(/^@/,'');
 return /^[a-zA-Z0-9_][a-zA-Z0-9_.]{1,23}$/.test(name)&&!name.endsWith('.')?name.toLowerCase():null;
}

// Read the exact count in public page data, never the rounded visible label.
export function parseTikTokFollowers(html,username){
 const raw=html.match(/<script\b[^>]*\bid=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
 if(!raw)throw failure('tiktok_unavailable');
 let detail;try{detail=JSON.parse(raw).__DEFAULT_SCOPE__?.['webapp.user-detail']}catch{throw failure('tiktok_unavailable')}
 const info=detail?.userInfo;
 if(!info?.user?.uniqueId||String(info.user.uniqueId).toLowerCase()!==username.toLowerCase())throw failure('profile_unavailable',409);
 // stats may contain a rounded number. statsV2 carries the exact integer.
 const rawCount=info.statsV2?.followerCount;
 if(!/^(0|[1-9]\d*)$/.test(String(rawCount??'')))throw failure('exact_count_unavailable',409);
 const followers=Number(rawCount);
 if(!Number.isSafeInteger(followers)||followers<0)throw failure('exact_count_unavailable',409);
 return {username:info.user.uniqueId,followers,source:'tiktok_public_profile',checkedAt:new Date().toISOString()};
}

async function boundedText(response){
 const reader=response.body?.getReader();if(!reader)throw failure('tiktok_unavailable');
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>3*1024*1024)throw failure('tiktok_unavailable');chunks.push(value)}}
 catch(error){await reader.cancel().catch(()=>{});throw error}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}return new TextDecoder().decode(bytes);
}

export function createTikTokFollowersHandler(env,fetcher=fetch){
 const recent=new Map(),pending=new Map();
 async function profile(username){
  if(recent.get(username)?.until>Date.now())return recent.get(username).data;
  if(pending.has(username))return pending.get(username);
  const work=(async()=>{
   // Fixed host and validated handle: no cookies, account passwords or proxy services.
   const response=await fetcher('https://www.tiktok.com/@'+encodeURIComponent(username),{headers:{Accept:'text/html'},redirect:'error',signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw failure(response.status===429?'rate_limited':'tiktok_unavailable',response.status===429?429:503);
   const data=parseTikTokFollowers(await boundedText(response),username);
   if(recent.size>=200)recent.clear();recent.set(username,{until:Date.now()+30000,data});return data;
  })();
  pending.set(username,work);try{return await work}finally{pending.delete(username)}
 }
 return async request=>{
  if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
  if(request.method!=='POST')return reply({code:'method_not_allowed'},405);
  const authorization=request.headers.get('Authorization')||'';
  if(!/^Bearer [^.]+\.[^.]+\.[^.]+$/.test(authorization))return reply({code:'unauthorized'},401);
  try{
   const raw=await request.text();if(raw.length>1024)return reply({code:'invalid_request'},400);
   let input;try{input=JSON.parse(raw)}catch{return reply({code:'invalid_request'},400)}
   if(typeof input?.uid!=='string'||!input.uid||input.uid.length>100)return reply({code:'invalid_request'},400);
   const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:authorization};
   const userResponse=await fetcher(env.SUPABASE_URL+'/auth/v1/user',{headers,signal:AbortSignal.timeout(10000)});
   if(!userResponse.ok)return reply({code:'unauthorized'},401);
   const user=await userResponse.json();if(!user.id)return reply({code:'unauthorized'},401);
   // Use the caller's JWT for RLS, including resource access. No service key needed.
   const db=async path=>{const r=await fetcher(env.SUPABASE_URL+'/rest/v1/'+path,{headers,signal:AbortSignal.timeout(10000)});if(!r.ok)throw failure('database_unavailable');return r.json()};
   const member=(await db('mxh_members?user_id=eq.'+encodeURIComponent(user.id)+'&select=role&limit=1'))?.[0];
   if(!['admin','editor'].includes(member?.role))return reply({code:'forbidden'},403);
   const resource=(await db('mxh_resources?uid=eq.'+encodeURIComponent(input.uid)+'&select=uid,platform:data->>platform&limit=1'))?.[0];
   if(resource?.platform!=='tiktok')return reply({code:'not_found'},404);
   const username=tiktokUsername(resource.uid);
   if(!username)return reply({code:'username_required'},400);
   return reply(await profile(username));
  }catch(error){return reply({code:error.code||'tiktok_unavailable'},error.status||503)}
 };
}
