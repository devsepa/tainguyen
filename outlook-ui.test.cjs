const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('./ig-tool/node_modules/playwright');
test('Outlook tab imports 5 fields, masks tokens, reads mail, edits and uses trash',{timeout:60000},async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const page=await browser.newPage({acceptDownloads:true});page.setDefaultTimeout(10000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));let html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 html=html.replace('        boot();',`globalThis.outlookTest={async setup(){
 autoCheckBgEnabled=false;const records=new Map(),meta=[];let rev=1;
 cloudApi={membership:async()=>'admin',load:async()=>({resources:[...records.values()].map(data=>({uid:data.uid,data,revision:rev})),meta}),trashReady:async()=>true,apply:async changes=>{for(const c of changes)c.data===null?records.delete(c.uid):records.set(c.uid,c.data);return {resources:changes.map(c=>({uid:c.uid,revision:++rev})),meta:[{key:'daily',revision:++rev,data:{days:{}}}]}}};
 authClient={auth:{getSession:async()=>({data:{session:{access_token:'test.jwt.token'}},error:null})}};
 mailSubTab='outlook';await loadSession({user:{id:'owner',email:'nguyenduy22.contact@gmail.com'}},true);
 },get,all,async ownersTest(on){if(on)await commit([{uid:'tt_owner_one',platform:'tiktok',email:' TEST@OUTLOOK.COM ',status:'live'},{uid:'tt_owner_two',platform:'tiktok',email:'test@outlook.com',status:'live'},{uid:'tt_unrelated',platform:'tiktok',email:'other@example.com',status:'live'}]);else await commit([],['tt_owner_one','tt_owner_two','tt_unrelated']);}};`);
 await page.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.hostname==='uecdimszburryafqtszf.supabase.co'){
   assert(u.pathname.endsWith('/read-hotmail'));const body=r.request().postDataJSON();assert.deepEqual(Object.keys(body),['uid']);
   return r.fulfill({contentType:'application/json',body:JSON.stringify({messages:[{id:'one',subject:'Mã xác nhận',from:'sender@example.com',body:'OTP 123456 <script>bad()</script>',received_at:'2026-12-27T00:00:00Z'}]})});
  }
  if(u.hostname!=='localhost')return r.fulfill({body:'',contentType:'application/javascript'});
  if(u.pathname==='/')return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});
  const name=u.pathname.slice(1),allowed=['styles.css','ig-tool-ui.css','ig-tool-ui.js','supabase-config.js','supabase-store.js','domain-mail.js','outlook-format.js','outlook-mail.js'];
  return r.fulfill({body:allowed.includes(name)?fs.readFileSync(path.join(__dirname,name)):'',contentType:name.endsWith('.css')?'text/css':'application/javascript'});
 });
 await page.goto('http://localhost/#gmail');await page.evaluate(()=>outlookTest.setup());await page.waitForSelector('[data-outlook-mail]');
 const client='12345678-1234-4234-8234-123456789abc';
 await page.locator('#btnImport').click();await page.locator('[data-om-paste]').fill('test@outlook.com|qa-password|qa-refresh-token|'+client+'|backup@example.com');
 assert(!await page.locator('[data-om-preview]').innerText().then(s=>s.includes('qa-refresh-token')));
 await page.locator('[data-om-submit]').click();await page.waitForSelector('[data-om="read"]');
 const row=await page.evaluate(()=>outlookTest.all()[0]);assert.equal(row.platform,'outlook');assert.equal(row.sec.refreshToken,'qa-refresh-token');assert.equal(row.sec.clientId,client);assert.equal(row.recoveryEmail,'backup@example.com');
 const table=await page.locator('[data-outlook-mail]').innerText();assert(!table.includes('qa-password'));assert(!table.includes('qa-refresh-token'));assert(!table.includes(client));
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.locator('[data-outlook-mail] thead').isVisible(),false);
  assert(await page.locator('[data-outlook-mail]').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const buttons=await page.locator('[data-om="read"],[data-om="copyMenu"],[data-om="edit"],[data-om="delete"]').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,right:r.right}}));
  for(const button of buttons){assert(button.height>=44);assert(button.right<=width);assert(button.width>=44)}
  await page.locator('[data-om="copyMenu"]').click();
  assert(await page.locator('.outlook-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.locator('[data-om-choice="full"]').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'test@outlook.com|qa-password|qa-refresh-token|'+client+'|backup@example.com');
  await page.locator('[data-om="edit"]').click();
  assert(await page.locator('.outlook-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth));
  assert.equal(await page.locator('[data-om-field="email"]').evaluate(el=>getComputedStyle(el).fontSize),'16px');
  await page.locator('[data-om-cancel]').click();
 }
 await page.setViewportSize({width:1280,height:900});
 await page.mouse.move(1200,100);
 assert.equal(await page.locator('[data-outlook-mail] th').count(),4);
 assert(!await page.locator('[data-outlook-mail] thead').innerText().then(s=>s.includes('Trạng thái')||s.includes('Lần đọc gần nhất')));
 await page.locator('[data-om="copy"]').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'test@outlook.com');
 await page.locator('[data-om="copyRecovery"]').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'backup@example.com');
 await page.locator('[data-om="copyMenu"]').click();await page.locator('[data-om-choice="full"]').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'test@outlook.com|qa-password|qa-refresh-token|'+client+'|backup@example.com');
 await page.locator('[data-om="copyMenu"]').click();await page.locator('[data-om-choice="pass"]').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'test@outlook.com|qa-password');
 await page.locator('[data-om="copyAll"]').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'test@outlook.com|qa-password|qa-refresh-token|'+client+'|backup@example.com');
 await page.evaluate(()=>outlookTest.ownersTest(true));assert.equal(await page.locator('[data-om="owner"]').count(),2);assert.match(await page.locator('[data-outlook-mail]').innerText(),/Trùng mail · 2 TikTok/);assert(!await page.locator('[data-outlook-mail]').innerText().then(s=>s.includes('tt_unrelated')));
 await page.locator('[data-om="owner"]').first().click();await page.waitForSelector('#drawer[open]');assert.equal(await page.locator('#e-uid').inputValue(),'tt_owner_one');await page.locator('[data-act="closeDrawer"]').click();await page.evaluate(()=>outlookTest.ownersTest(false));
 await page.locator('[data-om="read"]').click();await page.waitForSelector('[data-om-messages] details');assert.equal(await page.locator('[data-om-messages] script').count(),0);await page.locator('[data-om-messages] summary').click();assert.match(await page.locator('[data-om-messages]').innerText(),/123456/);
 await page.locator('[data-om-cancel]').click();await page.locator('[data-om="edit"]').click();assert.equal(await page.locator('[data-om-field="refreshToken"]').getAttribute('type'),'password');
 await page.locator('[data-om-field="recoveryEmail"]').fill('changed@example.com');await page.locator('[data-om-submit]').click();await page.waitForFunction(()=>outlookTest.all()[0].recoveryEmail==='changed@example.com');
 await page.locator('[data-om="export"]').click();await page.locator('[data-om-consent]').check();const wait=page.waitForEvent('download');await page.locator('[data-om-submit]').click();const download=await wait;assert(fs.readFileSync(await download.path(),'utf8').includes('|changed@example.com'));
 await page.locator('[data-om="delete"]').click();await page.locator('[data-om-submit]').click();await page.waitForFunction(()=>outlookTest.all().length===0);
 assert.deepEqual(errors,[]);
});
