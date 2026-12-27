const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('./ig-tool/node_modules/playwright');
test('Follow UI refreshes and persists counts, preserves old data on failure, supports selection and permissions',{timeout:60000},async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1600,height:1000}});page.setDefaultTimeout(7000);const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));let fail=false,delayResolve;
 let html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 html=html.replace('        boot();',`globalThis.followTest={
 async setup(role='admin'){
 autoCheckBgEnabled=false;
 const records=new Map([['fb_sample',{uid:'fb_sample',platform:'facebook',status:'live'}],['tt_one',{uid:'tt_one',platform:'tiktok',status:'live',note:'keep note',sec:{pass:'private-pass'}}],['tt_two',{uid:'tt_two',platform:'tiktok',status:'live',followers:77,followersCheckedAt:'2026-01-01T00:00:00.000Z'}]]);let revision=1;
 authClient={auth:{getSession:async()=>({data:{session:{access_token:'fake.jwt.signature'}}})}};
 cloudApi={membership:async()=>role,load:async()=>({resources:[...records.values()].map(data=>({uid:data.uid,data,revision})),meta:[]}),
 apply:async changes=>{for(const c of changes)records.set(c.uid,c.data);return {resources:changes.map(c=>({uid:c.uid,revision:++revision})),meta:[{key:'daily',revision:++revision,data:{days:{}}}]}}};
 await loadSession({user:{id:'qa',email:'qa@example.com'}},true);
 },get,async reload(){await loadSession({user:{id:'qa',email:'qa@example.com'}},true)}
 };`);
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/functions/v1/tiktok-followers'){
   const body=route.request().postDataJSON();requests.push(body);
   if(delayResolve){const wait=delayResolve;delayResolve=null;await wait;}
   return route.fulfill({status:fail?503:200,contentType:'application/json',body:JSON.stringify(fail?{code:'tiktok_unavailable'}:{username:body.uid,followers:body.uid==='tt_one'?1234:0,checkedAt:'2026-12-27T00:00:00.000Z',source:'tiktok_public_profile'})});
  }
  if(url.hostname!=='localhost')return route.fulfill({body:'',contentType:'application/javascript'});
  if(url.pathname==='/')return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
  const relative=url.pathname.slice(1),allowed=['styles.css','supabase-store.js','supabase-config.js','ig-tool-ui.js','ig-tool-ui.css','domain-mail.js'];
  return route.fulfill({body:allowed.includes(relative)?fs.readFileSync(path.join(__dirname,relative)):'',contentType:relative.endsWith('.css')?'text/css':'application/javascript'});
 });
 await page.goto('http://localhost/#tiktok');await page.evaluate(()=>followTest.setup());
 const one=page.locator('tr[data-uid="tt_one"]'),two=page.locator('tr[data-uid="tt_two"]');await one.waitFor();
 assert.match(await one.locator('[data-label="Follow"]').innerText(),/—/);assert.match(await two.locator('[data-label="Follow"]').innerText(),/77/);
 let release;delayResolve=new Promise(r=>release=r);
 await one.locator('[data-act="refreshFollowers"]').click();await page.waitForFunction(()=>document.querySelector('[data-act="refreshAllFollowers"]').disabled);
 assert.equal(await two.locator('[data-act="refreshFollowers"]').isDisabled(),true);release();
 await page.waitForFunction(()=>followTest.get('tt_one').followers===1234);
 assert.match(await one.locator('[data-label="Follow"]').innerText(),/1\.234/);
 assert.equal(await page.evaluate(()=>followTest.get('tt_one').sec.pass),'private-pass');assert.equal(await page.evaluate(()=>followTest.get('tt_one').note),'keep note');
 assert.deepEqual(requests,[{uid:'tt_one'}]);
 await page.evaluate(()=>followTest.reload());assert.equal(await page.evaluate(()=>followTest.get('tt_one').followers),1234);
 fail=true;await one.locator('[data-act="refreshFollowers"]').click();await one.locator('[data-label="Follow"] .err').waitFor();assert.equal(await page.evaluate(()=>followTest.get('tt_one').followers),1234);
 assert.equal(await page.evaluate(()=>followTest.get('tt_one').followersCheckedAt),'2026-12-27T00:00:00.000Z');
 fail=false;requests.length=0;
 await two.locator('[data-sel]').check();await page.locator('[data-act="refreshAllFollowers"]').click();await page.waitForFunction(()=>followTest.get('tt_two').followers===0);
 assert.deepEqual(requests,[{uid:'tt_two'}]);assert.match(await two.locator('[data-label="Follow"]').innerText(),/^0/);
 await page.locator('[data-act="selNone"]').click();requests.length=0;
 await page.locator('[data-act="refreshAllFollowers"]').click();await page.waitForFunction(()=>!document.querySelector('[data-act="refreshAllFollowers"]').disabled);assert.equal(requests.length,2);
 await page.locator('details:has(#col-followers) summary').click();
 await page.locator('#col-followers').uncheck();assert.equal(await page.locator('td[data-label="Follow"]').count(),0);await page.locator('#col-followers').check();
 await page.evaluate(()=>location.hash='#tai-khoan');await page.locator('tr[data-uid="fb_sample"]').waitFor();assert.equal(await page.locator('td[data-label="Follow"]').count(),0);assert.equal(await page.locator('[data-act="refreshAllFollowers"]').count(),0);
 await page.evaluate(()=>{location.hash='#tiktok'});await one.waitFor();
 await page.evaluate(()=>followTest.setup('viewer'));assert.equal(await page.locator('[data-act="refreshAllFollowers"]').isDisabled(),true);assert.equal(await one.locator('[data-act="refreshFollowers"]').isDisabled(),true);
 assert.deepEqual(errors,[]);
});
