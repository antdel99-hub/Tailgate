// The app itself: data, sharing, map and screens. Called once by components/Tailgate.js in the browser.
import { huntSpecies, fishSpecies } from './species.js';
import { suggest } from './geocode.js';
import { shrink } from './photo.js';
export function startTailgate({L,seasons:S,config:cfg}){
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d=null){try{return JSON.parse(localStorage.getItem('tg.'+k))??d}catch{return d}},
  set(k,v){try{v==null?localStorage.removeItem('tg.'+k):localStorage.setItem('tg.'+k,JSON.stringify(v))}catch{}}};
const DEMO=!cfg.url||!cfg.key,BASE=(cfg.url||'').trim().replace(/\/+$/,''),KEY=(cfg.key||'').trim();
const uuid=()=>'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const today=(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-')};
const day=s=>{if(!s)return'';const[y,m,d]=s.split('-');return new Date(y,m-1,d).toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric',...(+y!==new Date().getFullYear()&&{year:'numeric'})})};
// Remember me: the sign-in is kept on this phone between visits. Left unticked, it only lasts until Tailgate is closed.
const tab1={get(){try{return JSON.parse(sessionStorage.getItem('tg.session'))}catch{return null}},set(v){try{v?sessionStorage.setItem('tg.session',JSON.stringify(v)):sessionStorage.removeItem('tg.session')}catch{}}};
let session=store.get('session')||tab1.get(),me=DEMO?'me':session?.uid;
class Offline extends Error{}

/* ---- server ---- */
async function call(path,{method='GET',body,auth=true,prefer}={}){
  if(auth)await fresh();
  const raw=body instanceof Blob,h={apikey:KEY};if(body)h['Content-Type']=raw?body.type:'application/json';if(auth)h.Authorization='Bearer '+session.access;if(prefer)h.Prefer=prefer;
  let r;const ac=new AbortController(),t=setTimeout(()=>ac.abort(),15000);
  try{r=await fetch(BASE+path,{method,headers:h,body:raw?body:body&&JSON.stringify(body),signal:ac.signal,cache:'no-store'})}
  catch{throw new Offline('No connection. Nothing was saved, try again in better signal.')}finally{clearTimeout(t)}
  const text=await r.text();let j=null;try{j=text?JSON.parse(text):null}catch{}
  if(!r.ok){const e=new Error(j?.msg||j?.message||j?.error_description||'Server error '+r.status);e.status=r.status;throw e}
  return j}
const keep=s=>{session={access:s.access_token,refresh:s.refresh_token,exp:Date.now()+s.expires_in*1000,uid:s.user.id};me=session.uid;
  if(store.get('remember',true)){store.set('session',session);tab1.set(null)}else{store.set('session',null);tab1.set(session)}};
let refreshing;
function fresh(){
  if(!session)return Promise.reject(new Error('Sign in again'));
  if(session.exp>Date.now()+60000)return Promise.resolve();
  return refreshing??=call('/auth/v1/token?grant_type=refresh_token',{method:'POST',auth:false,body:{refresh_token:session.refresh}})
    .then(keep).catch(e=>{if([400,401,403].includes(e.status)){clearLocal();gate('Your sign-in ran out. Sign in again.')}throw e}).finally(()=>refreshing=null)}
const live={
  async load(){const[crews,members,records,locations]=await Promise.all([call('/rest/v1/crews?select=*&order=name'),call('/rest/v1/members?select=*&order=name'),
    call('/rest/v1/records?select=*&order=updated_at.desc&limit=1000'),call('/rest/v1/locations?select=*')]);return{crews,members,records,locations}},
  locations:()=>call('/rest/v1/locations?select=*'),
  one:async id=>(await call('/rest/v1/records?select=*&id=eq.'+id))[0],
  add:r=>call('/rest/v1/records',{method:'POST',body:r}),
  async edit(id,p){const r=await call('/rest/v1/records?id=eq.'+id,{method:'PATCH',body:p,prefer:'return=representation'});if(!r?.length)throw new Error('Someone already deleted that.')},
  del:id=>call('/rest/v1/records?id=eq.'+id,{method:'DELETE'}),
  share:l=>call('/rest/v1/locations?on_conflict=user_id',{method:'POST',body:{...l,user_id:me},prefer:'resolution=merge-duplicates'}),
  unshare:()=>call('/rest/v1/locations?user_id=eq.'+me,{method:'DELETE'}),
  create:(n,m)=>call('/rest/v1/rpc/create_crew',{method:'POST',body:{crew_name:n,my_name:m}}),
  async join(c,m){const id=await call('/rest/v1/rpc/join_crew',{method:'POST',body:{invite:c,my_name:m}});if(!id)throw new Error('That invite code did not match a crew');return id},
  rename:(c,n,m)=>call('/rest/v1/rpc/edit_crew',{method:'POST',body:{c,crew_name:n,my_name:m}}),
  profile:(n,p)=>call('/rest/v1/rpc/edit_profile',{method:'POST',body:{my_name:n,my_photo:p}}).catch(e=>{if(e.status===404)throw new Error('Profiles need the database upgrade in upgrades/2026-12-18-profiles.sql.');throw e}),
  kick:(c,p)=>call('/rest/v1/rpc/remove_member',{method:'POST',body:{c,person:p}}),
  leave:c=>call(`/rest/v1/members?crew_id=eq.${c}&user_id=eq.${me}`,{method:'DELETE'}),
  drop:c=>call('/rest/v1/crews?id=eq.'+c,{method:'DELETE'}),
  upload:(path,blob)=>call('/storage/v1/object/photos/'+path,{method:'POST',body:blob}),
  sign:async paths=>(await call('/storage/v1/object/sign/photos',{method:'POST',body:{expiresIn:7200,paths}})).map(x=>[x.path,x.signedURL&&BASE+'/storage/v1'+x.signedURL]),
  unphoto:paths=>call('/storage/v1/object/photos',{method:'DELETE',body:{prefixes:paths}})};

/* ---- demo: same calls, kept on this device ---- */
function demoApi(){
  const c='demo',rec=(kind,title,data,by='a')=>({id:uuid(),crew_id:c,kind,title,data,created_by:by,updated_at:new Date().toISOString()});
  const trip=rec('trip','Spring bear camp',{start:today(150),end:today(154),place:'Crown land, north end',going:['a','me']});
  let d=store.get('demo')||{crews:[{id:c,name:'Sample crew',code:'DEMO',owner:'me'}],members:[{crew_id:c,user_id:'me',name:'You'},{crew_id:c,user_id:'a',name:'Mike'},{crew_id:c,user_id:'b',name:'Dave'}],
    records:[rec('pin','North field stand',{type:'Stand',lat:45.554,lng:-78.602}),rec('pin','Camp',{type:'Camp',lat:45.549,lng:-78.593}),
      rec('hunt','Whitetail deer',{date:today(-32),result:'Seen',count:'3',wind:'NW',spot:'North field stand',notes:'Two does and a young buck, came out just before dark.'}),
      rec('fish','Lake trout',{date:today(-200),result:'Released',length:'24 in',lure:'Silver spoon',spot:'East shore'},'me'),
      trip,rec('gear','Canoe and paddles',{trip:trip.id,who:'a'}),rec('gear','Camp stove',{trip:trip.id,who:'me',done:true},'me'),
      rec('task','Buy bear licences',{trip:trip.id,who:'me',due:today(30)},'me'),rec('task','Scout bait sites',{trip:trip.id,who:'b',due:today(120)},'me')],mine:null};
  const save=()=>store.set('demo',d),cp=x=>JSON.parse(JSON.stringify(x));
  const locs=()=>[...(d.mine?[d.mine]:[]),...[['a',45.5555,-78.599,40],['b',45.5475,-78.6075,900]].map(([u,lat,lng,s])=>({user_id:u,crew_id:c,lat,lng,acc:12,fix_at:new Date(Date.now()-s*1000).toISOString(),expires_at:new Date(Date.now()+36e5).toISOString()}))];
  const no=async()=>{throw new Error('Crews need the database connected. This is the demo.')};
  return{load:async()=>cp({crews:d.crews,members:d.members,records:d.records,locations:locs()}),locations:async()=>locs(),one:async id=>cp(d.records.find(r=>r.id===id)),
    add:async r=>{d.records.unshift({id:uuid(),created_by:'me',updated_at:new Date().toISOString(),...r});save()},edit:async(id,p)=>{Object.assign(d.records.find(r=>r.id===id),p);save()},
    del:async id=>{d.records=d.records.filter(r=>r.id!==id);save()},share:async l=>{d.mine={...l,user_id:'me'};save()},profile:async(n,p)=>{for(const m of d.members)if(m.user_id==='me')Object.assign(m,{name:n,photo:p});save()},unshare:async()=>{d.mine=null;save()},create:no,join:no,rename:no,kick:no,upload:no,sign:async()=>[],unphoto:async()=>{},leave:no,drop:no}}
const api=DEMO?demoApi():live;

/* ---- state ---- */
let db=store.get('cache')||{crews:[],members:[],records:[],locations:[]},crew=store.get('crew'),tab='home',mine=null;
const recs=k=>db.records.filter(r=>r.crew_id===crew&&r.kind===k),mates=()=>db.members.filter(m=>m.crew_id===crew);
const nameOf=u=>db.members.find(m=>m.crew_id===crew&&m.user_id===u)?.name||(u?'Former member':'Anyone');
// Someone's picture in a circle, or the first letter of their name if they haven't added one. cls sets the size.
const face=(u,cls='dot')=>{const m=db.members.find(x=>x.crew_id===crew&&x.user_id===u);
  return`<span class="${cls} av">${esc((m?.name||'?').trim().charAt(0).toUpperCase())}${m?.photo?`<img data-ph="${esc(m.photo)}" alt="">`:''}</span>`};
// A picture that can't load (no signal, or deleted) leaves the letter showing instead of a broken image.
document.addEventListener('error',e=>{if(e.target.closest?.('.av'))e.target.hidden=true},true);
let toastT;const toast=m=>{const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,5000);
  if($('dlg').open)$('dlg').append(t);else document.body.append(t)};
