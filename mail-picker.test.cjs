const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('./ig-tool/node_modules/playwright');
test('shared account mail picker supports types, touch, keyboard, matching unused mail and five-column paste',{timeout:60000},async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});const page=await context.newPage();page.setDefaultTimeout(7000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 html=html.replace('        boot();',`globalThis.pickerTest={async setup(){
 autoCheckBgEnabled=false;
 const data=[{uid:'tt_account',platform:'tiktok',email:'own@outlook.com',status:'live'},{uid:'fb_account',platform:'facebook',status:'live'},{uid:'ig_account',platform:'instagram',status:'live'},
 {uid:'mail_own',platform:'outlook',email:'own@outlook.com',sec:{pass:'own-pass'}},{uid:'mail_outlook',platform:'outlook',email:'free@hotmail.com',sec:{pass:'outlook-pass'}},
 {uid:'mail_gmail',platform:'gmail',email:'free@gmail.com',sec:{pass:'gmail-pass'}},{uid:'mail_cloud',platform:'gmail',email:'free@example.com',sec:{pass:'cloud-pass'}},
 {uid:'mail_legacy',platform:'gmail',email:'old@outlook.com',sec:{pass:'legacy-pass'}},{uid:'mail_edu',platform:'gmail',email:'student@school.edu',sec:{pass:'edu-pass'}}];
 const records=new Map(data.map(a=>[a.uid,a]));let revision=1;
 cloudApi={membership:async()=>'admin',load:async()=>({resources:[...records.values()].map(data=>({uid:data.uid,data,revision})),meta:[]}),apply:async changes=>{for(const c of changes)records.set(c.uid,c.data);return {resources:changes.map(c=>({uid:c.uid,revision:++revision})),meta:[{key:'daily',revision:++revision}]}}};
 await loadSession({user:{id:'qa',email:'qa@example.com'}},true);
 },open:openAccount,get};`);
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='localhost')return r.fulfill({body:'',contentType:'application/javascript'});if(u.pathname==='/')return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});const name=u.pathname.slice(1),allowed=['styles.css','supabase-store.js','supabase-config.js','ig-tool-ui.js','ig-tool-ui.css','domain-mail.js'];return r.fulfill({body:allowed.includes(name)?fs.readFileSync(path.join(__dirname,name)):'',contentType:name.endsWith('.css')?'text/css':'application/javascript'})});
 await page.goto('http://localhost/#tiktok');await page.evaluate(()=>pickerTest.setup());
 for(const uid of ['tt_account','fb_account','ig_account']){
  await page.evaluate(uid=>pickerTest.open(uid),uid);await page.locator('#drawer[open]').waitFor();
  await page.locator('#ePickMailSearch').tap();assert.equal(await page.locator('[data-mail-pick]').count(),6);
  if(uid==='tt_account')assert.match(await page.locator('[data-mail-pick="own@outlook.com"]').innerText(),/chưa dùng/);
  await page.locator('#ePickMailType').selectOption('outlook');assert.equal(await page.locator('[data-mail-pick]').count(),3);
  await page.locator('[data-mail-pick="free@hotmail.com"]').tap();assert.equal(await page.locator('#e-email').inputValue(),'free@hotmail.com');assert.equal(await page.locator('#e-mailpass').inputValue(),'outlook-pass');
  await page.locator('#ePickMailSearch').fill('');await page.locator('#ePickMailType').selectOption('gmail');assert.equal(await page.locator('[data-mail-pick]').count(),1);
  await page.locator('#ePickUnusedMail').tap();assert.equal(await page.locator('#e-email').inputValue(),'free@gmail.com');assert.equal(await page.locator('#e-mailpass').inputValue(),'gmail-pass');
  await page.locator('#ePickMailSearch').fill('');await page.locator('#ePickMailType').selectOption('cloud');await page.locator('[data-mail-pick="free@example.com"]').tap();assert.equal(await page.locator('#e-mailpass').inputValue(),'cloud-pass');
  await page.locator('#ePickMailSearch').fill('');await page.locator('#ePickMailType').selectOption('edu');assert.equal(await page.locator('[data-mail-pick]').count(),1);await page.locator('[data-mail-pick="student@school.edu"]').tap();assert.equal(await page.locator('#e-mailpass').inputValue(),'edu-pass');
  await page.locator('#ePickMailSearch').fill('no-match');assert.equal(await page.locator('#ePickUnusedMail').isDisabled(),true);
  await page.locator('#e-email').fill('paste@example.com|pass-only|never-copy-token|client|backup@example.com');assert.equal(await page.locator('#e-mailpass').inputValue(),'pass-only');
  await page.locator('[data-act="closeDrawer"]').click();
 }
 await page.setViewportSize({width:1280,height:900});await page.mouse.move(1200,100);await page.evaluate(()=>pickerTest.open('tt_account'));
 await page.locator('#ePickMailSearch').fill('');await page.locator('#ePickMailType').selectOption('gmail');await page.locator('#ePickMailSearch').focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');assert.equal(await page.locator('#e-email').inputValue(),'free@gmail.com');
 await page.locator('#eSave').click();await page.waitForFunction(()=>pickerTest.get('tt_account').email==='free@gmail.com');assert.equal(await page.evaluate(()=>pickerTest.get('tt_account').sec.mailpass),'gmail-pass');
 assert.deepEqual(errors,[]);
});
