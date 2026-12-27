const {test}=require('node:test'),assert=require('node:assert/strict');
const api=import('./supabase/functions/tiktok-followers/handler.mjs');
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_ANON_KEY:'public-test-key'};
const page=(username='sample.user',count='1234',extra={})=>'<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">'+JSON.stringify({__DEFAULT_SCOPE__:{'webapp.user-detail':{userInfo:{user:{uniqueId:username},stats:{followerCount:1200},statsV2:{followerCount:count},...extra}}}})+'</script>';
const request=(uid='sample.user',token='test.jwt.signature')=>new Request('https://example.supabase.co/functions/v1/tiktok-followers',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({uid})});
function fixture(create,options={}){
 const calls=[];const json=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
 const handler=create(env,async(url,init)=>{
  calls.push({url,init});
  if(url.endsWith('/auth/v1/user'))return options.unauthorized?new Response('',{status:401}):json({id:'owner'});
  if(url.includes('/mxh_members?'))return json([{role:options.role||'admin'}]);
  if(url.includes('/mxh_resources?')){assert(url.includes('select=uid,platform:data->>platform'));return json(options.missing?[]:[{uid:options.uid||'sample.user',platform:options.platform||'tiktok'}]);}
  if(url.startsWith('https://www.tiktok.com/@'))return new Response(options.html??page(),{status:options.status||200});
  throw Error('Unexpected fetch '+url);
 });return {handler,calls};
}
test('exact integer from statsV2; zero stays zero and rounded stats are rejected',async()=>{
 const {parseTikTokFollowers}=await api;
 assert.equal(parseTikTokFollowers(page(),'sample.user').followers,1234);
 assert.equal(parseTikTokFollowers(page('sample.user','0'),'sample.user').followers,0);
 for(const count of ['1.2K','-1','9007199254740993',null])assert.throws(()=>parseTikTokFollowers(page('sample.user',count),'sample.user'));
 assert.throws(()=>parseTikTokFollowers(page('sample.user','1',{statsV2:undefined}),'sample.user'),{code:'exact_count_unavailable'});
});
test('reject blocked pages, invalid JSON and a different profile',async()=>{
 const {parseTikTokFollowers,tiktokUsername}=await api;
 assert.throws(()=>parseTikTokFollowers('<html>Verify</html>','sample.user'),{code:'tiktok_unavailable'});
 assert.throws(()=>parseTikTokFollowers(page('someone.else'),'sample.user'),{code:'profile_unavailable'});
 for(const value of ['https://evil.example/','../../x','a/b','@','bad.','a'.repeat(25)])assert.equal(tiktokUsername(value),null);
 assert.equal(tiktokUsername('@Sample.User'),'sample.user');
});
test('auth, membership and platform are checked before any TikTok request',async()=>{
 const {createTikTokFollowersHandler}=await api;
 for(const [options,token,status] of [[{},'publishable',401],[{unauthorized:true},'a.b.c',401],[{role:'viewer'},'a.b.c',403],[{missing:true},'a.b.c',404],[{platform:'facebook'},'a.b.c',404],[{uid:'https://evil.example'},'a.b.c',400]]){
  const {handler,calls}=fixture(createTikTokFollowersHandler,options);const result=await handler(request('sample.user',token));
  assert.equal(result.status,status);assert(!calls.some(c=>c.url.startsWith('https://www.tiktok.com/')));
 }
});
test('caller JWT is used for RLS; only a validated public handle is sent to TikTok',async()=>{
 const {createTikTokFollowersHandler}=await api,{handler,calls}=fixture(createTikTokFollowersHandler);
 const result=await handler(request());assert.equal(result.status,200);const data=await result.json();assert.equal(data.followers,1234);assert.equal(data.source,'tiktok_public_profile');assert(Number.isFinite(Date.parse(data.checkedAt)));
 const external=calls.find(c=>c.url.startsWith('https://www.tiktok.com/'));assert.equal(external.url,'https://www.tiktok.com/@sample.user');assert.equal(external.init.body,undefined);assert.equal(external.init.headers.Authorization,undefined);
 for(const call of calls.filter(c=>c.url.includes('/rest/v1/')))assert.equal(call.init.headers.Authorization,'Bearer test.jwt.signature');
 assert(!JSON.stringify(data).includes('never-send-this'));
});
test('provider errors never become a zero follower success',async()=>{
 const {createTikTokFollowersHandler}=await api;
 for(const options of [{html:'captcha'},{status:429},{html:page('someone.else')}]){
  const {handler}=fixture(createTikTokFollowersHandler,options),response=await handler(request());assert(response.status>=400);assert.equal((await response.json()).followers,undefined);
 }
});
test('cached fetch keeps its original timestamp and rechecks auth on every call',async()=>{
 const {createTikTokFollowersHandler}=await api,{handler,calls}=fixture(createTikTokFollowersHandler);
 const a=await (await handler(request())).json(),b=await (await handler(request())).json();assert.deepEqual(a,b);
 assert.equal(calls.filter(c=>c.url.startsWith('https://www.tiktok.com/')).length,1);assert.equal(calls.filter(c=>c.url.endsWith('/auth/v1/user')).length,2);
});
test('request validation and CORS',async()=>{
 const {createTikTokFollowersHandler}=await api,{handler}=fixture(createTikTokFollowersHandler);
 assert.equal((await handler(new Request('https://example',{method:'OPTIONS'}))).status,200);
 assert.equal((await handler(new Request('https://example'))).status,405);
 assert.equal((await handler(request(''))).status,400);
});