let loadSeq=0;
async function load(){const n=++loadSeq;
  try{const d=await api.load();if(n!==loadSeq||(!DEMO&&!session))return;db=d;if(!DEMO)store.set('cache',db);$('net').textContent='';
    if(!db.crews.some(c=>c.id===crew)){crew=db.crews[0]?.id||null;store.set('crew',crew)}
    if(share&&!db.crews.some(c=>c.id===share.crew)){share=null;store.set('share',null)}
    if(!crew)gate();else if($('gate').dataset.k==='crew')closeGate()}
  catch(e){$('net').textContent=e instanceof Offline?'No signal, showing last saved':e.message}
  render()}
function clearLocal(){session=null;me=null;share=null;crew=null;mine=null;db={crews:[],members:[],records:[],locations:[]};tab1.set(null);for(const k of['session','cache','share','unshare','crew'])store.set(k,null)}

/* ---- sign in and crew ---- */
const closeGate=()=>{$('gate').hidden=true;$('gate').dataset.k='';setTimeout(()=>map?.invalidateSize(),50)};
function gate(msg=''){
  const g=$('gate'),k=session?'crew':'sign';if(!g.hidden&&g.dataset.k===k&&!msg)return;g.hidden=false;g.dataset.k=k;
  const tip=/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone?'<p><b>First:</b> in Safari tap Share, then Add to Home Screen, and open Tailgate from there. Sign in there, not here.</p>':'';
  if(!session){g.innerHTML=`<div><h1>Tailgate</h1><p>Your crew, camp and catches on one map.</p>${tip}<form><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="pw" type="password" autocomplete="current-password" minlength="8" required></label><label class="remember"><input name="rem" type="checkbox"${store.get('remember',true)?' checked':''}>Remember me on this phone</label><p class="err">${esc(msg)}</p><button class="go" value="in">Sign in</button><button value="up">Create an account</button></form></div>`;
    g.querySelector('form').onsubmit=e=>{e.preventDefault();const f=e.target,up=e.submitter?.value==='up';busy(f,async()=>{
      const r=await call(up?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{method:'POST',auth:false,body:{email:f.email.value.trim(),password:f.pw.value}});
      if(!r.access_token)throw new Error('Account made, but Supabase wants the email confirmed. Whoever set this up should turn off "Confirm email".');
      store.set('remember',f.rem.checked);keep(r);closeGate();await load()})}}
  else{g.innerHTML=`<div><h1>Your crew</h1><p>Only people in a crew see its map, logs and trips.</p>
    <form data-a="join"><h2>Join with an invite code</h2><label>Your name<input name="n" maxlength="40" required></label><label>Invite code<input name="c" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="6 digits" required></label><p class="err"></p><button class="go">Join crew</button></form>
    <form data-a="create"><h2>Or start a new crew</h2><label>Your name<input name="n" maxlength="40" required></label><label>Crew name<input name="c" maxlength="60" required></label><p class="err"></p><button>Start crew</button></form>
    <button id="gx">${db.crews.length?'Back':'Sign out'}</button></div>`;
    g.querySelectorAll('form').forEach(f=>f.onsubmit=e=>{e.preventDefault();busy(f,async()=>{crew=await api[f.dataset.a](f.c.value,f.n.value);store.set('crew',crew);closeGate();await load()})});
    $('gx').onclick=()=>db.crews.length?closeGate():signOut()}}
async function busy(f,fn){const b=[...f.querySelectorAll('button')],er=f.querySelector('.err');b.forEach(x=>x.disabled=true);if(er)er.textContent='';
  try{await fn()}catch(e){if(er)er.textContent=e.message;else toast(e.message)}finally{b.forEach(x=>x.disabled=false)}}
async function signOut(){if(share||store.get('unshare')){await stopShare();if(store.get('unshare'))return toast('No connection, so your shared location is still up. Sign out once you have signal.')}
  call('/auth/v1/logout?scope=local',{method:'POST'}).catch(()=>{});clearLocal();$('dlg').close();render();gate()}

/* ---- location sharing ---- */
let share=store.get('share'),sending=null,gpsMsg='';
const fix=()=>mine&&Date.now()-mine.got<10000?Promise.resolve(mine):new Promise((ok,no)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>{mine={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy,at:p.timestamp,got:Date.now()};ok(mine)},no,{enableHighAccuracy:true,maximumAge:10000,timeout:14000}):no({code:2}));
const phone=/iPhone|iPad/.test(navigator.userAgent),mac=!phone&&/Mac/.test(navigator.userAgent);
const gpsErr=e=>e.code!==1?'Could not get your location. Try again, outside or near a window if you can.':phone?'Location is blocked. In iPhone Settings > Privacy & Security > Location Services, turn it on and allow it for Safari Websites, then try again.'
  :mac?'Location is blocked. Allow it for this site in your browser, and in System Settings > Privacy & Security > Location Services turn it on for the browser.':'Location is blocked. Allow it for this site in your browser settings, then try again.';
const roughFix=()=>fix().catch(e=>{if(e.code===1||!navigator.geolocation)throw e;return new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(p=>{mine={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy,at:p.timestamp,got:Date.now()};ok(mine)},no,{enableHighAccuracy:false,maximumAge:300000,timeout:20000}))});
function send(){
  if(!share||document.hidden)return Promise.resolve();
  if(Date.now()>=share.until){stopShare();return Promise.resolve()}
  return sending??=(async()=>{const s=share;try{const p=await fix();if(share!==s)return;
      await api.share({crew_id:s.crew,lat:p.lat,lng:p.lng,acc:p.acc,fix_at:new Date(p.at).toISOString(),expires_at:new Date(s.until).toISOString()});gpsMsg='';s.sent=p.at;if(share===s)store.set('share',s)}
    catch(e){gpsMsg=e.code?gpsErr(e):e instanceof Offline?'no signal, will retry':e.message;if(e.code===1&&share===s){toast(gpsErr(e));stopShare()}}
    finally{sending=null;renderPeople()}})()}
async function stopShare(){share=null;store.set('share',null);store.set('unshare',true);release();render();
  if(sending)await sending;if(share)return;                     // a late send must not land after the delete
  try{await api.unshare();if(!share)store.set('unshare',null);await locs()}catch{toast('Sharing is off. Your last spot will be removed when signal is back.')}}
let lock;const release=()=>{lock?.release().catch(()=>{});lock=null};
async function awake(){try{if(share&&!lock&&!document.hidden){lock=await navigator.wakeLock.request('screen');lock.onrelease=()=>lock=null}}catch{}}
async function locs(){try{const l=await api.locations();db.locations=l;$('net').textContent=''}catch(e){if(e instanceof Offline)$('net').textContent='No signal, showing last saved'}renderPeople()}
function askShare(){
  const c=db.crews.find(x=>x.id===crew);open(`<form><h1>Share my location</h1><p>Everyone in <b>${esc(c.name)}</b> (${mates().length}) will see where you are. Keep Tailgate open with the screen on: it can't update from your pocket.</p>
  <label>For how long<select name="h"><option value="1">1 hour</option><option value="4" selected>4 hours</option><option value="12">12 hours</option></select></label><p class="err"></p><div class="row"><button type="button" data-x>Cancel</button><button class="go">Start sharing</button></div></form>`,
  f=>busy(f,async()=>{try{await fix()}catch(e){throw new Error(gpsErr(e))}if(sending)await sending;store.set('unshare',null);share={crew,until:Date.now()+f.h.value*36e5};store.set('share',share);close();awake();render();await send();map?.setView([mine.lat,mine.lng],14);await locs()}))}

