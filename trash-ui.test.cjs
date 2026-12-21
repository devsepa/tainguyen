const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const {test}=require('node:test');
// Reuse the existing UI harness without executing unrelated feature tests.
const source=fs.readFileSync(path.join(__dirname,'cloud-ui.test.cjs'),'utf8').split('const session=')[0];
const harness=new Function('require','__dirname',source+';return harness;')(require,__dirname);
const session={user:{id:'allowed',email:'test@example.com'}};
const snapshot=()=>({resources:[{uid:'181',revision:1,data:{uid:'181',status:'new'}}],meta:[]});
test('deletion fails closed before any cloud write if archive feature is missing',async()=>{
 const h=harness();let writes=0;h.t.setup({membership:async()=>'admin',load:async()=>snapshot(),apply:async()=>{writes++;throw Error('must not write')}});
 await h.t.loadSession(session);assert.equal(await h.t.commit([],['181']),false);assert.equal(writes,0);assert(h.t.get('181'));assert.match(h.node('#toast').innerHTML,/bị chặn/);
});
test('deletion also fails closed when archive readiness returns false',async()=>{
 const h=harness();let writes=0;h.t.setup({membership:async()=>'admin',load:async()=>snapshot(),trashReady:async()=>false,apply:async()=>{writes++}});
 await h.t.loadSession(session);assert.equal(await h.t.commit([],['181']),false);assert.equal(writes,0);
});
test('protected deletion waits for server confirmation and leaves UI record on failure',async()=>{
 const h=harness();h.t.setup({membership:async()=>'admin',load:async()=>snapshot(),trashReady:async()=>true,apply:async()=>{throw Error('archive insert failed')}});
 await h.t.loadSession(session);assert.equal(await h.t.commit([],['181']),false);assert(h.t.get('181'));
});
