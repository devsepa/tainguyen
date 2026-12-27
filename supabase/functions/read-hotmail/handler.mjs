// Owner-only mailbox reader. The owner explicitly approved server-side OAuth storage.
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const fail=(code,status)=>Object.assign(Error(code),{code,status});
export function createHotmailHandler(env,fetcher=fetch){
 const pending=new Map(),recent=new Map();
 async function db(path,options={}){
  const response=await fetcher(env.SUPABASE_URL+'/rest/v1/'+path,{...options,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw fail('database_unavailable',503);return response.status===204?null:response.json();
 }
 async function messages(uid,resource){
  const sec=resource.sec||{},client=sec.clientId||resource.clientId,original=sec.refreshToken||resource.refreshToken;
  if(!client||!original)throw fail('oauth_required',409);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(client+'\n'+original))),b=>b.toString(16).padStart(2,'0')).join('');
  const key=uid+':'+hash;
  if(recent.get(key)?.until>Date.now())return recent.get(key).data;
  if(pending.has(key))return pending.get(key);
  const work=(async()=>{
   let stored=(await db('mxh_outlook_tokens?resource_uid=eq.'+encodeURIComponent(uid)+'&select=*&limit=1'))?.[0];
   if(stored?.source_hash!==hash)stored=null;
   let refresh=stored?.refresh_token||original,access=stored?.access_token;
   async function renew(){
    const response=await fetcher('https://login.microsoftonline.com/common/oauth2/v2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:client,refresh_token:refresh,grant_type:'refresh_token',scope:'https://graph.microsoft.com/Mail.Read offline_access'}).toString(),signal:AbortSignal.timeout(20000)});
    const data=await response.json();
    if(!response.ok||!data.access_token){
     const codes=Array.isArray(data.error_codes)?data.error_codes:[];
     const code=codes.includes(70000)?'refresh_token_invalid':
      data.error==='invalid_client'||data.error==='unauthorized_client'?'client_configuration_required':
      data.error==='invalid_scope'||codes.includes(65001)?'mail_permission_required':
      data.error==='temporarily_unavailable'||data.error==='server_error'?'microsoft_unavailable':'reconnect_required';
     throw fail(code,code==='microsoft_unavailable'?503:409);
    }
    access=data.access_token;refresh=data.refresh_token||refresh;
    await db('mxh_outlook_tokens?on_conflict=resource_uid',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({resource_uid:uid,source_hash:hash,refresh_token:refresh,access_token:access,expires_at:new Date(Date.now()+Math.max(60,Number(data.expires_in)||3600)*1000).toISOString()})});
   }
   if(!access||Date.parse(stored.expires_at)<Date.now()+60000)await renew();
   const url='https://graph.microsoft.com/v1.0/me/messages?$top=20&$orderby=receivedDateTime%20desc&$select=id,subject,from,body,receivedDateTime';
   const read=()=>fetcher(url,{headers:{Authorization:'Bearer '+access,Prefer:'outlook.body-content-type="text"'},signal:AbortSignal.timeout(20000)});
   let response=await read();if(response.status===401){await renew();response=await read()}
   if(!response.ok)throw fail(response.status===403?'mail_permission_required':response.status===429?'rate_limited':'microsoft_unavailable',response.status===429?429:409);
   const result=await response.json();
   const data={messages:(result.value||[]).map(m=>({id:m.id,subject:m.subject||'',from:m.from?.emailAddress?.address||'',body:String(m.body?.content||'').slice(0,131072),body_type:m.body?.contentType==='html'?'html':'text',received_at:m.receivedDateTime}))};
   if(recent.size>100)recent.clear();recent.set(key,{data,until:Date.now()+10000});return data;
  })();
  pending.set(key,work);try{return await work}finally{pending.delete(key)}
 }
 return async request=>{
  if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
  if(request.method!=='POST')return reply({code:'method_not_allowed'},405);
  const authorization=request.headers.get('Authorization')||'';
  if(!/^Bearer [^.]+\.[^.]+\.[^.]+$/.test(authorization))return reply({code:'unauthorized'},401);
  try{
   const raw=await request.text();if(raw.length>4096)return reply({code:'invalid_request'},400);
   let input;try{input=JSON.parse(raw)}catch{return reply({code:'invalid_request'},400)}
   if(!input||typeof input.uid!=='string'||input.uid.length>100)return reply({code:'invalid_request'},400);
   const response=await fetcher(env.SUPABASE_URL+'/auth/v1/user',{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:authorization},signal:AbortSignal.timeout(10000)});
   if(!response.ok)return reply({code:'unauthorized'},401);const user=await response.json();if(!user.id)return reply({code:'unauthorized'},401);
   if(!env.OUTLOOK_OWNER_EMAIL||String(user.email||'').toLowerCase()!==env.OUTLOOK_OWNER_EMAIL.toLowerCase())return reply({code:'owner_only'},403);
   const members=await db('mxh_members?user_id=eq.'+encodeURIComponent(user.id)+'&select=role&limit=1');
   if(!['admin','editor'].includes(members?.[0]?.role))return reply({code:'forbidden'},403);
   const resource=(await db('mxh_resources?uid=eq.'+encodeURIComponent(input.uid)+'&select=data&limit=1'))?.[0]?.data;
   if(!resource||!['gmail','outlook'].includes(resource.platform))return reply({code:'not_found'},404);
   return reply(await messages(input.uid,resource));
  }catch(error){return reply({code:error.code||'service_unavailable'},error.status||503)}
 };
}