/* ---- map ---- */
let map,pinLayer,userLayer;
const ago=s=>{s=Math.max(0,(Date.now()-new Date(s))/1000);return s<60?'just now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' h ago':Math.floor(s/86400)+' d ago'};
const far=(a,b)=>{const r=Math.PI/180,x=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2,m=12742000*Math.asin(Math.sqrt(x));return m<1000?Math.round(m/10)*10+' m':(m/1000).toFixed(1)+' km'};
const dir=d=>`<a target="_blank" rel="noopener" href="https://maps.apple.com/?daddr=${+d.lat},${+d.lng}">Directions</a>`;
// An address as a line that opens it in Maps.
const addr=a=>a?`<p><a target="_blank" rel="noopener" href="https://maps.apple.com/?q=${encodeURIComponent(a)}">${esc(a)}</a></p>`:'';
const shown=()=>db.locations.filter(l=>l.crew_id===crew&&new Date(l.expires_at)>Date.now()&&(l.user_id!==me||share));
function initMap(){
  if(!L){$('map').innerHTML='<p style="padding:20px">The map needs a connection the first time. Reopen Tailgate when you have signal.</p>';return}
  const esri='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const lay={Topo:L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:19,maxNativeZoom:17,attribution:'© OpenStreetMap, SRTM | © OpenTopoMap (CC-BY-SA)'}),
    Satellite:L.tileLayer(esri,{maxZoom:19,maxNativeZoom:17,attribution:'© Esri, Maxar, Earthstar Geographics'}),
    Road:L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'})};
  const v=store.get('view')||(DEMO?{c:[45.551,-78.6],z:14}:{c:[45.2,-79.2],z:7}),pick=lay[store.get('layer')]?store.get('layer'):'Topo';
  map=L.map('map',{zoomControl:false}).setView(v.c,v.z);lay[pick].addTo(map);L.control.layers(lay,null,{position:'topright'}).addTo(map);L.control.scale({imperial:false}).addTo(map);
  // Find me and Add pin sit under the Layers button, as square buttons like it.
  const btns=L.control({position:'topright'});btns.onAdd=()=>{const d=$('mapbtns');L.DomEvent.disableClickPropagation(d);return d};btns.addTo(map);
  pinLayer=L.layerGroup().addTo(map);userLayer=L.layerGroup().addTo(map);
  map.on('zoomend',drawPins);
  map.on('baselayerchange',e=>store.set('layer',e.name));map.on('moveend',()=>{const c=map.getCenter();store.set('view',{c:[c.lat,c.lng],z:map.getZoom()})})}
/* ---- photos: private to the crew, shown through links that run out after a couple of hours ---- */
const seen={},pics=a=>a?.length?`<div class="pics">${a.map(p=>`<img data-ph="${esc(p)}" alt="Photo">`).join('')}</div>`:'';
async function fillPics(root=document){const imgs=[...root.querySelectorAll('img[data-ph]:not([src])')],need=[...new Set(imgs.map(i=>i.dataset.ph).filter(p=>!(seen[p]?.t>Date.now())))];
  if(need.length)try{for(const[p,u]of await api.sign(need))if(u)seen[p]={u,t:Date.now()+36e5}}catch{}
  for(const i of imgs)if(seen[i.dataset.ph])i.src=seen[i.dataset.ph].u}
document.addEventListener('click',e=>{const i=e.target.closest('div.pics>img[src]');if(i)window.open(i.src,'_blank')});
const mark=(cls,t)=>L.divIcon({className:'',iconSize:[0,0],html:`<div class="mk ${cls}">${esc(t)}</div>`});
const pinBody=r=>{const d=document.createElement('div');d.innerHTML=`<b>${esc(r.title)}</b><br>${esc(r.data.type||r.data.result||'')}${r.data.date||r.data.start?' '+day(r.data.date||r.data.start):''}${r.data.notes?'<br>'+esc(r.data.notes):''}${pics(r.data.photos)}<br>${dir(r.data)} <button>Edit</button>`;
  d.querySelector('button').onclick=()=>edit(r.kind,r);return d};
// Pins whose labels would overlap on screen join into one bubble with a count. Zooming in splits them up again.
let pinRecs=[],grouped='';
function renderPins(){if(!map)return;pinRecs=db.records.filter(r=>r.crew_id===crew&&Number.isFinite(r.data.lat)&&Number.isFinite(r.data.lng));grouped=null;drawPins()}
function drawPins(){
  const z=map.getZoom(),gs=[];
  for(const r of pinRecs){const p=map.project([r.data.lat,r.data.lng],z),w=Math.min(r.title.length,30)*7.5+24;   // rough label width in pixels
    const g=gs.find(g=>Math.abs(g.p.x-p.x)<(g.w+w)/2&&Math.abs(g.p.y-p.y)<34);if(g)g.rs.push(r);else gs.push({p,w,rs:[r]})}
  const sig=gs.map(g=>g.rs.map(r=>r.id).join()).join(';');if(sig===grouped)return;grouped=sig;   // same groups: leave the map alone, so an open pin stays open
  pinLayer.clearLayers();
  for(const g of gs){
    if(g.rs.length===1){const r=g.rs[0],d=pinBody(r);L.marker([r.data.lat,r.data.lng],{icon:mark('p',r.title)}).bindPopup(d).on('popupopen',()=>fillPics(d)).addTo(pinLayer);continue}
    const b=L.latLngBounds(g.rs.map(r=>[r.data.lat,r.data.lng])),n=g.rs.length;
    const m=L.marker(b.getCenter(),{title:n+' pins',zIndexOffset:1000,icon:L.divIcon({className:'',iconSize:[0,0],html:`<div class="mk cl">${n}</div>`})}).addTo(pinLayer);
    // Tap a bubble to zoom in on its pins. If they still sit on top of each other all the way in, list them instead.
    m.on('click',()=>{if(map.getBoundsZoom(b,false,L.point(100,100))>z)return map.fitBounds(b,{padding:[50,50]});
      const d=document.createElement('div');d.className='plist';for(const r of g.rs)d.append(pinBody(r));m.bindPopup(d,{maxHeight:320}).openPopup();fillPics(d)})}}
function renderPeople(){
  const l=shown();let reading=false;userLayer?.eachLayer(x=>{if(x.isPopupOpen?.())reading=true});if(map&&!reading){userLayer.clearLayers();
    for(const x of l){const old=Date.now()-new Date(x.fix_at)>18e4,m=x.user_id===me;L.circle([x.lat,x.lng],{radius:Math.min(x.acc||0,2000),weight:1,color:m?'#1558d6':'#b83f00'}).addTo(userLayer);
      L.marker([x.lat,x.lng],{zIndexOffset:500,icon:mark((m?'me':'u')+(old?' old':''),nameOf(x.user_id)+(old?' · '+ago(x.fix_at):''))}).bindPopup(`<b>${esc(nameOf(x.user_id))}</b><br>${ago(x.fix_at)}, within ${Math.round(x.acc||0)} m<br>${m?'':dir(x)}`).addTo(userLayer)}
    if(mine&&!l.some(x=>x.user_id===me))L.marker([mine.lat,mine.lng],{icon:mark('me','You')}).addTo(userLayer)}
  const o=l.filter(x=>x.user_id!==me);
  $('people').innerHTML=(o.map(x=>`<button data-u="${esc(x.user_id)}"><b>${esc(nameOf(x.user_id))}</b><span>${mine?far(mine,x)+' away, ':''}${ago(x.fix_at)}</span></button>`).join('')||'<p class="empty" style="margin:4px 0">Nobody else is sharing right now.</p>')
    +'<small>Positions can be old or off by a long way. Never use them to judge a safe shot, and don\'t count on this in an emergency.</small>';
  const b=$('bar');b.hidden=!share;$('share').hidden=!!share;
  if(share)$('barText').textContent=`Sharing with ${db.crews.find(c=>c.id===share.crew)?.name||'crew'} until ${new Date(share.until).toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'})}${gpsMsg?': '+gpsMsg:''}`}
$('people').onclick=e=>{const u=e.target.closest('[data-u]')?.dataset.u,x=shown().find(l=>l.user_id===u);if(x)map?.setView([x.lat,x.lng],16)};
$('locate').onclick=async()=>{const b=$('locate');if(b.classList.contains('busy'))return;b.classList.add('busy');b.setAttribute('aria-label','Finding you');
  try{const p=await roughFix();map?.setView([p.lat,p.lng],15);renderPeople()}catch(e){toast(gpsErr(e))}b.classList.remove('busy');b.setAttribute('aria-label','Find me')};
// The crosshair picks a spot for whoever asked: Add pin, or a hunt or catch form (which reopens with what was typed).
let placed=null;
const placing=(on,ok,no)=>{$('place').hidden=!on;$('maptools').hidden=$('mapsearch').hidden=$('mapbtns').hidden=on;placed=on?{ok,no}:null};
// Address boxes suggest the closest matches as you type; tap one, or press Search/Enter for the top match. onPick gets the chosen place.
function lookup(i,box,onPick){let wait,ac,found=[];
  const find=async q=>{clearTimeout(wait);ac?.abort();ac=new AbortController();found=await suggest(q,ac.signal);return found},
    pick=a=>{i.value=a.label;box.hidden=true;i.blur();onPick(a)},none='No match. Try the full street name and town.';
  i.oninput=()=>{clearTimeout(wait);ac?.abort();box.hidden=true;found=[];const q=i.value.trim();if(q.length<3)return;
    wait=setTimeout(async()=>{try{await find(q)}catch{return}
      box.innerHTML=found.map((a,n)=>`<button type="button" data-n="${n}">${esc(a.label)}</button>`).join('')||`<p class="fine">${none}</p>`;box.hidden=false},300)};
  i.onkeydown=async e=>{if(e.key!=='Enter')return;e.preventDefault();const q=i.value.trim();if(q.length<3)return;
    try{await find(q)}catch(x){if(x.name!=='AbortError')toast('Address search failed. Check your signal.');return}found[0]?pick(found[0]):toast(none)};
  i.onblur=()=>box.hidden=true;box.onpointerdown=e=>e.preventDefault();
  box.onclick=e=>{const a=found[e.target.closest('[data-n]')?.dataset.n];if(a)pick(a)}}
// Map search: go to the address and offer to pin it.
let hit;lookup($('mq'),$('mqs'),a=>{if(!map)return;hit?.remove();map.setView([a.lat,a.lng],16);
  const d=document.createElement('div');d.innerHTML=`<b>${esc(a.label)}</b><br>${dir(a)} <button>Pin this spot</button>`;
  d.querySelector('button').onclick=()=>{hit.remove();edit('pin',null,{title:a.label.split(',')[0],lat:a.lat,lng:a.lng})};
  hit=L.marker([a.lat,a.lng],{icon:mark('p',a.label.split(',')[0])}).bindPopup(d).addTo(map).openPopup()});
$('addPin').onclick=()=>map?placing(true,c=>edit('pin',null,c)):toast('The map has not loaded yet.');
$('placeNo').onclick=()=>{const p=placed;placing(false);p?.no?.()};
$('placeYes').onclick=()=>{const p=placed,c=map.getCenter();placing(false);p?.ok({lat:c.lat,lng:c.lng})};
$('share').onclick=askShare;$('stop').onclick=stopShare;

/* ---- lists and forms ---- */
const who=()=>[['','Anyone'],...mates().map(m=>[m.user_id,m.name])],link=(k,none)=>()=>[['',none],...recs(k).map(r=>[r.id,r.title])];
const F={
  pin:{n:'pin',t:'Name',f:[['type','Type',['Stand','Trail cam','Camp','Truck','Boat launch','Fishing spot','Jobsite','Hazard','Other']],['notes','Notes','area'],['photos','Photos','photo']]},
  hunt:{n:'hunt',t:'Species',pick:huntSpecies,f:[['date','Date','date'],['result','Result',['Seen','Harvested','Nothing seen']],['method','Hunting with',['','Rifle','Shotgun','Muzzle-loader','Compound bow','Recurve or longbow','Crossbow','Other']],['count','How many'],['spot','Spot'],['gps'],['wind','Wind',['','Calm','N','NE','E','SE','S','SW','W','NW']],['temp','Temperature (°C)'],['notes','Notes','area'],['photos','Photos','photo']]},
  fish:{n:'catch',t:'Species',pick:fishSpecies,f:[['date','Date','date'],['result','Result',['Kept','Released']],['length','Length'],['weight','Weight'],['lure','Lure or bait'],['spot','Spot'],['gps'],['notes','Notes','area'],['photos','Photos','photo']]},
  trip:{n:'trip',t:'Trip name',f:[['start','From','date'],['end','To','date'],['place','Address or place','addr'],['gps'],['notes','Notes','area']]},
  gear:{n:'gear',t:'Item',f:[['trip','Trip',link('trip','Any trip')],['who','Who is bringing it',who]]},
  task:{n:'task',t:'Task',f:[['trip','Trip',link('trip','No trip')],['who','Assigned to',who],['due','Due','date'],['notes','Notes','area']]}};
const close=()=>$('dlg').close();
function open(html,submit){const d=$('dlg');d.innerHTML=html;const f=d.querySelector('form');if(f)f.onsubmit=e=>{e.preventDefault();submit(f)};d.querySelectorAll('[data-x]').forEach(b=>b.onclick=close);if(!d.open)d.showModal()}
$('dlg').addEventListener('close',()=>document.body.append($('toast')));
function edit(kind,r,preset={}){
  const k=F[kind],d={...(r?r.data:['hunt','fish'].includes(kind)&&{date:today()}),...preset};let spot=Number.isFinite(d.lat)?{lat:d.lat,lng:d.lng}:null;
  const ph=d._ph||{keep:[...(d.photos||[])],add:[]};
  const vals=f=>{const n={};for(const[key,,t]of k.f)if(key!=='gps'&&t!=='photo')n[key]=f.elements.namedItem(key).value.trim();return n};
  const inputs=k.f.map(([key,lab,t])=>{if(key==='gps')return'<div id="gps"></div>';if(t==='photo')return'<div id="ph"></div>';const v=d[key]??'',o=typeof t==='function'?t():Array.isArray(t)?t.map(x=>[x,x||'Not noted']):null;
    if(o&&v&&!o.some(x=>x[0]===v))o.push([v,'(no longer listed)']);
    return`<label>${esc(lab)}${o?`<select name="${key}">${o.map(([a,b])=>`<option value="${esc(a)}"${a===v?' selected':''}>${esc(b)}</option>`).join('')}</select>`:t==='area'?`<textarea name="${key}" rows="3" maxlength="4000">${esc(v)}</textarea>`:t==='addr'?`<input name="${key}" maxlength="200" autocomplete="off" data-addr value="${esc(v)}">`:`<input name="${key}" type="${t||'text'}" maxlength="200" value="${esc(v)}">`}</label>${t==='addr'?'<div class="sug" hidden></div>':''}`}).join('');
  const can=r&&(r.created_by===me||db.crews.find(c=>c.id===crew)?.owner===me),at=crew;
  open(`<form><h1>${r?'Edit':'Add'} ${k.n}</h1><label>${k.t}<input name="title" maxlength="200" required value="${esc(d.title??r?.title??'')}"${k.pick?' list="pick" autocomplete="off"':''}></label>${k.pick?`<datalist id="pick">${k.pick.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`:''}${inputs}<p class="err"></p><div class="row">${can?'<button type="button" class="bad" id="del">Delete</button>':''}<button type="button" data-x>Cancel</button><button class="go">Save</button></div></form>`,
  f=>busy(f,async()=>{const title=f.elements.title.value.trim();if(!title)throw new Error(k.t+' is blank.');
    const n=vals(f);
    if(kind==='trip'&&n.start&&n.end&&n.end<n.start)throw new Error('The trip ends before it starts.');
    const pos=spot||{lat:null,lng:null},drop=(r?.data.photos||[]).filter(p=>!ph.keep.includes(p));
    while(ph.add.length){const p=`${at}/${uuid()}.jpg`;await api.upload(p,ph.add[0].blob);ph.keep.push(p);ph.add.shift()}
    const pics=cur=>pe?{photos:[...new Set([...(cur?.photos||[]).filter(p=>!drop.includes(p)),...ph.keep])]}:{};
    if(r){const cur=await api.one(r.id);if(!cur)throw new Error('Someone already deleted that.');await api.edit(r.id,{title,data:{...cur.data,...n,...pos,...pics(cur.data)}})}
    else await api.add({crew_id:at,kind,title,data:{...n,...(spot||{}),...pics()}});close();if(drop.length)api.unphoto(drop).catch(()=>{});await load()}));
  // Photos: tap a thumbnail to take it off; new ones upload when the form is saved.
  const pe=$('ph'),drawPh=()=>{pe.innerHTML=`<b>Photos</b><div class="pics">${ph.keep.map((p,n)=>`<button type="button" data-k="${n}" aria-label="Remove photo"><img data-ph="${esc(p)}" alt=""></button>`).join('')}${ph.add.map((a,n)=>`<button type="button" data-a="${n}" aria-label="Remove photo"><img src="${a.url}" alt=""></button>`).join('')}</div>${ph.keep.length+ph.add.length<6?`<label class="btn">${ph.keep.length+ph.add.length?'Add another photo':'Take or add a photo'}<input type="file" accept="image/*" multiple></label>`:''}`;fillPics(pe)};
  if(pe){drawPh();pe.onclick=e=>{const b=e.target.closest('[data-k],[data-a]');if(!b)return;b.dataset.k?ph.keep.splice(b.dataset.k,1):ph.add.splice(b.dataset.a,1);drawPh()};
    pe.onchange=async e=>{for(const f of[...e.target.files].slice(0,6-ph.keep.length-ph.add.length))try{const blob=await shrink(f);ph.add.push({blob,url:URL.createObjectURL(blob)})}catch(x){toast(x.message)}drawPh()}}
  // Pin for the crew map: where you stand, or a spot picked on the map.
  const g=$('gps'),draw=msg=>g.innerHTML=`<p class="fine">${msg||(spot?'Pinned on the crew map.':'Not on the map yet.')}</p><div class="row"><button type="button" data-p="here">Where I am</button>${map?`<button type="button" data-p="map">${spot?'Move pin':'Pick on map'}</button>`:''}${spot?'<button type="button" class="bad" data-p="off">Remove</button>':''}</div>`;if(g){draw();
    g.onclick=async e=>{const p=e.target.closest('[data-p]')?.dataset.p;if(!p)return;
      if(p==='map'){const f=g.closest('form'),draft={...vals(f),_ph:ph,title:f.elements.title.value,lat:spot?.lat??null,lng:spot?.lng??null};close();show('map');
        if(spot)map.setView([spot.lat,spot.lng],Math.max(map.getZoom(),15));return placing(true,c=>edit(kind,r,{...draft,...c}),()=>edit(kind,r,draft))}
      if(p==='off')spot=null;else{draw('Finding…');try{const x=await fix();spot={lat:x.lat,lng:x.lng}}catch(e){toast(gpsErr(e))}}
      draw()}}
  // Picking a suggested address also pins it, on forms that have a pin.
  $('dlg').querySelectorAll('[data-addr]').forEach(i=>lookup(i,i.closest('label').nextElementSibling,a=>{if(g){spot={lat:a.lat,lng:a.lng};draw('Pinned at this address.')}}));
  const x=$('del');if(x)x.onclick=()=>{if(!x.dataset.s){x.dataset.s=1;x.textContent='Delete for everyone?';return}busy(x.form,async()=>{await api.del(r.id);if(r.data.photos?.length)api.unphoto(r.data.photos).catch(()=>{});close();await load()})}}
async function change(id,fn){try{const r=await api.one(id);if(!r)throw new Error('Someone already deleted that.');fn(r.data);await api.edit(id,{data:r.data})}catch(e){toast(e.message)}await load()}
const join=(...a)=>a.filter(Boolean).map(esc).join(', '),notes=d=>d.notes?`<p>${esc(d.notes)}</p>`:'';
const item=(r,sub,extra='')=>`<div class="item${r.data.done?' done':''}">${['gear','task'].includes(r.kind)?`<button class="check" data-done="${r.id}" aria-pressed="${!!r.data.done}" aria-label="Done: ${esc(r.title)}">${r.data.done?'✓':''}</button>`:''}<div><b>${esc(r.title)}</b>${sub}${notes(r.data)}${pics(r.data.photos)}${extra}</div><button data-edit="${r.id}" aria-label="Edit ${esc(r.title)}">Edit</button></div>`;
const list=(a,e)=>a.join('')||`<p class="empty">${e}</p>`,head=(h,k,b,tag='h1')=>`<div class="top"><${tag}>${h}</${tag}><button class="go" data-add="${k}">${b}</button></div>`;
const byDate=(a,b)=>(b.data.date||'').localeCompare(a.data.date||'');
const open1=(a,b)=>!!a.data.done-!!b.data.done||(a.data.due||'9').localeCompare(b.data.due||'9');
const log=k=>recs(k).sort(byDate).map(r=>{const d=r.data;return item(r,`<p>${join(day(d.date),d.result,d.count&&d.count+' animals',d.length,d.weight,d.spot)}</p><p>${join(d.method,d.wind&&'Wind '+d.wind,d.temp&&d.temp+' °C',d.lure,nameOf(r.created_by))}</p>`)});
/* ---- seasons ---- */
// Each tab shows its log, or the season pages: first a map to pick a zone, then that zone.
const sub={hunt:'log',fish:'log'},picking={hunt:true,fish:true},here={};   // here: last GPS check
const zoneOf=k=>{const z=store.get('zone.'+k);return S[k].zones.includes(z)?z:null};
const tabs=k=>`<div class="seg" role="group" aria-label="View">${[['log',k==='hunt'?'Log':'Catches'],['all','Seasons']].map(([v,t])=>`<button data-sub="${v}" aria-pressed="${sub[k]===v}">${t}</button>`).join('')}</div>`;
function status(x,d){if(x.split||d>x.until)return{s:'check'};const on=x.w.filter(w=>w.from<=d&&d<=w.to);if(on.length)return{s:x.none?'none':'open',w:on};
  const n=x.w.find(w=>w.from>d&&w.from<=x.until);return n?{s:'next',w:[n]}:{s:'done'}}
const listFor=(k,z,d)=>S[k].species(z,+d.slice(0,4)).map(x=>({x,...status(x,d)}));
function hereBox(k){const h=here[k];if(!h)return'';if(h.busy)return'<div class="here" role="status">Finding your zone…</div>';if(h.err)return`<div class="here" role="status"><b>Could not find your zone</b><br>${esc(h.err)}</div>`;
  const s=S[k].short;if(h.tap)return`<div class="here" role="status"><b class="late">You tapped close to the line with ${s} ${h.near.map(esc).join(' and ')}.</b> If that's where you'll be, zoom in or check the official map, because the dates can differ.</div>`;
  return`<div class="here" role="status"><b>You are in ${s} ${esc(h.zone)}</b><br>GPS within ${Math.round(h.acc)} m, checked at ${h.at.replace(/\.$/,'')}.${h.near.length?` <b class="late">Close to the line with ${s} ${h.near.map(esc).join(' and ')}.</b> Check the official map before you rely on this.`:''}</div>`}
function pickView(k){const last=zoneOf(k),s=S[k].short;
  return`<h1>Pick your zone</h1><p class="lead">Tap where you'll be ${k==='hunt'?'hunting':'fishing'}. The numbers are ${S[k].name.toLowerCase()}s.</p>
    <div class="row zbtn"><button data-find="1">Use my location</button>${last?`<button data-zone="${last}">Last time: ${s} ${last}</button>`:''}</div>${here[k]?.err||here[k]?.busy?hereBox(k):''}
    <div data-zmap></div><label class="date">Or choose from the list<select id="zsel-${k}"><option value="">Choose a ${s}</option>${S[k].zones.map(z=>`<option>${z}</option>`).join('')}</select></label>
    <p class="fine">Lines on this map are simplified. Near a line, use the official map. Use my location sends your position to the Ontario government map service, only when you tap it.</p>`}
function zoneView(k){
  const z=zoneOf(k),t=today(),L=listFor(k,z,t),name=S[k].short+' '+z,by=f=>L.filter(f);
  const open=by(i=>i.s==='open'),check=by(i=>i.s==='check'),closed=by(i=>!['open','check'].includes(i.s)).sort((a,b)=>(a.w?a.w[0].from:'9').localeCompare(b.w?b.w[0].from:'9'));
  const span=(w,past)=>w.all?'All year':day(w.from)+' to '+day(w.to);
  const row=(i,extra='')=>{const ws=i.x.w.filter(w=>k==='hunt'||w.to>=t).slice(0,k==='hunt'?12:2);
    return`<div class="item"><div><b>${esc(i.x.n)}</b>${extra}${ws.length?(i.s==='open'&&ws.length===1&&!ws[0].all?'':ws).length?ws.map(w=>`<p class="${w.from<=t&&t<=w.to?'cur':''}">${esc(span(w))}${w.label&&w.label!=='All year'?': '+esc(w.label):''}</p>`).join(''):'':i.x.split?'':'<p>No open season here</p>'}${i.x.k?`<p>${esc(i.x.k)}</p>`:''}</div></div>`};
  const until=i=>i.w.some(w=>w.all)?'':i.w.map(w=>`<p class="cur">Open until ${day(w.to)}${w.label?': '+esc(w.label):''}</p>`).join('');
  const grouped=(a,f)=>{if(k!=='hunt')return a.map(f).join('');const g=[...new Set(a.map(i=>i.x.g))];return g.map(n=>`<h3>${n}</h3>`+a.filter(i=>i.x.g===n).map(f).join('')).join('')};
  const old=check.filter(i=>!i.x.split);
  return`<div class="top"><h1>${name}</h1><button class="go" data-change="1">Change zone</button></div>${here[k]?.zone===z?hereBox(k):''}${old.length?`<p class="stale">${old.length===L.length?'These dates have run out.':'Some of these dates have run out.'} They need the new official summary before you can trust them.</p>`:''}
    ${S[k].starts&&t<S[k].starts?`<p class="stale">These are the 2027 rules, which start January 1. Until then, check the 2026 rules for this zone.</p>`:''}
    <h2>Open today (${open.length})</h2>${open.length?grouped(open,i=>row(i,until(i))):`<p class="empty">Nothing is listed as open in ${name} today.</p>`}
    ${check.length?`<h2>Check the official summary</h2>${check.map(i=>row(i)).join('')}`:''}
    ${closed.length?`<h2>Closed today</h2>${grouped(closed,i=>row(i,i.s==='next'?`<p class="cur">${i.x.none?'Catch and release opens':'Opens'} ${day(i.w[0].from)}</p>`:i.s==='none'?'<p class="cur">Catch and release only right now</p>':''))}`:''}
    <p class="fine">${S[k].foot}</p><p class="fine">Dates copied December 17, 2026. This is a guide, not the law. Confirm before you go: ${S[k].links(z).map(([n,u])=>`<a target="_blank" rel="noopener" href="${u}">${esc(n)}</a>`).join(', ')}.</p>`}
const choose=(k,z)=>{store.set('zone.'+k,z);if(here[k]?.zone!==z)delete here[k];picking[k]=false;render(true);$('s-'+k).scrollTop=0};

/* the tap-a-zone map: built once per tab and moved back in whenever the page is redrawn */
const zmaps={};
const zoneStyle=on=>({color:'#12332a',weight:on?4:2,opacity:.9,fillColor:'#ff6a13',fillOpacity:on?.45:.08});
function placeZoneMap(k){
  const slot=$('s-'+k).querySelector('[data-zmap]');if(!slot)return;
  const m=zmaps[k]??={el:document.createElement('div')};m.el.className='zmap';slot.replaceWith(m.el);
  if(!L){m.el.innerHTML='<p>The map did not load. Choose your zone from the list below.</p>';return}
  if(!m.map){
    const v=store.get('view');
    m.map=L.map(m.el,{zoomControl:true,minZoom:4,maxZoom:14}).setView(v&&v.z>=7?v.c:[45.2,-79.5],k==='hunt'?7:6);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors. Zones: Ontario open data'}).addTo(m.map);
    const lab=()=>m.el.classList.toggle('names',m.map.getZoom()>=S[k].labelZoom);m.map.on('zoomend',lab);lab();
    m.note=document.createElement('div');m.note.className='znote';m.el.append(m.note)}
  setTimeout(()=>m.map.invalidateSize(),0);
  if(!m.zones&&!m.busy)loadZones(k,m);else paintZones(k,m)}
const paintZones=(k,m)=>{for(const[z,ls]of Object.entries(m.zones||{}))for(const l of ls)l.setStyle(zoneStyle(z===zoneOf(k)))};
// Middle of a zone's biggest piece, for its number.
function middle(g){const ps=g.type==='Polygon'?[g.coordinates]:g.coordinates;let best,big=-1;
  for(const[p]of ps){let a=0,x=0,y=0;for(let i=0,j=p.length-1;i<p.length;j=i++){const c=p[j][0]*p[i][1]-p[i][0]*p[j][1];a+=c;x+=(p[j][0]+p[i][0])*c;y+=(p[j][1]+p[i][1])*c}if(Math.abs(a)>big&&a){big=Math.abs(a);best=[y/(3*a),x/(3*a)]}}return best}
async function loadZones(k,m){
  m.busy=true;m.note.textContent='Loading zones…';m.note.hidden=false;const s=S[k];
  const get=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(25000)});const j=await r.json();if(!j.features?.length)throw 0;return j};
  try{let j;try{j=await get(s.file)}catch{j=await get(s.service+'?'+new URLSearchParams({where:'1=1',outFields:s.field,outSR:'4326',geometryPrecision:'3',maxAllowableOffset:'0.004',f:'geojson'}))}
    const zones={};
    for(const f of j.features){const z=String(f.properties[s.field]).replace('-','');if(!s.zones.includes(z)||!f.geometry)continue;
      const l=L.geoJSON(f,{style:()=>zoneStyle(false)});l.on('click',e=>{choose(k,z);if(e.latlng)nearLine(k,z,e.latlng)});l.on('mouseover',()=>l.setStyle({fillOpacity:.3}));l.on('mouseout',()=>l.setStyle(zoneStyle(z===zoneOf(k))));l.addTo(m.map);(zones[z]??=[]).push(l);
      const c=middle(f.geometry);if(c)L.marker(c,{interactive:false,keyboard:false,icon:L.divIcon({className:'zlab',iconSize:[0,0],html:`<span>${esc(z)}</span>`})}).addTo(m.map)}
    m.zones=zones;m.note.hidden=true;paintZones(k,m)}
  catch{m.note.innerHTML='The zones did not load. <button data-retry="1">Try again</button>';m.note.querySelector('button').onclick=()=>loadZones(k,m)}
  m.busy=false}

