// No admin credentials in client code. Default Supabase server secrets stay here.
const base=Deno.env.get('SUPABASE_URL')!;
const adminKey=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const publicKey=JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}').default||Deno.env.get('SUPABASE_ANON_KEY')!;
const allowedOrigins=new Set((Deno.env.get('ALLOWED_ORIGIN')||'https://deediaoyeh.github.io,https://deediao.tw').split(',').map(v=>v.trim())); // https://your-name.github.io (origin only)
const error=(status:number,message:string)=>Object.assign(new Error(message),{status});
const userOK=(s:unknown)=>typeof s==='string'&&/^[a-z][a-z0-9._-]{2,39}$/.test(s);
const passOK=(s:unknown)=>typeof s==='string'&&s.length>=12&&s.length<=128;
const password=()=>Array.from(crypto.getRandomValues(new Uint8Array(18)),x=>x.toString(16).padStart(2,'0')).join('');
async function request(path:string,{method='GET',data,token=adminKey,admin=true}:{method?:string,data?:unknown,token?:string,admin?:boolean}={}){
 const r=await fetch(base+path,{method,headers:{apikey:admin?adminKey:publicKey,...((admin&&!adminKey.startsWith('sb_secret_'))||(!admin&&token!==publicKey)?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',Prefer:'return=representation'},body:data===undefined?undefined:JSON.stringify(data)});
 const text=await r.text();let value:any=null;try{value=JSON.parse(text);}catch{}
 if(!r.ok)throw Object.assign(new Error(value?.message||value?.msg||value?.error_description||'雲端操作失敗'),{upstream:r.status,detail:value});return value;
}
function validate(rows:any){if(!Array.isArray(rows)||!rows.length||rows.length>50)throw error(400,'每批限 1–50 位學生。');const seen=new Set();return rows.map((r:any,i:number)=>{const username=String(r?.username||'').trim().toLowerCase(),name=String(r?.name||username).trim(),className=String(r?.className||'').trim(),seat=String(r?.seat||'').trim(),given=String(r?.password||'');const errors=[];if(!userOK(username))errors.push('帳號須為英文字母開頭，3–40 字，限英文、數字、點、底線及連字號');if(seen.has(username))errors.push('檔案內重複帳號');seen.add(username);if(given&&!passOK(given))errors.push('初始密碼需為 12–128 字');if(name.length>100||className.length>60||seat.length>20)errors.push('姓名、班級或座號過長');return{line:i+2,username,name,className,seat,password:given,generated:!given,errors};});}
const knownIds=new Set(['fern','light','classics','cup','carpet','landscape','timepiece','flowers','pillow','earth','starlight','stories']);
function validState(s:any){return s&&s.version===1&&Number.isSafeInteger(s.coins)&&s.coins>=0&&typeof s.cat==='string'&&s.cat.length<=12&&Array.isArray(s.owned)&&s.owned.length<=12&&s.owned.every((x:string)=>knownIds.has(x))&&s.decor&&typeof s.decor==='object'&&Object.values(s.decor).every(x=>s.owned.includes(x))&&Array.isArray(s.notes)&&s.notes.length<=2000&&s.notes.every((n:any)=>typeof n.id==='string'&&typeof n.title==='string'&&n.title.length<=100&&typeof n.body==='string'&&n.body.length<=10000&&Number.isFinite(n.at))&&Array.isArray(s.sessions)&&s.sessions.length<=50000&&s.sessions.every((n:any)=>typeof n.id==='string'&&typeof n.task==='string'&&n.task.length<=80&&Number.isFinite(n.at)&&Number.isInteger(n.minutes)&&n.minutes>=0&&n.minutes<=180&&['done','cancelled'].includes(n.status))&&Array.isArray(s.transactions)&&s.transactions.length<=100000&&Number.isInteger(s.selected)&&s.selected>=1&&s.selected<=180&&typeof s.noteGift==='boolean'&&(!s.active||(typeof s.active.id==='string'&&typeof s.active.task==='string'&&s.active.task.length<=80&&Number.isFinite(s.active.end)&&Number.isFinite(s.active.remaining)&&s.active.remaining>=0&&Number.isFinite(s.active.duration)&&s.active.duration>0&&Number.isInteger(s.active.minutes)&&s.active.minutes>=1&&s.active.minutes<=180&&['running','paused'].includes(s.active.status)));}
Deno.serve(async req=>{
 const requestOrigin=req.headers.get('origin')||'';const cors={'Access-Control-Allow-Origin':allowedOrigins.has(requestOrigin)?requestOrigin:'','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
 const send=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});
 if(!allowedOrigins.has(requestOrigin))return send(403,{error:'網站來源未設定或不允許。'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});if(req.method!=='POST')return send(405,{error:'只接受 POST'});
 try{
  const reader=req.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
  if(reader)while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>2200000){await reader.cancel();throw error(413,'資料過大。');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  let input;try{input=JSON.parse(new TextDecoder().decode(bytes));}catch{throw error(400,'JSON 格式錯誤。');}
  const {path,method='GET',data={}}=input;
  if(path==='/api/setup'&&method==='POST'){
   if(typeof data.token!=='string'||data.token.length<32||!passOK(data.password)||typeof data.email!=='string'||data.email.length>254||!data.email.includes('@'))throw error(400,'請輸入有效啟用碼、Email 與至少 12 字密碼。');
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.token))),v=>v.toString(16).padStart(2,'0')).join('');
   const invites=await request('/rest/v1/qs_setup_invites?token_hash=eq.'+hash+'&status=eq.pending&expires_at=gt.'+encodeURIComponent(new Date().toISOString()),{method:'PATCH',data:{status:'processing'}});
   const invite=invites?.[0];if(!invite)throw error(403,'啟用碼已使用、已過期或不正確。');
   let createdId:string|undefined;
   try{
    const created=await request('/auth/v1/admin/users',{method:'POST',data:{email:data.email.trim().toLowerCase(),password:data.password,email_confirm:true}});createdId=created.id;
    await request('/rest/v1/qs_profiles',{method:'POST',data:{id:created.id,username:invite.username,name:String(data.name||'老師').trim().slice(0,100),role:'teacher',must_change:false}});
    await request('/rest/v1/qs_setup_invites?token_hash=eq.'+hash,{method:'PATCH',data:{status:'used'}});
    return send(201,{ok:true});
   }catch{
    let clean=true;if(createdId)try{await request('/auth/v1/admin/users/'+createdId,{method:'DELETE'});}catch{clean=false;}
    if(clean)await request('/rest/v1/qs_setup_invites?token_hash=eq.'+hash,{method:'PATCH',data:{status:'pending'}});
    throw error(400,'啟用未完成，請確認此 Email 尚未建立帳號，或稍後重試。');
   }
  }
  const token=req.headers.get('authorization')?.replace(/^Bearer /,'');if(!token)throw error(401,'請先登入。');
  let identity:any;try{identity=await request('/auth/v1/user',{token,admin:false});}catch{throw error(401,'登入已過期，請重新登入。');}
  const profiles=await request('/rest/v1/qs_profiles?id=eq.'+identity.id+'&select=*');const profile=profiles[0];if(!profile||profile.disabled)throw error(403,'此帳號尚未啟用或已停用。');
  const allowed=await request('/rest/v1/rpc/qs_session_allowed',{method:'POST',data:{},token,admin:false});if(!allowed)throw error(401,'帳號驗證已更新，請以新密碼重新登入。');
  const current=()=>({user:{id:profile.id,username:profile.username,name:profile.name,className:profile.class_name,seat:profile.seat,role:profile.role,mustChange:profile.must_change},csrf:''});
  if(path==='/api/me')return send(200,current());
  if(path==='/api/password'&&method==='POST'){
   if(!passOK(data.password)||data.password===data.current)throw error(400,'新密碼需為 12–128 字，且與目前密碼不同。');
   if(typeof data.current!=='string'||data.current.length>128)throw error(400,'目前密碼格式有誤。');
   let check:any;try{check=await request('/auth/v1/token?grant_type=password',{method:'POST',data:{email:identity.email,password:data.current},admin:false,token:publicKey});}catch{throw error(403,'目前密碼不正確。');}
   if(check.user?.id!==profile.id)throw error(403,'驗證失敗。');
   await request('/auth/v1/admin/users/'+profile.id,{method:'PUT',data:{password:data.password}});
   await request('/rest/v1/qs_profiles?id=eq.'+profile.id,{method:'PATCH',data:{must_change:false,session_valid_after:new Date().toISOString()}});
   // The browser signs in again with the new password; old sessions cannot pass qs_session_allowed.
   return send(200,{ok:true});
  }
  if(profile.must_change)throw error(403,'請先更換初始密碼。');
  if(path==='/api/state'&&method==='GET'){const rows=await request('/rest/v1/qs_progress?user_id=eq.'+profile.id+'&select=data,revision',{token,admin:false});return send(200,rows[0]||{data:null,revision:0});}
  if(path==='/api/state'&&method==='PUT'){
   if(!validState(data.data)||!Number.isSafeInteger(data.revision)||data.revision<0)throw error(400,'書房資料格式有誤。');
   try{const revision=await request('/rest/v1/rpc/qs_save_state',{method:'POST',data:{new_data:data.data,expected_revision:data.revision},token,admin:false});return send(200,{revision});}catch(e:any){if(e.detail?.code==='40001')throw error(409,'另一個裝置已有更新，請先載入雲端版本。');throw e;}
  }
  if(profile.role!=='teacher')throw error(403,'此功能僅限老師。');
  const audit=async(event:string,target:string)=>request('/rest/v1/qs_audit',{method:'POST',data:{teacher_id:profile.id,event,target}});
  if(path==='/api/teacher/students'){const students=await request('/rest/v1/rpc/qs_teacher_students',{method:'POST',data:{},token,admin:false});return send(200,{students});}
  if(path==='/api/teacher/preview'||path==='/api/teacher/import'){
   const rows=validate(data.rows);const names=rows.map((r:any)=>r.username).filter(userOK);const existing=names.length?await request('/rest/v1/qs_profiles?select=username&username=in.('+names.join(',')+')'):[];for(const row of rows)if(existing.some((e:any)=>e.username===row.username))row.errors.push('帳號已存在，不會覆寫');
   if(path==='/api/teacher/preview')return send(200,{valid:rows.every((r:any)=>!r.errors.length),rows:rows.map(({password,...r}:any)=>r)});
   if(rows.some((r:any)=>r.errors.length))throw error(400,'名冊含重複或格式錯誤，請重新預覽。');
   const credentials=[],failures=[];
   for(const row of rows){let createdId:string|undefined;try{
    const initial=row.password||password();const created=await request('/auth/v1/admin/users',{method:'POST',data:{email:row.username+'@students.quiet-study.invalid',password:initial,email_confirm:true}});createdId=created.id;
    await request('/rest/v1/qs_profiles',{method:'POST',data:{id:created.id,username:row.username,name:row.name,class_name:row.className,seat:row.seat,role:'student',teacher_id:profile.id,must_change:true}});
    credentials.push({username:row.username,password:initial,name:row.name,className:row.className,seat:row.seat});
   }catch{if(createdId){try{await request('/auth/v1/admin/users/'+createdId,{method:'DELETE'});}catch{failures.push({username:row.username,error:'未完成且清理失敗，請在 Supabase 後台刪除此 Auth 帳號後重試。'});continue;}}failures.push({username:row.username,error:'建立失敗（可能帳號已存在或服務忙碌），請檢查後台再重試。'});}}
   try{await audit('import',String(credentials.length));}catch{}
   return send(200,{credentials,failures});
  }
  const match=String(path).match(/^\/api\/teacher\/students\/([0-9a-f-]+)\/(reset|disable|delete)$/);
  if(match&&method==='POST'){
   const id=match[1],action=match[2],rows=await request('/rest/v1/qs_profiles?id=eq.'+id+'&teacher_id=eq.'+profile.id+'&role=eq.student&select=*');const target=rows[0];if(!target)throw error(404,'找不到學生。');
   if(action==='reset'){const initial=password();await request('/rest/v1/qs_profiles?id=eq.'+id,{method:'PATCH',data:{must_change:true,session_valid_after:new Date().toISOString()}});await request('/auth/v1/admin/users/'+id,{method:'PUT',data:{password:initial}});try{await audit('reset',id);}catch{}return send(200,{username:target.username,password:initial});}
   if(action==='disable'){await request('/rest/v1/qs_profiles?id=eq.'+id,{method:'PATCH',data:{disabled:!!data.disabled,session_valid_after:new Date().toISOString()}});}
   if(action==='delete'){await request('/auth/v1/admin/users/'+id,{method:'DELETE'});}
   try{await audit(action,id);}catch{}return send(200,{ok:true});
  }
  throw error(404,'找不到此功能。');
 }catch(e:any){return send(e.status||500,{error:e.status?e.message:'雲端操作未完成，請稍後再試或檢查 Supabase 設定。'});}
});
