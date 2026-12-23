const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('./ig-tool/node_modules/playwright');
test('TikTok tab: isolated accounts, add/edit/import/export, permissions and trash restore',{timeout:60000},async t=>{
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1280,height:900},acceptDownloads:true});page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 html=html.replace('        boot();',`globalThis.tiktokTest={
 async setup(role='admin'){
 autoCheckBgEnabled=false;const records=new Map([['fb_sample',{uid:'fb_sample',platform:'facebook',status:'live'}],['ig_sample',{uid:'ig_sample',platform:'instagram',status:'new'}],['tt_sample',{uid:'tt_sample',platform:'tiktok',status:'new',email:'sample@example.com',sec:{pass:'qa-pass'}}]]),archives=[];let revision=1;
 cloudApi={membership:async()=>role,load:async()=>({resources:[...records.values()].map(data=>({uid:data.uid,data,revision})),meta:[]}),trashReady:async()=>true,trash:async()=>archives,
 restore:async id=>{const row=archives.find(r=>r.id===id);if(!row)throw Error('missing');records.set(row.uid,row.data);row.restored_at=new Date().toISOString()},
 apply:async(changes)=>{for(const c of changes){if(c.data===null){archives.push({id:'archive-'+archives.length,uid:c.uid,data:records.get(c.uid),deleted_at:new Date().toISOString()});records.delete(c.uid)}else records.set(c.uid,c.data)}return {resources:changes.map(c=>({uid:c.uid,revision:++revision})),meta:[{key:'daily',revision:++revision,data:{days:{}}}]}}
 };await loadSession({user:{id:'qa',email:'qa@example.com'}},true);
 },get,filtered,checkAccountLive};`);
 await page.route('**/*',async route=>{
 const u=new URL(route.request().url());if(u.hostname!=='localhost')return route.fulfill({body:'',contentType:'application/javascript'});
 if(u.pathname==='/')return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
 const relative=u.pathname.slice(1),allowed=['styles.css','supabase-store.js','supabase-config.js','ig-tool-ui.js','ig-tool-ui.css','domain-mail.js'];
 return route.fulfill({body:allowed.includes(relative)?fs.readFileSync(path.join(__dirname,relative)):'',contentType:relative.endsWith('.css')?'text/css':'application/javascript'});
 });
 await page.goto('http://localhost/#tiktok');await page.evaluate(()=>tiktokTest.setup());
 await page.waitForSelector('tr[data-uid="tt_sample"]');assert.equal(await page.locator('tr[data-uid="fb_sample"]').count(),0);
 assert.match(await page.locator('#tabs').innerText(),/Tất cả\s+1/);
 assert.equal(await page.locator('[data-act="checkOneLive"]').isVisible(),false);
 await page.locator('[data-act="show"][data-v="tt_sample|pass"]').click();assert(await page.locator('#tbl').innerText().then(s=>s.includes('qa-pass')));
 await page.locator('#btnAdd').click();await page.waitForSelector('#drawer[open]');assert.equal(await page.locator('#e-platform').inputValue(),'tiktok');
 await page.locator('#e-uid').fill('tt_added');await page.locator('#e-pass').fill('added-pass');await page.locator('#e-name').fill('Added TikTok');await page.locator('#eSave').click();
 await page.waitForSelector('tr[data-uid="tt_added"]');assert.equal(await page.evaluate(()=>tiktokTest.get('tt_added').platform),'tiktok');
 await page.locator('[data-act="open"][data-v="tt_added"]').click();await page.locator('#e-note').fill('Edited note');await page.locator('#eSave').click();
 await page.waitForFunction(()=>tiktokTest.get('tt_added')?.note==='Edited note');
 await page.locator('#q').fill('tt_added');assert.equal(await page.locator('tr[data-uid]').count(),1);await page.locator('#q').fill('');
 await page.locator('#btnExport').click();await page.locator('#xf').selectOption('csv');const downloadWait=page.waitForEvent('download');await page.locator('#dOk').click();const download=await downloadWait;
 const output=fs.readFileSync(await download.path(),'utf8');assert(output.includes('tt_added'));assert(!output.includes('fb_sample'));assert(!output.includes('ig_sample'));
 await page.locator('#btnImport').click();await page.locator('#paste').fill('uid,pass,name\ntt_import,imported-pass,Imported TikTok');await page.locator('#dOk').click();
 await page.waitForSelector('tr[data-uid="tt_import"]');assert.equal(await page.evaluate(()=>tiktokTest.get('tt_import').platform),'tiktok');
 await page.locator('[data-act="open"][data-v="tt_import"]').click();await page.locator('[data-act="del"]').click();await page.locator('#dOk').click();await page.waitForFunction(()=>!tiktokTest.get('tt_import'));
 await page.evaluate(()=>location.hash='#thung-rac');await page.locator('[data-act="restoreTrash"]').click();await page.locator('#dOk').click();await page.waitForFunction(()=>tiktokTest.get('tt_import')?.platform==='tiktok');
 await page.evaluate(()=>location.hash='#tai-khoan');await page.waitForSelector('tr[data-uid="fb_sample"]');assert.equal(await page.locator('tr[data-uid="tt_sample"]').count(),0);
 await page.evaluate(()=>location.hash='#tiktok');await page.waitForSelector('tr[data-uid="tt_sample"]');
 await page.screenshot({path:path.join(__dirname,'.local/tiktok-desktop.png')});
 assert.deepEqual(await page.evaluate(()=>tiktokTest.checkAccountLive(tiktokTest.get('tt_sample'))),{status:'unknown',reason:'TikTok chỉ hỗ trợ cập nhật trạng thái thủ công',plat:'tiktok'});
 await page.evaluate(()=>tiktokTest.setup('viewer'));assert.equal(await page.locator('#btnAdd').isDisabled(),true);
 assert.deepEqual(errors,[]);
});
