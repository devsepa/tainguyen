const {test}=require('node:test'),assert=require('node:assert/strict');
const {create}=require('./supabase-store.js');
test('trash API pages archived rows and restores by archive ID',async()=>{
 const calls=[];const api=create({url:'https://example.supabase.co',key:'sb_publishable_test',pageSize:2,fetch:async(url,o)=>{calls.push({url,o});return {ok:true,status:200,json:async()=>url.includes('/rpc/')?{uid:'fb1'}:[]}}});
 assert.deepEqual(await api.trash(),[]);await api.restore('archive-id');
 assert(calls[0].url.includes('mxh_resource_trash'));assert(calls[1].url.endsWith('rpc/mxh_restore'));assert.deepEqual(JSON.parse(calls[1].o.body),{archive_id:'archive-id'});
});