async function areaAt(k,p,buffer){
  const q=new URLSearchParams({geometry:p.lng.toFixed(5)+','+p.lat.toFixed(5),geometryType:'esriGeometryPoint',inSR:'4326',spatialRel:'esriSpatialRelIntersects',outFields:S[k].field,returnGeometry:'false',f:'json',...(buffer&&{distance:buffer,units:'esriSRUnit_Meter'})});
  const ac=new AbortController(),t=setTimeout(()=>ac.abort(),15000);
  try{const j=await(await fetch(S[k].service+'?'+q,{signal:ac.signal})).json();if(!j.features)throw 0;return[...new Set(j.features.map(x=>String(x.attributes[S[k].field]).replace('-','')))]}
  catch{throw new Error('Could not reach the Ontario map service. Try again in better signal, or tap your zone on the map.')}finally{clearTimeout(t)}}
// A tap is only as exact as a finger on a simplified map, so warn when a zone line is within 1.5 km of it.
async function nearLine(k,z,p){
  try{const near=(await areaAt(k,p,1500)).filter(x=>x!==z&&S[k].zones.includes(x));
    if(near.length&&zoneOf(k)===z&&!picking[k]&&!here[k]){here[k]={zone:z,near,tap:true};render(true)}}catch{}}
async function findZone(k){
  if(here[k]?.busy)return;here[k]={busy:true};render(true);
  try{let p;try{p=await roughFix()}catch(e){throw new Error(gpsErr(e))}
    // The second lookup takes in everything within reach of the GPS error, at least 250 m, to warn near a zone line.
    const[at,around]=await Promise.all([areaAt(k,p),areaAt(k,p,Math.min(Math.max(p.acc||0,250),20000)).catch(()=>[])]);
    if(at.length!==1||!S[k].zones.includes(at[0]))throw new Error(at.length>1?'You are right on a zone line. Use the official map.':"You are outside Ontario's mapped zones. Tap a zone on the map instead.");
    here[k]={zone:at[0],near:around.filter(z=>z!==at[0]),acc:p.acc,at:new Date().toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'})};
    return choose(k,at[0])}
  catch(e){here[k]={err:e.message}}
  render(true)}
const strip=k=>{const z=zoneOf(k);if(!z)return'';const o=listFor(k,z,today()).filter(i=>i.s==='open').map(i=>i.x);
  return`<button class="strip" data-zone="${z}"><b>${o.length} open today in ${S[k].short} ${z}</b><br>${esc(o.slice(0,4).map(x=>x.n).join(', '))}${o.length>4?' and more':''}</button>`};
const seasonPage=k=>picking[k]||!zoneOf(k)?pickView(k):zoneView(k);
/* ---- home ---- */
// What is open in your zones, what is coming up, quick adds, and the crew's latest. Each row opens its tab.
const ic=k=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const row=(go,icon,title,sub,val='',attr='')=>`<button data-go="${go}"${attr}><span class="dot">${ic(icon)}</span><span class="t"><b>${title}</b><small>${sub}</small></span>${val!==''?`<span class="v">${val}</span>`:''}<span class="chev" aria-hidden="true">›</span></button>`;
const group=(h,rows)=>`<h2 class="sec">${h}</h2><div class="grp">${rows.join('')}</div>`;
function seasonRow(k){const z=zoneOf(k),h=k==='hunt'?'Hunting':'Fishing';
  if(!z)return row(k,k,h,"Pick your zone to see what's open",'',' data-pick="1"');
  const t=today(),n=listFor(k,z,t).filter(i=>i.s==='open').length;
  return row(k,k,h,`${S[k].short} ${z}${S[k].starts&&t<S[k].starts?', by the 2027 rules':''}`,n,` aria-label="${h}, ${n} open today in ${S[k].short} ${z}"`)}
// "May 17 to 21" or "May 30 to Jun 2": short enough for one line in a row.
const span=(a,b)=>{const f=s=>{const[y,m,d]=s.split('-');return new Date(y,m-1,d).toLocaleDateString('en-CA',{month:'short',day:'numeric'})};
  return!a||!b||a===b?f(a||b):f(a)+' to '+(a.slice(0,7)===b.slice(0,7)?+b.slice(8):f(b))};
function tripRow(t){
  const trip=recs('trip').filter(r=>(r.data.end||r.data.start||'')>=t).sort((a,b)=>(a.data.start||a.data.end).localeCompare(b.data.start||b.data.end))[0];
  if(!trip)return row('camp','camp','No trip planned','Add one under Camp');
  const d=trip.data,days=d.start?Math.round((new Date(d.start+'T12:00')-new Date(t+'T12:00'))/864e5):0,n=(d.going||[]).length;
  return row('camp','camp',esc(trip.title),join(span(d.start,d.end),n&&n+' going'),days<=0?'On now':days===1?'Tomorrow':days+' days')}
// The crew card: everyone in the crew (tap for their profile), then the crew's invite, leaderboard and settings.
function crewCard(c){if(!c)return'';const on=new Set(shown().map(l=>l.user_id));
  const ms=mates().sort((a,b)=>(b.user_id===me)-(a.user_id===me)||a.name.localeCompare(b.name));
  return`<h2 class="sec">${esc(c.name)}</h2><div class="grp">${ms.map(m=>`<button data-prof="${esc(m.user_id)}">${face(m.user_id)}<span class="t"><b>${esc(m.name)}${m.user_id===me&&m.name!=='You'?' (you)':''}</b><small>${join(m.user_id===c.owner&&'Runs this crew',on.has(m.user_id)&&'Sharing location')||'Crew member'}</small></span><span class="chev" aria-hidden="true">›</span></button>`).join('')}
    <button data-sheet="1"><span class="dot">${ic('crew')}</span><span class="t"><b>Invite, leaderboard and more</b><small>${ms.length} ${ms.length===1?'person':'people'} in this crew</small></span><span class="chev" aria-hidden="true">›</span></button></div>`}
function homeView(){
  const t=today(),c=db.crews.find(x=>x.id===crew),my=mates().find(m=>m.user_id===me)?.name,logs=[...recs('hunt'),...recs('fish')].sort(byDate).slice(0,3);
  return`<div class="hello"><button class="icon" data-go="settings" aria-label="Settings">${ic('settings')}</button><div><p class="lead hi">${new Date().toLocaleDateString('en-CA',{weekday:'long',month:'long',day:'numeric'})}</p><h1>${my&&my!=='You'?'Hey '+esc(my):esc(c?.name||'Tailgate')}</h1></div></div>
    ${group('Coming up',[tripRow(t)])}
    <h2 class="sec">Add</h2><div class="adds">${[['hunt','hunt','Hunt'],['fish','fish','Catch'],['task','task','Task']].map(([k,i,n])=>`<button data-add="${k}">${ic(i)}${n}</button>`).join('')}</div>
    ${group('Open today',[seasonRow('hunt'),seasonRow('fish')])}
    ${crewCard(c)}
    <h2 class="sec">Latest from the crew</h2>${logs.map(r=>`<div class="item"><div><b>${esc(r.title)}</b><p>${join(day(r.data.date),r.data.result,r.data.spot,nameOf(r.created_by))}</p></div></div>`).join('')||'<p class="empty">No hunts or catches logged yet.</p>'}`}
/* ---- settings ---- */
// Each setting is a list of choices, saved on this device. Add a setting by adding an entry here.
const SET={theme:{h:'Appearance',note:'Match phone follows your iPhone light or dark setting.',def:'system',o:[['system','Match phone'],['light','Light'],['dark','Dark']],apply:v=>document.documentElement.dataset.theme=v}};
// Opened from the button at the top left of Home, so it is not in the bottom bar.
const settingsView=()=>{const m=mates().find(x=>x.user_id===me);
  return'<div class="hello"><button class="icon" data-go="home" aria-label="Back to Home">‹</button><h1>Settings</h1></div>'
  +(m?`<h2 class="sec">Profile</h2><div class="grp"><button data-me="1">${face(me)}<span class="t"><b>${esc(m.name)}</b><small>Change your picture and name</small></span><span class="chev" aria-hidden="true">›</span></button></div>`:'')
  +Object.entries(SET).map(([k,s])=>{const v=store.get(k,s.def);
  return`<h2 class="sec">${s.h}</h2><div class="seg" role="group" aria-label="${s.h}">${s.o.map(([a,b])=>`<button data-set="${k}" data-val="${a}" aria-pressed="${a===v}">${b}</button>`).join('')}</div><p class="fine">${s.note}</p>`}).join('')};
// Your profile: picture and name, the same in every crew you're in.
function editProfile(){const m=mates().find(x=>x.user_id===me);if(!m)return;let pic=m.photo||null,add=null;
  const many=db.crews.length>1;
  open(`<form><h1>Your profile</h1><div id="pf"></div><label>Your name<input name="n" maxlength="40" required value="${esc(m.name)}"></label><p class="fine" style="margin:0">Everyone in ${many?'your crews':'your crew'} sees your name and picture.${many?' Changing them here changes them in every crew.':''}</p><p class="err"></p><div class="row"><button type="button" data-x>Cancel</button><button class="go">Save</button></div></form>`,
  f=>busy(f,async()=>{const n=f.n.value.trim();if(!n)throw new Error('Your name is blank.');let p=pic;
    if(add){p=`avatars/${me}/${uuid()}.jpg`;await api.upload(p,add.blob)}
    await api.profile(n,p);if(m.photo&&m.photo!==p)api.unphoto([m.photo]).catch(()=>{});close();await load()}));
  const pf=$('pf'),draw=()=>{pf.innerHTML=`<span class="big av">${esc(m.name.trim().charAt(0).toUpperCase())}${add?`<img src="${add.url}" alt="">`:pic?`<img data-ph="${esc(pic)}" alt="">`:''}</span>
    <div class="row"><label class="btn">${pic||add?'Change picture':'Add a picture'}<input type="file" accept="image/*"></label>${pic||add?'<button type="button" class="bad" data-rm="1">Remove</button>':''}</div>`;fillPics(pf)};
  draw();pf.onclick=e=>{if(e.target.closest('[data-rm]')){add=null;pic=null;draw()}};
  pf.onchange=async e=>{const file=e.target.files[0];if(!file)return;if(DEMO)return toast('Profile pictures need the database connected. This is the demo.');
    try{const blob=await shrink(file,600);add={blob,url:URL.createObjectURL(blob)};draw()}catch(x){toast(x.message)}}}
const V={
  home:homeView,
  settings:settingsView,
  hunt:()=>tabs('hunt')+(sub.hunt==='log'?strip('hunt')+head('Hunt log','hunt','Add hunt')+list(log('hunt'),'No hunts logged yet. Add what you saw, where, and the wind.'):seasonPage('hunt')),
  fish:()=>tabs('fish')+(sub.fish==='log'?strip('fish')+head('Catches','fish','Add catch')+list(log('fish'),'No catches logged yet.'):seasonPage('fish')),
  // Camp: trips, then tasks (each can go with a trip), then the gear list.
  camp:()=>{const g=recs('gear').sort(open1),tripOf=id=>id&&recs('trip').find(t=>t.id===id)?.title;
    const gi=r=>item(r,`<p>${join(r.data.who?nameOf(r.data.who):'Nobody has it yet',tripOf(r.data.trip))}</p>`);
    const ti=r=>{const d=r.data,late=d.due&&!d.done&&d.due<today();return item(r,`<p>${join(tripOf(d.trip),nameOf(d.who))}</p>${d.due?`<p class="${late?'late':''}">${late?'Overdue, was due':'Due'} ${day(d.due)}</p>`:''}`)};
    return head('Trips','trip','Add trip')+list(recs('trip').sort((a,b)=>{const p=x=>(x.data.end||x.data.start||'9')<today();return p(a)-p(b)||(p(a)?-1:1)*(a.data.start||'9').localeCompare(b.data.start||'9')}).map(r=>{const d=r.data,go=d.going||[],past=(d.end||d.start||'9')<today(),n=recs('task').filter(t=>t.data.trip===r.id&&!t.data.done).length;
      return item(r,`<p>${join(past&&'Past',[day(d.start),d.end!==d.start&&day(d.end)].filter(Boolean).join(' to '),n&&n+(n===1?' open task':' open tasks'))}</p>${addr(d.place)}${Number.isFinite(d.lat)?`<p>${dir(d)}</p>`:''}<p>${go.length?'In: '+go.map(u=>esc(nameOf(u))).join(', '):'Nobody is in yet'}</p>`,past?'':`<button data-going="${r.id}">${go.includes(me)?"I'm out":"I'm in"}</button>`)}),'No trips planned yet.')
      +head('Tasks','task','Add task','h2')+list(recs('task').sort(open1).map(ti),'No tasks yet. Add one, and pick a trip if it goes with one.')
      +head('Gear list','gear','Add gear','h2')+list(g.map(gi),'Add an item and who is bringing it.')}};
for(const k in V)$('s-'+k).onclick=e=>{const b=e.target.closest('button');if(!b)return;const{add,edit:ed,done,going,sub:sv,zone,find,change:cz,go,set,val}=b.dataset;
  if(set){store.set(set,val);SET[set].apply(val);return render(true)}
  if(b.dataset.prof)return profile(b.dataset.prof);if(b.dataset.sheet)return crewSheet();if(b.dataset.me)return editProfile();
  if(go){if(S[go]){sub[go]='all';picking[go]=!!b.dataset.pick;delete here[go]}return show(go)}
  if(sv){sub[k]=sv;picking[k]=true;delete here[k];render(true);$('s-'+k).scrollTop=0;return}if(cz){picking[k]=true;delete here[k];render(true);$('s-'+k).scrollTop=0;return}if(zone){sub[k]='all';return choose(k,zone)}if(find)return findZone(k);
  if(add)edit(add);else if(ed){const r=db.records.find(x=>x.id===ed);edit(r.kind,r)}
  else if(done||going){b.disabled=true;const want=b.getAttribute('aria-pressed')!=='true',inn=b.textContent==="I'm in";
    change(done||going,d=>{if(done)d.done=want;else d.going=[...(d.going||[]).filter(u=>u!==me),...(inn?[me]:[])]})}};

for(const k of['hunt','fish'])$('s-'+k).onchange=e=>{if(e.target.id==='zsel-'+k&&e.target.value)choose(k,e.target.value)};

/* ---- crew sheet: members, leaderboard, and each person's profile ---- */
const yr=String(new Date().getFullYear());
// Leaderboard: [title, kind of entry, points for one entry]. Counts this year's entries by each person.
const SCORE=[['Harvests','hunt',r=>r.data.result==='Harvested'?parseInt(r.data.count)||1:0],['Catches','fish',()=>1],['Hunts logged','hunt',()=>1]];
const score=(u,[,k,n])=>recs(k).filter(r=>r.created_by===u&&(r.data.date||'').startsWith(yr)).reduce((a,r)=>a+n(r),0);
const person=u=>`<button class="who" data-prof="${esc(u)}">${esc(nameOf(u))}${u===me?' (you)':''}</button>`;
const board=()=>SCORE.map(s=>{const rows=mates().map(m=>[m.user_id,score(m.user_id,s)]).sort((a,b)=>b[1]-a[1]);
  return`<h2 class="sec">${s[0]} in ${yr}</h2>${rows.map(([u,n])=>`<div class="item rank"><span>${n?rows.filter(r=>r[1]>n).length+1:''}</span><div>${person(u)}</div><b>${n}</b></div>`).join('')}`}).join('');
function crewSheet(pane='crew'){const c=db.crews.find(x=>x.id===crew);if(!c)return;const own=c.owner===me;
  const seg=`<div class="seg">${[['crew','Crew'],['board','Leaderboard']].map(([v,t])=>`<button data-pane="${v}" aria-pressed="${pane===v}">${t}</button>`).join('')}</div>`;
  open(`<div class="pad"><h1>${esc(c.name)}</h1>${seg}${pane==='board'?board()+'<button data-x>Close</button>':`${db.crews.length>1?`<label>Switch crew<select id="sw">${db.crews.map(x=>`<option value="${esc(x.id)}"${x.id===crew?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`:''}
  <div><b>Invite code: ${esc(c.code)}</b><p style="margin:2px 0 8px">Anyone with this code can join and see everything here, so send it only to people you trust.</p><button class="go" id="inv">Copy invite</button></div>
  <div>${mates().map(m=>`<div class="item"><div>${person(m.user_id)}${m.user_id===c.owner?'<p>Runs this crew</p>':''}</div>${own&&m.user_id!==me?`<button class="bad" data-k="${esc(m.user_id)}">Remove</button>`:''}</div>`).join('')}</div>
  <div class="row"><button id="ed">${own?'Edit crew':'Edit my name'}</button><button id="more">Join or start another crew</button></div><button class="bad" id="bye">${own?'Delete this crew':'Leave this crew'}</button><div class="row"><button id="out">Sign out</button><button data-x>Close</button></div>`}</div>`);
  $('dlg').querySelectorAll('[data-pane]').forEach(b=>b.onclick=()=>crewSheet(b.dataset.pane));
  $('dlg').querySelectorAll('[data-prof]').forEach(b=>b.onclick=()=>profile(b.dataset.prof,pane));
  if(pane==='board')return;
  if($('sw'))$('sw').onchange=e=>{crew=e.target.value;store.set('crew',crew);close();render()};
  $('inv').onclick=async()=>{const t=`Join ${c.name} on Tailgate: ${location.origin+location.pathname}\nAdd it to your Home Screen, sign up, then use code ${c.code}`;try{await navigator.clipboard.writeText(t);$('inv').textContent='Copied'}catch{toast('Could not copy. The code is '+c.code)}};
  const sure=(b,t,fn)=>b.onclick=async()=>{if(!b.dataset.s){b.dataset.s=1;b.textContent=t;return}b.disabled=true;try{await fn();close();await load()}catch(e){toast(e.message);b.disabled=false}};
  $('dlg').querySelectorAll('[data-k]').forEach(b=>sure(b,'Remove them?',()=>api.kick(c.id,b.dataset.k)));
  sure($('bye'),own?'Delete everything in it for everyone?':'Sure you want to leave?',async()=>{if(share?.crew===c.id){share=null;store.set('share',null);release();if(sending)await sending}await(own?api.drop:api.leave)(c.id)});
  $('ed').onclick=()=>open(`<form><h1>${own?'Edit crew':'Edit my name'}</h1>${own?`<label>Crew name<input name="c" maxlength="60" required value="${esc(c.name)}"></label>`:''}<label>Your name<input name="n" maxlength="40" required value="${esc(mates().find(m=>m.user_id===me)?.name)}"></label><p class="err"></p><div class="row"><button type="button" data-x>Cancel</button><button class="go">Save</button></div></form>`,
    f=>busy(f,async()=>{await api.rename(c.id,f.c?.value??c.name,f.n.value);close();await load()}));
  $('more').onclick=()=>{if(DEMO)return toast('Crews need the database connected. This is the demo.');close();gate()};$('out').hidden=DEMO;$('out').onclick=signOut}
function profile(u,back){const mine=k=>recs(k).filter(r=>r.created_by===u),recent=[...mine('hunt'),...mine('fish')].sort(byDate).slice(0,5);
  open(`<div class="pad"><div class="hello"><button class="icon" id="back" aria-label="Back">‹</button>${face(u,'dot mid')}<div><h1 class="hi">${esc(nameOf(u))}${u===me?' (you)':''}</h1><p class="fine" style="margin:0">${u===db.crews.find(x=>x.id===crew)?.owner?'Runs this crew':'Crew member'}</p></div></div>
    <div class="stats">${SCORE.map(s=>`<div><b>${score(u,s)}</b>${s[0]} in ${yr}</div>`).join('')}<div><b>${mine('pin').length}</b>Pins dropped</div></div>
    <div><h2 class="sec">Latest</h2>${recent.map(r=>`<div class="item"><div><b>${esc(r.title)}</b><p>${join(day(r.data.date),r.data.result,r.data.spot)}</p>${pics(r.data.photos)}</div></div>`).join('')||'<p class="empty">Nothing logged yet.</p>'}</div>
    ${u===me?'<button class="go" id="myEdit">Edit profile</button>':''}<button data-x>Close</button></div>`);
  if($('myEdit'))$('myEdit').onclick=editProfile;
  $('back').onclick=()=>back?crewSheet(back):close();fillPics($('dlg'))}

/* ---- shell ---- */
const I={home:'<path d="M3 11.500 12 4l9 7.500M5.500 10v10h13V10M10 20v-6h4v6"/>',map:'<path d="M12 21s7-6.5 7-12A7 7 0 0 0 5 9c0 5.500 7 12 7 12z"/><circle cx="12" cy="9" r="2.500"/>',hunt:'<path d="M9 21v-5c-4 0-6-2-6-6V4M3 9h4V5M15 21v-5c4 0 6-2 6-6V4M21 9h-4V5M9 16h6"/>',fish:'<path d="M2 12s4-6 10-6c4 0 7 4 7 6s-3 6-7 6C6 18 2 12 2 12zM18 12l4-4v8z"/><path d="M7 11h.01"/>',camp:'<path d="M12 4 2 20h20zM12 11l-5 9M12 11l5 9"/>',task:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.500 12 2.500 2.500 4.500-5"/>',
  crew:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.870M16 3.130a4 4 0 0 1 0 7.750"/><circle cx="9" cy="7" r="4"/>',
  me:'<path class="fill" d="M12 2.500 19 20.500 12 16.800 5 20.500z"/>',pin:'<path d="M12 21.500s-7-6.200-7-12a7 7 0 0 1 14 0c0 5.800-7 12-7 12z"/><circle cx="12" cy="9.500" r="2.500"/>',settings:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'};
$('nav').innerHTML=Object.entries({home:'Home',map:'Map',hunt:'Hunt',fish:'Fish',camp:'Camp'}).map(([k,t])=>`<button data-t="${k}">${ic(k)}${t}</button>`).join('');
$('locate').innerHTML=ic('me');$('addPin').innerHTML=ic('pin');
$('nav').onclick=e=>{const t=e.target.closest('[data-t]')?.dataset.t;if(t)show(t)};
function show(t){tab=t;render();if(t==='map')map?.invalidateSize()}
let drawn='',shownTab='';
function render(force){
  $('crewName').textContent=db.crews.find(c=>c.id===crew)?.name||'Tailgate';
  document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!=='s-'+tab);document.querySelectorAll('nav button').forEach(b=>b.dataset.t===(tab==='settings'?'home':tab)?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  if(V[tab]){const s=$('s-'+tab);if(force||!s.querySelector('input:focus,.zmap')){s.innerHTML=V[tab]();if(S[tab])placeZoneMap(tab)}else if(shownTab!==tab)zmaps[tab]?.map?.invalidateSize()}
  const sig=crew+JSON.stringify(db.records.map(r=>[r.id,r.updated_at,r.title,r.data.lat]));if(sig!==drawn){drawn=sig;renderPins()}
  shownTab=tab;renderPeople();fillPics()}
const ok=()=>(DEMO||session)&&!document.hidden;
setInterval(async()=>{if(!ok())return;if(!share&&store.get('unshare'))try{await api.unshare();if(!share)store.set('unshare',null)}catch{}
  await send();if(tab==='map'||share)await locs()},12000);
setInterval(()=>{if(ok()&&!$('dlg').open)load()},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(DEMO||session)){awake();load();send()}});
initMap();$('demo').hidden=!DEMO;render();
// Signed out (or not remembered): don't leave the last crew's data on this phone.
if(DEMO||session){load();awake();send();}else{if(store.get('cache'))clearLocal();gate()}
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(async()=>{
  // Keep this version's scripts and styles so the app opens without signal after the very first visit.
  const u=performance.getEntriesByType('resource').map(e=>e.name).filter(n=>n.startsWith(location.origin+'/_next/static/'));
  (await caches.open('tailgate-next-4')).addAll([...new Set(u)])}).catch(()=>{});
}
