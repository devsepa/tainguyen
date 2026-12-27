/* Parse import text in memory only. This module does not store or send credentials. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OutlookFormat=api})(globalThis,function(){
 'use strict';
 const fields=['email','pass','refreshToken','clientId','recoveryEmail'];
 function parse(text){
  const items=[],errors=[],seen=new Set();
  for(const [index,raw] of String(text||'').replace(/^\ufeff/,'').split(/\r?\n/).entries()){
   if(!raw.trim())continue;
   const values=raw.split('|').map(x=>x.trim());
   if(index===0&&/^(mail|email)$/i.test(values[0])&&/^pass(word)?$/i.test(values[1]||''))continue;
   if(values.length!==5){errors.push({line:index+1,message:'Cần đúng 5 cột Mail|Pass|Refresh_token|Client_id|Recovery_email'});continue}
   const row=Object.fromEntries(fields.map((key,i)=>[key,values[i]]));
   row.email=row.email.toLowerCase();row.recoveryEmail=row.recoveryEmail.toLowerCase();
   if(!/^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/.test(row.email)||row.email.length>254){errors.push({line:index+1,message:'Email không hợp lệ'});continue}
   if(!row.pass||!row.refreshToken||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(row.clientId)){
    errors.push({line:index+1,message:'Thiếu mật khẩu/token hoặc Client ID không đúng định dạng UUID'});continue;
   }
   if(row.recoveryEmail&&!/^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/.test(row.recoveryEmail)){errors.push({line:index+1,message:'Recovery email không hợp lệ'});continue}
   if(seen.has(row.email)){errors.push({line:index+1,message:'Email trùng trong danh sách'});continue}
   seen.add(row.email);items.push(row);
  }
  return {items,errors};
 }
 // Preview exposes account identifiers only, never credential values.
 const preview=result=>({rows:result.items.map(row=>({email:row.email,recoveryEmail:row.recoveryEmail,password:'••••••',refreshToken:'••••••',clientId:'••••••'})),errors:result.errors});
 return {parse,preview};
});
