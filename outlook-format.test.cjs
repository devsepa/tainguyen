const {test}=require('node:test'),assert=require('node:assert/strict'),{parse,preview}=require('./outlook-format.js');
const client='12345678-1234-4234-8234-123456789abc';
test('accepts the exact five-column format and preserves credentials in memory',()=>{
 const result=parse('Mail|Pass|Refresh_token|Client_id|Recovery_email\nTEST@outlook.com|sample-pass|sample-refresh|'+client+'|backup@example.com');
 assert.equal(result.items.length,1);assert.equal(result.items[0].email,'test@outlook.com');assert.equal(result.items[0].refreshToken,'sample-refresh');assert.equal(result.items[0].clientId,client);assert.equal(result.items[0].recoveryEmail,'backup@example.com');assert.deepEqual(result.errors,[]);
});
test('masked preview does not expose password, refresh token, or client ID',()=>{
 const result=preview(parse('test@outlook.com|sample-pass|sample-refresh|'+client+'|'));
 const text=JSON.stringify(result);for(const value of ['sample-pass','sample-refresh',client])assert(!text.includes(value));assert.equal(result.rows[0].recoveryEmail,'');
});
test('invalid and duplicate rows report line numbers without echoing input',()=>{
 const result=parse('invalid|private-password|private-token|bad|\ntest@outlook.com|p|r|'+client+'|\ntest@outlook.com|p2|r2|'+client+'|');
 assert.equal(result.items.length,1);assert.deepEqual(result.errors.map(e=>e.line),[1,3]);assert(!JSON.stringify(result.errors).includes('private-'));
});
test('rejects extra separators, invalid client IDs and recovery addresses',()=>{
 for(const line of ['test@outlook.com|p|r|'+client+'|backup|extra','test@outlook.com|p|r|not-uuid|','test@outlook.com|p|r|'+client+'|not-email'])assert.equal(parse(line).errors.length,1);
});
