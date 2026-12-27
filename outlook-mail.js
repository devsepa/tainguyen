(function(root){
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const errors={unauthorized:'Phiên đăng nhập hết hạn. Hãy đăng nhập lại.',owner_only:'Chỉ chủ kho được đọc Outlook.',oauth_required:'Thiếu Refresh token hoặc Client ID.',reconnect_required:'Microsoft không chấp nhận phiên OAuth. Cần cấp lại token và cập nhật trong mục Sửa.',client_configuration_required:'Client ID yêu cầu cấu hình ứng dụng Microsoft bổ sung.',mail_permission_required:'Ứng dụng chưa có quyền đọc thư Microsoft Graph Mail.Read.',rate_limited:'Microsoft giới hạn yêu cầu. Hãy chờ rồi tải lại.',database_unavailable:'Dịch vụ lưu token chưa sẵn sàng.',not_found:'Tài khoản không còn trong kho.'};
 errors.refresh_token_invalid='Microsoft báo AADSTS70000: Refresh token không hợp lệ. Vào Sửa và nhập lại đúng cặp Refresh token + Client ID được cấp cùng nhau.';
 function mount(host,ctx){
  let query='',dead=false;const dialogs=new Set();
  function dialog(title,body,submit){
   const d=document.createElement('dialog');d.className='outlook-dialog';dialogs.add(d);d.innerHTML='<h2>'+esc(title)+'</h2><form>'+body+'<p class="err" data-om-error hidden></p><div class="actions"><button type="button" data-om-cancel>Đóng</button>'+(submit?'<button class="primary" data-om-submit>Lưu</button>':'')+'</div></form>';
   document.body.append(d);d.querySelector('[data-om-cancel]').onclick=()=>d.close();
   d.addEventListener('close',()=>{dialogs.delete(d);d.innerHTML='';d.remove()},{once:true});
   if(submit)d.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=d.querySelector('[data-om-submit]'),error=d.querySelector('[data-om-error]');if(b.disabled)return;b.disabled=true;error.hidden=true;try{if(await submit(d)!==false)d.close()}catch(ex){if(d.isConnected){error.textContent=ex.message||'Không lưu được. Hãy thử lại.';error.hidden=false}}finally{if(b.isConnected)b.disabled=false}};
   d.showModal();return d;
  }
  const fields=[['email','Mail'],['pass','Pass'],['refreshToken','Refresh token'],['clientId','Client ID'],['recoveryEmail','Recovery email']];
  function editor(uid){
   if(!ctx.canWrite())return ctx.toast('Không có quyền chỉnh sửa','error');
   const old=ctx.rows().find(r=>r.uid===uid),sec=old?.sec||{};
   dialog(old?'Sửa Outlook / Hotmail':'Thêm Outlook / Hotmail',fields.map(([k,label])=>'<label style="margin-top:12px">'+label+'<input data-om-field="'+k+'" type="'+(['pass','refreshToken','clientId'].includes(k)?'password':k.includes('Email')||k==='email'?'email':'text')+'" value="'+esc(k==='email'||k==='recoveryEmail'?old?.[k]:sec[k])+'" '+(k==='email'?'required':'')+' autocomplete="off" '+(k==='refreshToken'?'maxlength="16000"':'maxlength="1000"')+'></label>').join('')+'<label style="display:flex;gap:8px;margin-top:12px"><input type="checkbox" data-om-reveal>Hiện thông tin</label>',async d=>{
    const row=Object.fromEntries(fields.map(([k])=>[k,d.querySelector('[data-om-field="'+k+'"]').value.trim()]));
    const result=OutlookFormat.parse(fields.map(([k])=>row[k]).join('|'));if(result.errors.length)throw Error(result.errors[0].message);
    if(await ctx.save(result.items,old)===false)return false;ctx.toast('Đã lưu Outlook / Hotmail');
   });
   const d=[...dialogs].at(-1);d.querySelector('[data-om-reveal]').onchange=e=>d.querySelectorAll('[data-om-field]').forEach(i=>{if(['pass','refreshToken','clientId'].includes(i.dataset.omField))i.type=e.target.checked?'text':'password'});
  }
  function importRows(){
   if(!ctx.canWrite())return ctx.toast('Không có quyền nhập dữ liệu','error');
   const d=dialog('Nhập Outlook / Hotmail','<p class="muted">Mỗi dòng: Mail|Pass|Refresh_token|Client_id|Recovery_email. Để trống cột cuối nếu chưa có email khôi phục.</p><label>Dán danh sách<textarea rows="7" data-om-paste autocomplete="off" spellcheck="false"></textarea></label><label style="margin-top:12px">Hoặc chọn file TXT<input type="file" accept=".txt" data-om-file></label><p data-om-preview class="muted"></p>',async d=>{
    const result=OutlookFormat.parse(d.querySelector('[data-om-paste]').value);if(result.errors.length)throw Error('Dòng '+result.errors[0].line+': '+result.errors[0].message);if(!result.items.length)throw Error('Chưa có dòng hợp lệ');
    if(await ctx.save(result.items)===false)return false;ctx.toast('Đã lưu '+result.items.length+' tài khoản');
   });
   const preview=()=>{const r=OutlookFormat.parse(d.querySelector('[data-om-paste]').value);d.querySelector('[data-om-preview]').textContent=r.items.length+' dòng hợp lệ'+(r.errors.length?' · '+r.errors.length+' dòng lỗi':'')+'. Email đã có sẽ được cập nhật sau khi bấm Lưu.'};
   d.querySelector('[data-om-paste]').oninput=preview;
   d.querySelector('[data-om-file]').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>5000000)throw Error('File quá lớn (tối đa 5 MB)');d.querySelector('[data-om-paste]').value=await file.text();preview()}catch(ex){ctx.toast(ex.message,'error')}};
  }
  function exportRows(){
   dialog('Xuất Outlook / Hotmail','<p>File TXT chứa đầy đủ mật khẩu và token của các tài khoản đang lọc.</p><label style="display:flex;gap:8px"><input type="checkbox" data-om-consent required>Tôi muốn xuất đầy đủ thông tin</label>',async()=>{const rows=visible();if(!rows.length)throw Error('Không có tài khoản để xuất');await ctx.export(rows.map(a=>[a.email,a.sec?.pass||'',a.sec?.refreshToken||'',a.sec?.clientId||'',a.recoveryEmail||''].join('|')).join('\r\n'));});
  }
  const visible=()=>ctx.rows().filter(a=>[a.email,a.recoveryEmail,a.note].join(' ').toLowerCase().includes(query.toLowerCase()));
  const formatRow=a=>[a.email,a.sec?.pass||'',a.sec?.refreshToken||'',a.sec?.clientId||'',a.recoveryEmail||''].join('|');
  function ownersCell(a){
   const owners=ctx.owners?.(a.email)||[];
   return owners.length?'<span class="pill" style="--c:'+(owners.length>1?'#e5b53b':'#25f4ee')+'">'+(owners.length>1?'Trùng mail · '+owners.length+' TikTok':'Đã gắn TikTok')+'</span>'+owners.map(owner=>'<button class="link mono" style="display:block;margin-top:5px" data-om="owner" data-owner="'+esc(owner.uid)+'" title="Xem tài khoản TikTok sở hữu mail">TikTok · @'+esc(String(owner.uid).replace(/^@/,''))+'</button>').join(''):'<span class="muted">Chưa gắn TikTok</span>';
  }
  function render(){
   if(dead)return;
   const tap=(a,action,text)=>'<button class="link mono" data-om="'+action+'" data-uid="'+esc(a.uid)+'" title="Chạm để sao chép" style="text-align:left;overflow-wrap:anywhere;white-space:normal">'+esc(text)+'</button>';
   host.innerHTML='<section class="panel"><h2>Outlook / Hotmail ('+ctx.rows().length+')</h2><p class="muted">Chạm Mail hoặc Recovery email để sao chép. Chọn Sao chép để lấy Mail|Pass hoặc đủ 5 cột.</p><div class="tools"><input data-om-search placeholder="Tìm mail hoặc email khôi phục" value="'+esc(query)+'"><button data-om="add" '+(ctx.canWrite()?'':'disabled')+'>Thêm</button><button data-om="import" '+(ctx.canWrite()?'':'disabled')+'>Nhập 5 cột</button><button data-om="export">Xuất TXT</button><button data-om="copyAll">Chép danh sách 5 cột</button></div><div class="tablewrap" style="margin-top:14px"><table><thead><tr><th>Mail</th><th>Recovery email</th><th>TikTok sở hữu mail</th><th>Thao tác</th></tr></thead><tbody>'+visible().map(a=>'<tr><td>'+tap(a,'copy',a.email)+'</td><td>'+(a.recoveryEmail?tap(a,'copyRecovery',a.recoveryEmail):'—')+'</td><td>'+ownersCell(a)+'</td><td style="white-space:normal;min-width:200px"><div style="display:flex;flex-wrap:wrap;gap:5px"><button data-om="read" data-uid="'+esc(a.uid)+'">Đọc thư</button><button data-om="copyMenu" data-uid="'+esc(a.uid)+'">Sao chép</button><button data-om="edit" data-uid="'+esc(a.uid)+'" '+(ctx.canWrite()?'':'disabled')+'>Sửa</button><button data-om="delete" data-uid="'+esc(a.uid)+'" '+(ctx.canWrite()?'':'disabled')+'>Xoá</button></div></td></tr>').join('')+'</tbody></table></div>'+(visible().length?'':'<p class="empty">Chưa có tài khoản Outlook / Hotmail phù hợp.</p>')+'</section>';
   host.querySelectorAll('tbody tr').forEach(tr=>Array.from(tr.children).forEach((td,i)=>td.dataset.label=['Mail','Recovery email','TikTok sở hữu mail','Thao tác'][i]));
   host.querySelector('[data-om-search]').oninput=e=>{query=e.target.value;const pos=e.target.selectionStart;render();const input=host.querySelector('[data-om-search]');input.focus();input.setSelectionRange(pos,pos)};
   host.onclick=async e=>{
    const b=e.target.closest('[data-om]');if(!b||b.disabled)return;
    const a=ctx.rows().find(a=>a.uid===b.dataset.uid);
    try{
     if(b.dataset.om==='add')return editor();if(b.dataset.om==='import')return importRows();if(b.dataset.om==='export')return exportRows();
     if(b.dataset.om==='copyAll')return ctx.copy(visible().map(formatRow).join('\r\n'),'Đã sao chép danh sách đủ 5 cột');
     if(b.dataset.om==='owner')return ctx.openOwner?.(b.dataset.owner);
     if(!a)throw Error('Không tìm thấy tài khoản');
     if(b.dataset.om==='edit')return editor(a.uid);
     if(b.dataset.om==='copy')return ctx.copy(a.email,'Đã sao chép email');
     if(b.dataset.om==='copyRecovery')return ctx.copy(a.recoveryEmail,'Đã sao chép email khôi phục');
     if(b.dataset.om==='copyMenu'){
      const d=dialog('Sao chép '+a.email,'<p class="muted">Chọn định dạng cần sao chép</p><div style="display:grid;gap:8px"><button type="button" data-om-choice="pass">Mail|Pass</button><button type="button" data-om-choice="full">Mail|Pass|Refresh_token|Client_id|Recovery_email</button></div>');
      for(const option of d.querySelectorAll('[data-om-choice]'))option.onclick=async()=>{try{await ctx.copy(option.dataset.omChoice==='full'?formatRow(a):[a.email,a.sec?.pass||''].join('|'),'Đã sao chép');d.close()}catch{ctx.toast('Không sao chép được. Hãy thử lại.','error')}};
      return;
     }
     if(b.dataset.om==='copyPass')return ctx.copy([a.email,a.sec?.pass||''].join('|'),'Đã sao chép Mail|Pass');
     if(b.dataset.om==='copyFull')return ctx.copy(formatRow(a),'Đã sao chép đủ 5 cột');
     if(b.dataset.om==='delete')return dialog('Chuyển vào thùng rác','<p>'+esc(a.email)+' sẽ được giữ trong thùng rác để khôi phục.</p>',async()=>{if(await ctx.remove(a.uid)===false)return false;ctx.toast('Đã chuyển vào thùng rác')});
     if(b.dataset.om==='read'){
      const d=dialog('Hộp thư '+a.email,'<p data-om-status>Đang đọc thư…</p><div data-om-messages></div>');
      const read=async()=>{const status=d.querySelector('[data-om-status]');if(!status)return;status.textContent='Đang đọc thư…';try{const result=await ctx.read(a.uid);if(!d.open)return;status.textContent='20 thư mới nhất · '+new Date().toLocaleTimeString('vi-VN');d.querySelector('[data-om-messages]').innerHTML=result.messages.map(m=>'<details class="panel" style="margin-top:10px"><summary>'+esc(m.subject||'(Không có tiêu đề)')+'</summary><p class="muted">'+esc(m.from)+' · '+esc(m.received_at||'')+'</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(m.body)+'</pre></details>').join('')||'<p>Hộp thư đang trống.</p>'}catch(ex){if(d.open)status.textContent=errors[ex.code]||ex.message||'Không đọc được hộp thư'}};
      const button=document.createElement('button');button.type='button';button.textContent='Tải lại thư';button.onclick=async()=>{button.disabled=true;try{await read()}finally{button.disabled=false}};d.querySelector('form').prepend(button);await read();
     }
    }catch(ex){ctx.toast(ex.message||'Thao tác thất bại','error')}
   };
  }
  render();return {render,editor,importRows,exportRows,destroy(){dead=true;for(const d of dialogs)d.close();host.onclick=null}};
 }
 root.OutlookMail={mount};
})(globalThis);
