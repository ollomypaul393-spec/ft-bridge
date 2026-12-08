'use strict';
/* =====================================================================================
   Security centre (admins only): signed-in devices, lockouts, staff access, working hours,
   sign-in history and the activity log. Plus the Cameras page (CCTV).
   Everything here is checked again by the server — workers get "Admins only".
   ===================================================================================== */
let secData=null,secTab='devices',secErr='',secTimer=null,secLoading=false;
const secAgo=t=>{if(!t)return '—';const m=Math.round((Date.now()-t)/60000);if(m<1)return 'just now';if(m<60)return m+' min ago';const h=Math.round(m/60);if(h<24)return h+' h ago';return new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'})};
const secTime=t=>t?new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
async function secLoad(){
  if(!window.ftApi||secLoading)return;secLoading=true;
  try{secData=await window.ftApi('/api/security/overview');secErr=''}catch(e){secErr=e.message||'Could not load'}
  secLoading=false;if(route()==='access')render();
}
VIEWS.access=()=>{
  if(!inAdmin())return adminOnly();
  if(!window.FT_STANDALONE)return `<div class="card"><h3>Security</h3><p class="muted">The security centre works in the online app (your Render address).</p></div>`;
  if(!secData&&!secErr){secLoad();return '<div class="empty">Loading security…</div>'}
  const d=secData||{sessions:[],lockouts:[],signins:[],activity:[]},T=todayStr();
  const failsToday=d.signins.filter(e=>!e.ok&&e.day===T).length,changesToday=d.activity.filter(e=>e.day===T).length;
  const workersOn=d.sessions.filter(s=>s.kind==='staff').length;
  const kpi=(n,l,cls='')=>`<div class="kpi ${cls}"><div class="v">${n}</div><div class="l">${l}</div></div>`;
  const tabs=[['devices','Devices'],['staff','Staff access'],['signins','Sign-in history'],['activity','Activity log']];
  let body='';
  if(secTab==='devices'){
    body=`<div class="spread" style="margin-bottom:10px"><p class="small muted" style="margin:0">Everyone signed in right now. Sign out a lost or unknown phone here — it closes at once.</p>${workersOn?`<button class="btn sm danger" data-act="secOutAll">Sign out all workers</button>`:''}</div>
    <div class="list">${d.sessions.map(s=>`<div class="li m2" style="grid-template-columns:1.4fr 1.2fr .9fr auto"><div><div class="nm">${esc(s.name||'—')} ${s.kind==='admin'?'<span class="tag adm">ADMIN</span>':'<span class="tag">WORKER</span>'}${s.me?' <span class="tag ok">THIS DEVICE</span>':''}</div><div class="small muted">${esc(s.email||'')}</div></div>
      <div class="small">${esc(s.device||'')}<div class="muted">${esc(s.ip||'')}</div></div><div class="small">Active ${secAgo(s.lastSeen)}<div class="muted">since ${secTime(s.at)}</div></div>
      <div>${s.me?'':`<button class="btn sm" data-act="secOut" data-sid="${esc(s.id)}">Sign out</button>`}</div></div>`).join('')||'<p class="muted">Nobody is signed in.</p>'}</div>`;
  }
  if(secTab==='staff'){
    const sc=S().secure||{};
    body=`${d.lockouts.length?`<div class="card nalert" style="margin-bottom:14px"><b>🔐 Locked after wrong PINs</b>${d.lockouts.map(l=>`<div class="spread small" style="padding:6px 0"><span><b>${esc(l.name)}</b> · ${l.until>Date.now()?'locked until '+new Date(l.until).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):l.fails+' wrong '+(l.fails===1?'try':'tries')}</span><button class="btn sm" data-act="secUnlock" data-id="${esc(l.staffId)}">Unlock</button></div>`).join('')}</div>`:''}
    <div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">Working hours</h3><p class="small muted" style="margin-top:-6px">Workers can only sign in between these times. Admins can always sign in.</p>
      <label class="check"><input type="checkbox" id="secHours" ${sc.hoursOn?'checked':''}><span>Only allow worker sign-in during working hours</span></label>
      <div class="row-actions" style="gap:10px;align-items:end"><label class="f" style="margin:0">From<input type="time" id="secFrom" value="${esc(sc.from||'07:00')}"></label><label class="f" style="margin:0">To<input type="time" id="secTo" value="${esc(sc.to||'21:00')}"></label><button class="btn primary" data-act="secSaveHours">Save</button></div></div>
    <div class="scroll"><table class="tbl"><tr><th>Worker</th><th>PIN</th><th>Signed in on</th><th>Any hours</th><th>Locked</th><th></th></tr>
    ${state.staff.filter(x=>x.active!==false).map(x=>{const on=d.sessions.filter(s=>s.staffId===x.id).length;return `<tr><td><b>${esc(x.name)}</b>${x.admin?' <span class="tag adm">ADMIN</span>':''}<div class="small muted">${esc(x.role||'')}</div></td>
      <td>${x.admin?'<span class="muted small">email</span>':x.pinHash?'<span class="yes">✓ set</span>':'<span class="low">none</span>'}</td><td>${on?on+' device'+(on>1?'s':''):'<span class="muted">—</span>'}</td>
      <td><input type="checkbox" data-act="secAny" data-id="${esc(x.id)}" ${x.anyHours?'checked':''} ${x.admin?'disabled':''}></td>
      <td><input type="checkbox" data-act="secLock" data-id="${esc(x.id)}" ${x.locked?'checked':''}></td>
      <td><div class="row-actions" style="justify-content:flex-end;flex-wrap:nowrap"><button class="btn sm" data-act="staffEdit" data-id="${esc(x.id)}">Reset PIN</button>${on?`<button class="btn sm" data-act="secOutStaff" data-id="${esc(x.id)}">Sign out</button>`:''}</div></td></tr>`}).join('')}</table></div>
    <p class="small muted">Locking a worker, removing them, or changing their PIN signs them out on every device at once.</p>`;
  }
  if(secTab==='signins'){
    body=`<div class="scroll"><table class="tbl"><tr><th>When</th><th>Who</th><th>How</th><th>Result</th><th>Device</th></tr>
    ${d.signins.slice(0,150).map(e=>`<tr><td class="small">${secTime(e.at)}</td><td><b>${esc(e.who||'')}</b></td><td class="small">${esc(e.how||'')}</td><td>${e.ok?'<span class="yes">✓ signed in</span>':`<span class="low">✗ ${esc(e.note||'failed')}</span>`}</td><td class="small">${esc(e.device||'')}<div class="muted">${esc(e.ip||'')}</div></td></tr>`).join('')||'<tr><td colspan="5" class="muted">No sign-ins yet.</td></tr>'}</table></div>`;
  }
  if(secTab==='activity'){
    body=`<p class="small muted" style="margin-top:0">Changes to prices, settings, staff, orders (discounts, deletions), refunds and expenses — who did it and when.</p>
    <div class="scroll"><table class="tbl"><tr><th>When</th><th>Who</th><th>What</th></tr>
    ${d.activity.slice(0,200).map(e=>`<tr><td class="small">${secTime(e.at)}</td><td><b>${esc(e.who||'')}</b>${e.role==='admin'?' <span class="tag adm">ADMIN</span>':''}</td><td><span class="${e.action==='deleted'?'low':''}">${esc(e.action||'')}</span> ${esc(e.what||'')}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">Nothing changed yet.</td></tr>'}</table></div>`;
  }
  return `${secErr?`<div class="card nalert">Could not load: ${esc(secErr)} <button class="btn sm" data-act="secRefresh">Try again</button></div>`:''}
   <div class="kpis">${kpi(d.sessions.length,'devices signed in')}${kpi(workersOn,'workers on')}${kpi(failsToday,'failed sign-ins today',failsToday?'warn':'')}${kpi(d.lockouts.filter(l=>l.until>Date.now()).length,'locked workers',d.lockouts.length?'warn':'')}${kpi(changesToday,'changes today')}</div>
   <div class="card"><div class="spread"><div class="seg">${tabs.map(([k,l])=>`<button class="${secTab===k?'on':''}" data-act="secTab" data-k="${k}">${l}</button>`).join('')}</div><button class="btn sm" data-act="secRefresh">↻ Refresh</button></div>
   <div style="margin-top:14px">${body}</div></div>
   <p class="small muted">Workers can never open this page or any admin page — the server refuses them, not just the app.</p>`;
};
AFTER.access=()=>{clearInterval(secTimer);secTimer=setInterval(()=>{if(route()==='access'&&document.visibilityState==='visible')secLoad();else clearInterval(secTimer)},30000)};
async function secPost(path,body,okMsg){try{await window.ftApi(path,{method:'POST',body:JSON.stringify(body||{})});if(okMsg)toast(okMsg);secLoad()}catch(e){toast(e.message||'Failed')}}
Object.assign(ACT,{
  secTab:a=>{secTab=a.dataset.k;render()},
  secRefresh:()=>{secData=null;secErr='';secLoad();render()},
  secOut:a=>{if(confirm('Sign this device out now?'))secPost('/api/security/revoke',{sid:a.dataset.sid},'Device signed out')},
  secOutStaff:a=>{const x=findStaff(a.dataset.id);if(confirm(`Sign ${x?x.name:'this worker'} out on every device?`))secPost('/api/security/revoke',{staffId:a.dataset.id},'Signed out')},
  secOutAll:()=>{if(confirm('Sign out ALL workers on every device? They will need their PIN again.'))secPost('/api/security/revoke',{all:true},'All workers signed out')},
  secUnlock:a=>secPost('/api/security/unlock',{staffId:a.dataset.id},'Unlocked — they can try their PIN again'),
  secSaveHours:async()=>{const s=S();const secure={...(s.secure||{}),hoursOn:$('#secHours').checked,from:$('#secFrom').value||'07:00',to:$('#secTo').value||'21:00'};try{await putSettings({...s,secure});toast('Working hours saved')}catch(e){}}
});
/* checkboxes in the staff table */
document.addEventListener('change',async e=>{
  const t=e.target;if(!t||!t.dataset)return;
  if(t.dataset.act==='secLock'||t.dataset.act==='secAny'){
    const x=findStaff(t.dataset.id);if(!x||!inAdmin())return;
    const field=t.dataset.act==='secLock'?'locked':'anyHours';
    if(field==='locked'&&t.checked&&!confirm(`Lock ${x.name}? They are signed out at once and cannot sign in until you unlock.`)){t.checked=false;return}
    try{await put('staff',{...x,[field]:t.checked});toast(field==='locked'?(t.checked?x.name+' locked':x.name+' unlocked'):'Saved');secLoad()}catch(err){t.checked=!t.checked}
  }
});

/* ================= Cameras (CCTV) ================= */
const CAM_TYPES={hls:'Live video (.m3u8 link)',image:'Picture that refreshes (snapshot link)',mjpeg:'Live picture stream (MJPEG)',link:'Camera app / cloud viewer link'};
let hlsLoading=null;
function loadHls(){if(window.Hls)return Promise.resolve();if(hlsLoading)return hlsLoading;hlsLoading=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)});return hlsLoading}
const camWarn=u=>location.protocol==='https:'&&/^http:\/\//i.test(u||'')?'<div class="small low" style="margin-top:6px">⚠ This is an http:// link — browsers block it inside a secure (https) app. Use the camera\'s https or cloud link.</div>':'';
VIEWS.cameras=()=>{
  if(!inAdmin())return adminOnly();
  const cams=[...(state.cameras||[])].sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  return `<div class="spread" style="margin-bottom:12px"><p class="small muted" style="margin:0;max-width:640px">Watch your shop cameras here. Admins only — workers can never open this page. Camera links are kept private on the server.</p><button class="btn primary" data-act="camAdd">+ Add camera</button></div>
   ${cams.length?`<div class="camgrid">${cams.map(c=>`<div class="card cam"><div class="spread"><b>${esc(c.name)}</b><span class="small muted">${esc(c.place||'')}</span></div>
     <div class="camview" data-cam="${esc(c.id)}">${c.type==='link'?`<a class="btn primary" href="${esc(c.url)}" target="_blank" rel="noopener">📹 Open camera</a>`:c.type==='hls'?`<video muted playsinline controls data-src="${esc(c.url)}"></video>`:`<img alt="${esc(c.name)}" data-src="${esc(c.url)}" data-refresh="${c.type==='image'?'1':''}">`}</div>
     ${camWarn(c.url)}<div class="row-actions" style="margin-top:8px"><button class="btn sm" data-act="camEdit" data-id="${esc(c.id)}">Edit</button>${c.type!=='link'?`<a class="btn sm" href="${esc(c.url)}" target="_blank" rel="noopener">Full screen</a>`:''}</div></div>`).join('')}</div>`
   :`<div class="card"><h3 style="margin-top:0">No cameras yet</h3><p class="muted">Most CCTV systems (Hikvision, Dahua, EZVIZ, Imou, TP-Link Tapo…) give you one of these:</p>
     <ul class="small"><li><b>A cloud/app link</b> — e.g. from Hik-Connect or EZVIZ “share”. Choose <i>Camera app / cloud viewer link</i>; it opens the live view.</li>
     <li><b>An .m3u8 (HLS) link</b> — from your DVR/NVR or a streaming service. Plays live right here.</li>
     <li><b>A snapshot link</b> (ends with .jpg) — shows a picture that refreshes every 2 seconds.</li></ul>
     <p class="small muted">Cameras that only give an <b>rtsp://</b> address need your installer to turn on cloud/HLS viewing first — browsers cannot play rtsp directly.</p></div>`}`;
};
const camIntervals=[];
AFTER.cameras=()=>{
  camIntervals.splice(0).forEach(clearInterval);
  document.querySelectorAll('.camview img[data-src]').forEach(img=>{const src=img.dataset.src;const set=()=>{img.src=src+(img.dataset.refresh?(src.includes('?')?'&':'?')+'t='+Date.now():'')};set();if(img.dataset.refresh)camIntervals.push(setInterval(()=>{if(route()!=='cameras')return;set()},2000))});
  document.querySelectorAll('.camview video[data-src]').forEach(async v=>{const src=v.dataset.src;
    if(v.canPlayType('application/vnd.apple.mpegurl')){v.src=src;v.play().catch(()=>{});return}
    try{await loadHls();if(window.Hls&&Hls.isSupported()){const h=new Hls();h.loadSource(src);h.attachMedia(v);v.play().catch(()=>{})}}catch(e){v.insertAdjacentHTML('afterend','<div class="small low">Could not load the video player.</div>')}});
};
MODALS.camera=id=>{const c=id?(state.cameras||[]).find(x=>x.id===id)||{}:{type:'link'};
  return `<div class="hd"><h2>${id?'Edit camera':'Add camera'}</h2>${closeX}</div>
  <label class="f">Name<input id="camName" value="${esc(c.name||'')}" placeholder="e.g. Counter, Front door" autofocus></label>
  <label class="f">Where (optional)<input id="camPlace" value="${esc(c.place||'')}" placeholder="e.g. HQ, Branch 2"></label>
  <label class="f">Type<select id="camType">${Object.entries(CAM_TYPES).map(([k,l])=>`<option value="${k}" ${c.type===k?'selected':''}>${l}</option>`).join('')}</select></label>
  <label class="f">Link<input id="camUrl" value="${esc(c.url||'')}" placeholder="https://…" autocomplete="off"></label>
  <div class="row-actions">${id?'<button class="btn danger" data-act="camDel">Delete</button>':''}<button class="btn primary" data-act="camSave">Save</button></div>`};
Object.assign(ACT,{
  camAdd:()=>openModal('camera'),
  camEdit:a=>openModal('camera',a.dataset.id),
  camSave:async()=>{const name=$('#camName').value.trim(),url=$('#camUrl').value.trim();if(!name||!/^(https?:\/\/|rtsp:\/\/)/i.test(url)){toast('Give the camera a name and a link starting with https://');return}
    if(/^rtsp:/i.test(url)){toast('Browsers cannot play rtsp:// — ask your installer for a cloud, https or .m3u8 link');return}
    const id=modal.id||uid();try{await put('cameras',{id,name,place:$('#camPlace').value.trim(),type:$('#camType').value,url,updatedAt:Date.now()});closeModal();toast('Camera saved')}catch(e){}},
  camDel:async()=>{if(!confirm('Delete this camera?'))return;try{await del('cameras',modal.id);closeModal()}catch(e){}}
});
