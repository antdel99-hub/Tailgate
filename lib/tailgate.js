// The app itself: data, sharing, map and screens. Called once by components/Tailgate.js in the browser.
import { huntSpecies, fishSpecies } from './species.js';
import { suggest, placeAt } from './geocode.js';
import { shrink, twoSizes, takenAt } from './photo.js';
import { showLen, showWt, lenFrom, wtFrom, lenTo, wtTo } from './units.js';
import { TRIP_TYPES, GEAR_GROUPS, starter, suggestTrip } from './lists.js';
import { LEAD, watching, plus, reminders } from './reminders.js';
import { sun, moon, solunar, weather, weatherAt, weatherMany, SKY } from './sky.js';
import { GEAR } from './gear.js';
import { SPECIES, read, likeToday, patterns, todayFits } from './guide.js';
import { elevGrid, gridOf, landforms, landSpots, depthLines, targetDepth, waterSpots, pick, landCover, geeseSpots, grouseSpots, turkeySpots } from './spots.js';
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
  addMany:rs=>rs.length&&call('/rest/v1/records',{method:'POST',body:rs}),
  async edit(id,p){const r=await call('/rest/v1/records?id=eq.'+id,{method:'PATCH',body:p,prefer:'return=representation'});if(!r?.length)throw new Error('Someone already deleted that.')},
  del:id=>call('/rest/v1/records?id=eq.'+id,{method:'DELETE'}),
  share:l=>call('/rest/v1/locations?on_conflict=user_id',{method:'POST',body:{...l,user_id:me},prefer:'resolution=merge-duplicates'}),
  unshare:()=>call('/rest/v1/locations?user_id=eq.'+me,{method:'DELETE'}),
  create:(n,m)=>call('/rest/v1/rpc/create_crew',{method:'POST',body:{crew_name:n,my_name:m}}),
  async join(c,m){const id=await call('/rest/v1/rpc/join_crew',{method:'POST',body:{invite:c,my_name:m}});if(!id)throw new Error('That invite code did not match a crew');return id},
  rename:(c,n,m)=>call('/rest/v1/rpc/edit_crew',{method:'POST',body:{c,crew_name:n,my_name:m}}),
  myMap:()=>call('/rest/v1/rpc/my_map',{method:'POST',body:{}}).catch(e=>{if(e.status===404)throw new Error('My map needs the database upgrade in upgrades/2026-12-19-my-map.sql.');throw e}),
  profile:(n,p)=>call('/rest/v1/rpc/edit_profile',{method:'POST',body:{my_name:n,my_photo:p}}).catch(e=>{if(e.status===404)throw new Error('Profiles need the database upgrade in upgrades/2026-12-18-profiles.sql.');throw e}),
  homeGet:()=>call('/rest/v1/prefs?select=home'),
  homeSet:h=>call('/rest/v1/prefs?on_conflict=user_id',{method:'POST',body:{user_id:me,home:h,updated_at:new Date().toISOString()},prefer:'resolution=merge-duplicates'}),
  kick:(c,p)=>call('/rest/v1/rpc/remove_member',{method:'POST',body:{c,person:p}}),
  leave:c=>call(`/rest/v1/members?crew_id=eq.${c}&user_id=eq.${me}`,{method:'DELETE'}),
  drop:c=>call('/rest/v1/crews?id=eq.'+c,{method:'DELETE'}),
  upload:(path,blob)=>call('/storage/v1/object/photos/'+path,{method:'POST',body:blob}),
  sign:async paths=>(await call('/storage/v1/object/sign/photos',{method:'POST',body:{expiresIn:7200,paths}})).map(x=>[x.path,x.signedURL&&BASE+'/storage/v1'+x.signedURL]),
  unphoto:paths=>call('/storage/v1/object/photos',{method:'DELETE',body:{prefixes:paths}}),
  camList:(pins,n=60,from=0,cols='*')=>call(`/rest/v1/cam_photos?select=${cols}&pin_id=in.(${pins.join()})&order=taken_at.desc.nullslast,id&limit=${n}&offset=${from}`).catch(e=>{if(e.status===404)throw new Error('Camera photos need the database upgrade in upgrades/2026-12-29-camera-photos.sql.');throw e}),
  camAdd:x=>call('/rest/v1/cam_photos',{method:'POST',body:x}),
  camEdit:(id,p)=>call('/rest/v1/cam_photos?id=eq.'+id,{method:'PATCH',body:p}),
  camDel:id=>call('/rest/v1/cam_photos?id=eq.'+id,{method:'DELETE'})};

/* ---- demo: same calls, kept on this device ---- */
function demoApi(){
  const c='demo',rec=(kind,title,data,by='a')=>({id:uuid(),crew_id:c,kind,title,data,created_by:by,updated_at:new Date().toISOString()});
  const trip=rec('trip','Spring bear camp',{type:'Hunting',start:today(150),end:today(154),place:'Crown land, north end',lat:45.5462,lng:-78.5868,going:['a','me']});
  let d=store.get('demo.2')||{crews:[{id:c,name:'Sample crew',code:'DEMO',owner:'me'}],members:[{crew_id:c,user_id:'me',name:'You'},{crew_id:c,user_id:'a',name:'Mike'},{crew_id:c,user_id:'b',name:'Dave'}],
    records:[rec('pin','North field stand',{type:'Stand or blind',lat:45.554,lng:-78.602}),rec('pin','Camp',{type:'Camp spot',lat:45.549,lng:-78.593}),
      rec('pin','Boat launch',{type:'Boat launch',lat:45.5435,lng:-78.596}),rec('pin','Honey hole',{type:'Fishing spot',lat:45.5405,lng:-78.589,see:[],notes:'Only you can see this one.'},'me'),
      rec('hunt','White-tailed deer',{date:today(-32),time:'17:40',result:'Seen',count:'3',wind:'NW',windkm:'10',spot:'North field stand',notes:'Two does and a young buck, came out just before dark.'}),
      rec('hunt','White-tailed deer',{date:today(-30),time:'07:15',result:'Harvested',count:'1',method:'Rifle',ammo:'.308 Win 150 gr',tag:'1234567',kg:86.2,points:'8',spot:'North field stand',temp:'-4'}),
      rec('fish','Lake trout',{date:today(-200),time:'09:30',result:'Released',len_cm:61,kg:2.4,lure:'Silver spoon',rod:'7 ft medium spinning',spot:'East shore',wtemp:'12',clarity:'Clear'},'me'),
      rec('fish','Walleye',{date:today(-60),time:'19:10',result:'Kept',len_cm:48,kg:1.3,lure:'Jig and minnow',spot:'Honey hole'},'b'),
      trip,rec('gear','Canoe and paddles',{trip:trip.id,who:'a',cat:'Paddling'}),rec('gear','Camp stove',{trip:trip.id,who:'me',done:true,cat:'Cooking'},'me'),
      rec('food','Steaks and foil-pack potatoes',{trip:trip.id,meal:'Dinner',day:today(150),who:'a'}),
      rec('task','Buy bear licences',{trip:trip.id,who:'me',due:today(30)},'me'),rec('task','Scout bait sites',{trip:trip.id,who:'b',due:today(120)},'me'),
      rec('event','Moose draw results',{date:today(12),notes:'Check the draw results online.'},'me')],mine:null};
  const save=()=>store.set('demo.2',d),cp=x=>JSON.parse(JSON.stringify(x));
  const locs=()=>[...(d.mine?[d.mine]:[]),...[['a',45.5555,-78.599,40],['b',45.5475,-78.6075,900]].map(([u,lat,lng,s])=>({user_id:u,crew_id:c,lat,lng,acc:12,fix_at:new Date(Date.now()-s*1000).toISOString(),expires_at:new Date(Date.now()+36e5).toISOString()}))];
  const no=async()=>{throw new Error('Crews need the database connected. This is the demo.')};
  // A second sample crew, so putting a pin on more than one map can be tried.
  if(!d.crews.some(x=>x.id==='demo2')){d.crews.push({id:'demo2',name:'Deer camp',code:'DEMO2',owner:'a'});d.members.push({crew_id:'demo2',user_id:'me',name:'You'},{crew_id:'demo2',user_id:'a',name:'Mike'},{crew_id:'demo2',user_id:'c',name:'Luc'})}
  return{myMap:async()=>{let m=d.crews.find(x=>x.solo);if(!m){m={id:'mine',name:'My map',code:'',owner:'me',solo:true};d.crews.push(m);d.members.push({crew_id:'mine',user_id:'me',name:'You'});save()}return m.id},load:async()=>cp({crews:d.crews,members:d.members,records:d.records,locations:locs()}),locations:async()=>locs(),one:async id=>cp(d.records.find(r=>r.id===id)),
    add:async r=>{d.records.unshift({id:uuid(),created_by:'me',updated_at:new Date().toISOString(),...r});save()},
    addMany:async rs=>{for(const r of rs)d.records.unshift({id:uuid(),created_by:'me',updated_at:new Date().toISOString(),...r});save()},edit:async(id,p)=>{Object.assign(d.records.find(r=>r.id===id),p);save()},
    del:async id=>{d.records=d.records.filter(r=>r.id!==id);save()},share:async l=>{d.mine={...l,user_id:'me'};save()},profile:async(n,p)=>{for(const m of d.members)if(m.user_id==='me')Object.assign(m,{name:n,photo:p});save()},unshare:async()=>{d.mine=null;save()},homeGet:async()=>[],homeSet:async()=>{},camList:async()=>[],camAdd:no,camEdit:no,camDel:no,create:no,join:no,rename:no,kick:no,upload:no,sign:async()=>[],unphoto:async()=>{},leave:no,drop:no}}
const api=DEMO?demoApi():live;

/* ---- state ---- */
let db=store.get('cache')||{crews:[],members:[],records:[],locations:[]},crew=store.get('crew'),tab='home',mine=null;
// The map shows the crew's pins, or your own map's (onMine) that only you can see.
let onMine=store.get('mymap')===true;const mapCrew=()=>onMine&&db.solo?db.solo:crew;
const recs=k=>db.records.filter(r=>r.crew_id===crew&&r.kind===k),mates=()=>db.members.filter(m=>m.crew_id===crew);
const nameOf=u=>db.members.find(m=>m.crew_id===crew&&m.user_id===u)?.name||(u?'Former member':'Anyone');
// Someone's picture in a circle, or the first letter of their name if they haven't added one. cls sets the size.
const face=(u,cls='dot')=>{const m=db.members.find(x=>x.crew_id===crew&&x.user_id===u);
  return`<span class="${cls} av">${esc((m?.name||'?').trim().charAt(0).toUpperCase())}${m?.photo?`<img data-ph="${esc(m.photo)}" alt="">`:''}</span>`};
// A picture that can't load (no signal, or deleted) leaves the letter showing instead of a broken image.
document.addEventListener('error',e=>{if(e.target.closest?.('.av'))e.target.hidden=true},true);
let toastT;const toast=m=>{const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,5000);
  if($('dlg').open)$('dlg').append(t);else document.body.append(t)};
/* ---- new pins and lines are kept on this device first, then sent. With no signal they wait here, and go the next time Tailgate is open with signal ----
   localStorage holds the entries (each with whose it is, and "also": the other maps to copy it to); IndexedDB holds their photos, under the name they'll have once uploaded. */
const queue=()=>store.get('queue',[]),myQueue=()=>queue().filter(q=>q.created_by===me);
const setQueue=l=>{try{localStorage.setItem('tg.queue',JSON.stringify(l))}catch{throw new Error('This device is out of space, so the pin could not be saved.')}};
const sameAlready=e=>{if(!/duplicate|already exists/i.test(e.message))throw e};   // an earlier try got through, only its answer was lost
// Waiting entries show beside the ones from the server.
function withQueue(){const l=myQueue(),ids=new Set(l.map(q=>q.id));db.records=[...l.map(({at,told,...q})=>({...q,kind:'pin',updated_at:at,pending:true})),...db.records.filter(x=>!x.pending&&!ids.has(x.id))]}
const saveCache=()=>{if(!DEMO)store.set('cache',{...db,records:db.records.filter(x=>!x.pending)})};
let flushing=null;
const flush=()=>flushing??=(async()=>{let sent=0,told=0;
  for(const q of myQueue()){const{id,crew_id,title}=q,data={...q.data};
    try{
      if(data.photos){const have=[];for(const p of data.photos){const b=await kvGet('ph:'+p).catch(()=>null);if(b){await api.upload(p,b).catch(sameAlready);have.push(p)}}data.photos=have}
      await api.add({id,crew_id,kind:'pin',title,data}).catch(sameAlready);
      if(q.also?.length)await copyTo(q.also.map(c=>({c,on:true})),id)}
    catch(e){if(e instanceof Offline||!e.status||[401,408,429].includes(e.status)||e.status>=500)break;
      setQueue(queue().map(x=>x.id===id?{...x,err:e.message}:x));const x=db.records.find(x=>x.id===id);if(x)x.err=e.message;continue}
    setQueue(queue().filter(x=>x.id!==id));for(const p of q.data.photos||[])kvDel('ph:'+p).catch(()=>{});
    const x=db.records.find(x=>x.id===id);if(x)delete x.pending;saveCache();sent++;if(q.told)told++}
  return{sent,told}})().finally(()=>flushing=null);
async function sync(){const{sent,told}=await flush();if(told)toast(told===1?'Signal is back. Your waiting pin was sent.':`Signal is back. Your ${told} waiting pins were sent.`);if(sent)await load()}
// Save a new pin or line, or one still waiting. add: its new photos, as [name, picture].
async function savePin(q,add=[]){
  for(const[p,b]of add){try{await kvSet('ph:'+p,b)}catch{throw new Error('This device could not keep the photo. Take it off, save the pin, and add the photo later.')}seen[p]={u:URL.createObjectURL(b),t:Infinity}}
  const l=queue(),i=l.findIndex(x=>x.id===q.id),n={...l[i],...q,created_by:me,at:new Date().toISOString(),err:undefined};i<0?l.push(n):l[i]=n;setQueue(l);
  withQueue();close();render();
  sync().then(()=>{const w=queue().find(x=>x.id===q.id);if(!w)return;
    if(w.err)return toast(`${w.title} is only on this device. It couldn't be sent: ${w.err}`);
    setQueue(queue().map(x=>x.id===w.id?{...x,told:true}:x));toast('No signal, so it\'s saved on this device. It sends the next time Tailgate is open with signal.')}).catch(e=>toast(e.message))}
// The waiting copy of an entry, once nothing is being sent. Undefined when it has already gone.
const waiting=async r=>{if(!r?.pending)return;await flushing?.catch(()=>{});return queue().find(q=>q.id===r.id)};
async function delRec(r){const q=await waiting(r);if(!q){const files=isCam(r)&&!DEMO?await camFiles(r.id):[];await api.del(r.id);for(let i=0;i<files.length;i+=100)api.unphoto(files.slice(i,i+100)).catch(()=>{});return}
  setQueue(queue().filter(x=>x.id!==r.id));for(const p of q.data.photos||[])kvDel('ph:'+p).catch(()=>{});db.records=db.records.filter(x=>x.id!==r.id)}
addEventListener('online',()=>{if((DEMO||session)&&myQueue().length)load()});
let loadSeq=0;
async function load(){const n=++loadSeq;
  try{const d=await api.load();if(n!==loadSeq||(!DEMO&&!session))return;db=d;db.solo=db.crews.find(c=>c.solo)?.id||null;db.crews=db.crews.filter(c=>!c.solo);saveCache();withQueue();if(myQueue().length)sync().catch(()=>{});$('net').textContent='';
    if(!db.crews.some(c=>c.id===crew)){crew=db.crews[0]?.id||null;store.set('crew',crew)}
    if(share&&!db.crews.some(c=>c.id===share.crew)){share=null;store.set('share',null)}
    if(!crew)gate();else if($('gate').dataset.k==='crew')closeGate();homeSync()}
  catch(e){$('net').textContent=e instanceof Offline?'No signal, showing last saved':e.message}
  render()}
function clearLocal(){session=null;me=null;share=null;crew=null;mine=null;db={crews:[],members:[],records:[],locations:[]};tab1.set(null);for(const k of['session','cache','share','unshare','crew','home','homeDirty'])store.set(k,null)}

/* ---- sign in and crew ---- */
const closeGate=()=>{$('gate').hidden=true;$('gate').dataset.k='';setTimeout(()=>map?.invalidateSize(),50)};
function gate(msg=''){
  const g=$('gate'),k=session?'crew':'sign';if(!g.hidden&&g.dataset.k===k&&!msg)return;g.hidden=false;g.dataset.k=k;
  const tip=/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone?'<p><b>First:</b> in Safari tap Share, then Add to Home Screen, and open Tailgate from there. Sign in there, not here.</p>':'';
  if(!session){g.innerHTML=`<div><h1>Tailgate</h1><p>Your crew, camp and catches on one map.</p>${tip}<form><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="pw" type="password" autocomplete="current-password" minlength="8" required></label><label class="remember"><input name="rem" type="checkbox"${store.get('remember',true)?' checked':''}>Remember me on this phone</label><p class="err">${esc(msg)}</p><button class="go" value="in">Sign in</button><button value="up">Create an account</button><button type="button" class="forgot" data-forgot>Forgot your password?</button></form></div>`;
    g.querySelector('[data-forgot]').onclick=()=>forgotPw(g.querySelector('[name=email]').value.trim());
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
// Forgot your password: Supabase emails a link back to Tailgate that signs you in just long enough to pick a new one.
function forgotPw(email=''){const g=$('gate'),back=()=>{g.dataset.k='';gate()};g.hidden=false;g.dataset.k='forgot';
  g.innerHTML=`<div><h1>Reset password</h1><p>Enter the email you sign in with, and we'll email you a link to pick a new password.</p><form><label>Email<input name="email" type="email" autocomplete="username" required value="${esc(email)}"></label><p class="err"></p><button class="go">Email me a link</button><button type="button" data-back>Back to sign in</button></form></div>`;
  const f=g.querySelector('form');f.querySelector('[data-back]').onclick=back;if(!email)f.email.focus();
  f.onsubmit=e=>{e.preventDefault();busy(f,async()=>{const em=f.email.value.trim();
    await call('/auth/v1/recover?redirect_to='+encodeURIComponent(location.origin+'/'),{method:'POST',auth:false,body:{email:em}}).catch(x=>{throw x.status===429?new Error('Too many reset emails were sent. Wait a few minutes and try again.'):x});
    g.innerHTML=`<div><h1>Check your email</h1><p>If ${esc(em)} has a Tailgate account, a link to reset the password is on its way. It can take a minute, so check junk mail too.</p><p>The link works once, so open the newest email if you asked more than once.</p><button class="go" data-back>Back to sign in</button></div>`;g.querySelector('[data-back]').onclick=back})}}
// Back from the reset email: pick the new password here. Returns true when the address was a reset link.
async function fromResetLink(){const h=new URLSearchParams(location.hash.slice(1));if(!h.get('type')&&!h.get('error'))return false;
  history.replaceState(null,'',location.pathname+location.search);
  if(h.get('error')){gate(h.get('error_code')==='otp_expired'?'That reset link expired or was already used. Tap Forgot your password to get a new one.':'That link did not work. Tap Forgot your password to get a new one.');return true}
  if(h.get('type')!=='recovery'||!h.get('access_token'))return false;
  const g=$('gate');g.hidden=false;g.dataset.k='reset';g.innerHTML='<div><h1>Reset password</h1><p>Checking the link…</p></div>';
  let u;try{const r=await fetch(BASE+'/auth/v1/user',{headers:{apikey:KEY,Authorization:'Bearer '+h.get('access_token')},cache:'no-store'});if(!r.ok)throw 0;u=await r.json();
    keep({access_token:h.get('access_token'),refresh_token:h.get('refresh_token'),expires_in:+h.get('expires_in')||3600,user:u})}
  catch{g.dataset.k='';gate('That reset link did not work. Tap Forgot your password to get a new one.');return true}
  g.innerHTML=`<div><h1>New password</h1><p>Pick a new password for Tailgate. At least 8 characters.</p><form><input name="email" type="email" autocomplete="username" value="${esc(u.email||'')}" hidden>
    <label>New password<input name="pw" type="password" autocomplete="new-password" minlength="8" required></label><label>Type it again<input name="pw2" type="password" autocomplete="new-password" minlength="8" required></label><p class="err"></p><button class="go">Save new password</button></form></div>`;
  const f=g.querySelector('form');f.pw.focus();
  f.onsubmit=e=>{e.preventDefault();busy(f,async()=>{if(f.pw.value!==f.pw2.value)throw new Error('The two passwords are not the same.');
    await call('/auth/v1/user',{method:'PUT',body:{password:f.pw.value}});closeGate();toast('Password changed. You are signed in.');startUp()})};return true}
async function busy(f,fn){const b=[...f.querySelectorAll('button')],er=f.querySelector('.err');b.forEach(x=>x.disabled=true);if(er)er.textContent='';
  try{await fn()}catch(e){if(er)er.textContent=e.message;else toast(e.message)}finally{b.forEach(x=>x.disabled=false)}}
async function signOut(){if(myQueue().length){await flush().catch(()=>{});const n=myQueue().length;if(n)return toast(`${n===1?'A pin is':n+' pins are'} still only on this device. Sign out once ${n===1?'it has':'they have'} been sent, or delete ${n===1?'it':'them'} first.`)}
  if(store.get('push'))await pushOff().catch(()=>{});if(share||store.get('unshare')){await stopShare();if(store.get('unshare'))return toast('No connection, so your shared location is still up. Sign out once you have signal.')}
  call('/auth/v1/logout?scope=local',{method:'POST'}).catch(()=>{});clearLocal();$('dlg').close();render();gate()}

/* ---- location sharing ---- */
let share=store.get('share'),sending=null,gpsMsg='';
const fix=()=>mine&&Date.now()-mine.got<10000?Promise.resolve(mine):new Promise((ok,no)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>{mine={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy,at:p.timestamp,got:Date.now()};ok(mine)},no,{enableHighAccuracy:true,maximumAge:10000,timeout:14000}):no({code:2}));
const UA=navigator.userAgent,phone=/iPhone|iPad/.test(UA)||/Mac/.test(UA)&&navigator.maxTouchPoints>1,android=/Android/.test(UA),mac=!phone&&/Mac/.test(UA),win=/Windows/.test(UA);
// Phones and tablets freeze a page that isn't on screen. A computer keeps running it, so it keeps sharing from a tab in the background.
const mobile=phone||android;
// Heading out texts your check-in contacts through Messages, so it shows on phones and on Macs (which have Messages), not on other computers.
const canOut=mobile||mac;
const gpsErr=e=>e.code!==1?'Could not get your location. Try again, outside or near a window if you can.':phone?'Location is blocked. In iPhone Settings > Privacy & Security > Location Services, turn it on and allow it for Safari Websites, then try again.'
  :android?'Location is blocked. Turn on Location in your phone settings, and allow it for this site in your browser, then try again.'
  :mac?'Location is blocked. Allow it for this site in your browser, and in System Settings > Privacy & Security > Location Services turn it on for the browser.'
  :win?'Location is blocked. Allow it for this site in your browser, and in Windows Settings > Privacy & security > Location turn on Location services and "Let desktop apps access your location", then try again.'
  :'Location is blocked. Allow it for this site in your browser settings, then try again.';
// For placing a pin: reads GPS for up to 12 s and keeps the closest reading, instead of taking the first one. Stops early when it's
// as good as phones get. A computer's position doesn't get better by waiting. on: called with the best so far. live: false once nobody is waiting for it.
const steady=(on,live=()=>true)=>new Promise((ok,no)=>{if(!navigator.geolocation)return no({code:2});let best=null,err=null,w=null,t=null;
  const end=()=>{clearTimeout(t);navigator.geolocation.clearWatch(w);best?ok(best):no(err||{code:3})};
  t=setTimeout(()=>best?end():t=setTimeout(end,14000),mobile?12000:3000);
  w=navigator.geolocation.watchPosition(p=>{const c=p.coords;mine={lat:c.latitude,lng:c.longitude,acc:c.accuracy,at:p.timestamp,got:Date.now()};if(!best||mine.acc<best.acc){best=mine;on?.(best)}if(best.acc<=4||!live())end()},
    e=>{err=e;if(e.code===1)end()},{enableHighAccuracy:true,maximumAge:0,timeout:25000})});
const accTxt=a=>a<=10?`Pinned where you are, within about ${a} m. Tap the map to move it.`:a<=100?`Pinned, but only within about ${a} m (the circle). For a closer spot, try again in the open or tap the map.`
  :`Only a rough spot, within about ${a<1000?a+' m':(a/1000).toFixed(1)+' km'}. Tap the map to move it.${phone?' If this keeps happening, turn on Precise Location for Safari Websites in iPhone Settings > Privacy & Security > Location Services.':''}`;
const roughFix=()=>fix().catch(e=>{if(e.code===1||!navigator.geolocation)throw e;return new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(p=>{mine={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy,at:p.timestamp,got:Date.now()};ok(mine)},no,{enableHighAccuracy:false,maximumAge:300000,timeout:20000}))});
function send(){
  if(!share||document.hidden&&mobile)return Promise.resolve();
  if(Date.now()>=share.until){stopShare();return Promise.resolve()}
  // roughFix: computers without GPS fall back to a Wi-Fi position rather than failing.
  return sending??=(async()=>{const s=share;try{const p=await roughFix();if(share!==s)return;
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
  const c=db.crews.find(x=>x.id===crew);open(`<form><h1>Share my location</h1><p>Everyone in <b>${esc(c.name)}</b> (${mates().length}) will see where you are, on a phone or a computer. ${mobile?"Keep Tailgate open with the screen on: it can't update from your pocket.":'Keep this tab open. It keeps sharing while you use other tabs and windows.'}</p>
  <label>For how long<select name="h"><option value="1">1 hour</option><option value="4" selected>4 hours</option><option value="12">12 hours</option></select></label><p class="err"></p><div class="row"><button type="button" data-x>Cancel</button><button class="go">Start sharing</button></div></form>`,
  f=>busy(f,async()=>{faceOn(true);try{await roughFix()}catch(e){throw new Error(gpsErr(e))}if(sending)await sending;store.set('unshare',null);share={crew,until:Date.now()+f.h.value*36e5};store.set('share',share);close();awake();render();await send();map?.setView([mine.lat,mine.lng],14);await locs()}))}

/* ---- map ---- */
let map,pinLayer,userLayer,shapeLayer,crownLayer,depthLayer,windLayer;
const ago=s=>{s=Math.max(0,(Date.now()-new Date(s))/1000);return s<60?'just now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' h ago':Math.floor(s/86400)+' d ago'};
const far=(a,b)=>{const r=Math.PI/180,x=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2,m=12742000*Math.asin(Math.sqrt(x));return m<1000?Math.round(m/10)*10+' m':(m/1000).toFixed(1)+' km'};
const dir=d=>`<a target="_blank" rel="noopener" href="https://maps.apple.com/?daddr=${+d.lat},${+d.lng}">Directions</a>`;
// An address as a line that opens it in Maps.
const addr=a=>a?`<p><a target="_blank" rel="noopener" href="https://maps.apple.com/?q=${encodeURIComponent(a)}">${esc(a)}</a></p>`:'';
// Everyone sharing with this crew, from any phone or computer. Your own spot shows too when you're sharing from another device
// signed in to the same account (not just after you stopped here, while the delete waits for signal).
const shown=()=>db.locations.filter(l=>l.crew_id===crew&&new Date(l.expires_at)>Date.now()&&(l.user_id!==me||share||!store.get('unshare')));
const otherMe=x=>x.user_id===me&&!share;
const TILES={Topo:['https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:19,maxNativeZoom:17,attribution:'© OpenStreetMap, SRTM | © OpenTopoMap (CC-BY-SA)'}],
  Satellite:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,maxNativeZoom:17,attribution:'© Esri, Maxar, Earthstar Geographics'}],
  Road:['https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}]};
// The background the crew map last used, for the smaller maps in forms and trips.
const tiles=(n=store.get('layer'))=>L.tileLayer(...(TILES[n]||TILES.Topo));
function initMap(){
  if(!L){$('map').innerHTML='<p style="padding:20px">The map needs a connection the first time. Reopen Tailgate when you have signal.</p>';return}
  const lay=Object.fromEntries(Object.keys(TILES).map(n=>[n,tiles(n)]));
  const v=store.get('view')||(DEMO?{c:[45.551,-78.6],z:14}:{c:[45.2,-79.2],z:7}),pick=lay[store.get('layer')]?store.get('layer'):'Topo';
  shootLayer=L.layerGroup();
  map=L.map('map',{zoomControl:false}).setView(v.c,v.z);lay[pick].addTo(map);shapeLayer=L.layerGroup();crownLayer=lio('LIO_Open08',34,{type:'esriSFS',style:'esriSFSSolid',color:[46,160,67,80],outline:{type:'esriSLS',style:'esriSLSSolid',color:[30,120,50,200],width:1}},8);
  depthLayer=lio('LIO_Open01',30,{type:'esriSLS',style:'esriSLSSolid',color:[21,88,214,210],width:.800},11,'[DEPTH]');windLayer=L.layerGroup();
  boatLayer=L.layerGroup();
  // Under your own drawings and pins, and never in the way of a tap on them.
  map.createPane('parcels').style.cssText='z-index:350;pointer-events:none';parcelLayer=L.layerGroup();
  lotLayer=lio('LIO_Open06',2,{type:'esriSFS',style:'esriSFSNull',outline:{type:'esriSLS',style:'esriSLSDash',color:[121,72,32,220],width:1}},12,'[LOT_IDENT] CONCAT ", " CONCAT [CONCESSION_IDENT]',{at:'esriServerPolygonPlacementAlwaysHorizontal',color:[121,72,32,255]});
  const OV={[DRAWN]:shapeLayer,[PARCEL]:parcelLayer,[LOTS]:lotLayer,[CROWN]:crownLayer,[DEPTH]:depthLayer,[WIND]:windLayer,[BOAT]:boatLayer,[SHOOT]:shootLayer};
  L.control.layers(lay,OV,{position:'topright'}).addTo(map);
  for(const[n,l]of Object.entries(OV))if(n!==SHOOT&&store.get('ov',{[DRAWN]:true})[n])l.addTo(map);
  map.on('overlayadd overlayremove',e=>{const n=e.name;if(n===SHOOT)return;store.set('ov',{...store.get('ov',{[DRAWN]:true}),[n]:e.type==='overlayadd'});if(n===WIND){if(e.type==='overlayadd')loadWind();else windLayer.clearLayers()}});
  map.on('moveend',()=>{if(map.hasLayer(windLayer))loadWindSoon();if(map.hasLayer(boatLayer))loadOsmBoatsSoon();if(map.hasLayer(parcelLayer))loadParcelsSoon()});
  map.on('overlayadd',e=>{if(e.layer===parcelLayer)parcelsOn(true)});map.on('overlayremove',e=>{if(e.layer===parcelLayer)parcelsOn(false)});if(map.hasLayer(parcelLayer))parcelsOn(true);
  map.on('overlayadd',e=>{if(e.layer===boatLayer)boatsOn(true)});map.on('overlayremove',e=>{if(e.layer===boatLayer)boatsOn(false)});if(map.hasLayer(boatLayer))boatsOn(true);{const sc=L.control.scale({imperial:false}).addTo(map).getContainer();$('maptl')?.append(sc)}
  {const rs=store.get('rec');if(rs?.pts?.length)setTimeout(()=>{startRec({...rs,paused:true});toast('Your walk was kept. Tap Resume to keep recording.')},300)}
  map.on('overlayadd',e=>{if(e.layer===shootLayer){store.set('shoot',true);loadShoot()}});
  map.on('overlayremove',e=>{if(e.layer===shootLayer){store.set('shoot',false);$('shootKey').hidden=true}});
  map.on('click',e=>{if(placed){const p=placed;placing(false);return p.ok({lat:+e.latlng.lat.toFixed(6),lng:+e.latlng.lng.toFixed(6)})}if(dr)return drawTap(e.latlng);if(map.hasLayer(shootLayer)&&shootData&&!placed)return shootAt(e.latlng);if(map.hasLayer(parcelLayer))parcelAt(e.latlng)});
  if(store.get('shoot'))shootLayer.addTo(map),loadShoot();
  // Find me and Add pin sit under the Layers button, as square buttons like it.
  const btns=L.control({position:'topright'});btns.onAdd=()=>{const d=$('mapbtns');L.DomEvent.disableClickPropagation(d);return d};btns.addTo(map);
  pinLayer=L.layerGroup().addTo(map);userLayer=L.layerGroup().addTo(map);
  map.on('zoomend',()=>{drawPins();map.getContainer().classList.toggle('near',map.getZoom()>=14)});map.getContainer().classList.toggle('near',map.getZoom()>=14);
  map.on('baselayerchange',e=>store.set('layer',e.name));map.on('moveend',()=>{const c=map.getCenter();store.set('view',{c:[c.lat,c.lng],z:map.getZoom()})})}
/* ---- shooting restrictions: a map layer of where shooting is banned or limited (app/shoot/route.js) ---- */
// It never marks anywhere as fine to shoot. Town bylaws also ban shooting near houses and in settlements, which can't be drawn.
const SHOOT='Shooting restrictions',SK={no:['#d32f2f','No shooting'],check:['#e69500','Check the rules'],ask:['#8e44ad','Ask the First Nation']};
let shootLayer,shootData=null,shootLoading=null;
function loadShoot(){
  $('shootKey').hidden=false;$('shootKey').innerHTML=shootKey(!shootData);
  if(shootData||shootLoading)return;
  shootLoading=fetch('/shoot').then(r=>r.ok?r.json():Promise.reject()).then(j=>{
    // A box around each area, so a tap only tests the few areas near it.
    for(const f of j.features){let a=180,b=90,c=-180,d=-90;const walk=x=>typeof x[0]==='number'?(a=Math.min(a,x[0]),b=Math.min(b,x[1]),c=Math.max(c,x[0]),d=Math.max(d,x[1])):x.forEach(walk);walk(f.geometry.coordinates);f.bb=[a,b,c,d]}
    shootData=j;
    L.geoJSON(j,{renderer:L.canvas({padding:.5}),interactive:false,style:f=>{const k=f.properties.k;return{color:SK[k][0],weight:1.5,fillColor:SK[k][0],fillOpacity:k==='no'?.32:.24,dashArray:k==='check'?'6 4':null}}}).addTo(shootLayer);
    $('shootKey').innerHTML=shootKey()})
  .catch(()=>{toast("Shooting restrictions didn't load. Check your signal, then turn the layer on again.");map.removeLayer(shootLayer)}).finally(()=>shootLoading=null)}
const shootKey=busy=>`${Object.values(SK).map(([c,t])=>`<span><i style="--k:${c}"></i>${t}</span>`).join('')}<b>No shading isn't permission.</b>${busy?'<span>Loading…</span>':''}<button id="shootRules">Rules</button>`;
// Is a point inside a polygon? Even-odd over all rings, so holes count.
const inRing=(x,y,r)=>{let o=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[c,d]=r[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)o=!o}return o};
const inGeo=(x,y,g)=>(g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]).some(p=>p.reduce((o,r)=>o!==inRing(x,y,r),false));
const shootTxt=p=>{const n=p.n?`<b>${esc(p.n)}</b>: `:'';
  if(p.s==='park')return`${n}Provincial park. Hunting is allowed only in some parks, in the parts and seasons the hunting regulations list. Check before you shoot.`;
  if(p.s==='federal')return p.k==='no'?`${n}Parks Canada land. Hunting and shooting are not allowed.`:`${n}${esc(p.w)}. Federal rules limit hunting and firearms here. Check before you shoot.`;
  if(p.s==='reserve')return`${n}First Nation reserve. Don't hunt or shoot without the First Nation's permission.`;
  if(p.s==='townpark')return`${n}Town park. Town bylaws almost always ban shooting in parks.`;
  return`<b>${esc(p.w)}</b>: no shooting here${p.n?` (${esc(p.n)})`:''}.${p.l?` <a target="_blank" rel="noopener" href="${esc(p.l)}">Read the bylaw</a>`:''}`};
function shootAt(ll){const x=ll.lng,y=ll.lat,hits=shootData.features.filter(f=>x>=f.bb[0]&&x<=f.bb[2]&&y>=f.bb[1]&&y<=f.bb[3]&&inGeo(x,y,f.geometry));
  const order={no:0,ask:1,check:2};hits.sort((a,b)=>order[a.properties.k]-order[b.properties.k]);
  const box=document.createElement('div');box.className='shootpop';
  const lot=map.hasLayer(parcelLayer)?parcelTxt(ll):'';
  const draw=t=>box.innerHTML=`${lot}${hits.map(f=>`<p><i style="--k:${SK[f.properties.k][0]}"></i><span>${shootTxt(f.properties)}</span></p>`).join('')||'<p>No restricted area is mapped here. That is not permission to shoot.</p>'}
    <p class="fine">${t}</p><p class="fine">Never shoot from or across a road. On private land, get the owner's permission first.</p>`;
  draw('Finding the town…');L.popup({maxWidth:300}).setLatLng(ll).setContent(box).openOn(map);
  fetch(`/shoot?at=${y.toFixed(4)},${x.toFixed(4)}`).then(r=>r.ok?r.json():Promise.reject()).then(t=>draw(t.town?`You're in ${esc(t.town)}${t.upper?', '+esc(t.upper):''}. Its firearms bylaw may ban shooting here even where nothing is shaded, for example near houses or in a settlement.`
    :'No town here (unorganized area), so no town bylaw applies. Provincial and federal rules still do.')).catch(()=>draw("Couldn't look up the town. Check the local town's firearms bylaw."))}
function shootRules(){const d=shootData,towns=d?.towns||[];
  open(`<div class="pad"><h1>Shooting restrictions</h1>
    <p>The map shades areas where shooting is banned or limited. <b>An area without shading is not permission to shoot.</b> Tap the map to see what applies at a spot, and which town it's in.</p>
    <h2 class="sec">What's shaded</h2>
    <p><i class="sw" style="--k:${SK.no[0]}"></i><b>No shooting:</b> national parks, town parks, and the no-discharge areas in the firearms bylaws of ${towns.map(t=>t.link?`<a target="_blank" rel="noopener" href="${esc(t.link)}">${esc(t.town)}</a>`:esc(t.town)).join(', ')}. These are the only towns that publish their bylaw areas as map data.</p>
    <p><i class="sw" style="--k:${SK.check[0]}"></i><b>Check the rules first:</b> provincial parks (hunting is allowed only in some, in the parts and seasons the regulations list) and federal wildlife areas, bird sanctuaries, historic sites and canals.</p>
    <p><i class="sw" style="--k:${SK.ask[0]}"></i><b>Ask permission:</b> First Nation reserves.</p>
    <h2 class="sec">Rules the map can't show</h2>
    <p>You must not shoot from or across a road right of way anywhere in Ontario. In most of Southern Ontario you can't have a loaded firearm on or near one.</p>
    <p>Most towns ban shooting in built-up areas and within set distances of houses, schools and roads. Outside the towns listed above, read the local town's firearms discharge bylaw.</p>
    <p>On private land, get the owner's permission first. Hunting hours, seasons and Sunday gun hunting have their own rules: see Hunt, Seasons.</p>
    <p class="fine">Boundaries are simplified and can be off by tens of metres. Areas from the <a target="_blank" rel="noopener" href="https://geohub.lio.gov.on.ca/">Ontario GeoHub</a> and each town's map${d?.copied?`, loaded ${day(d.copied)}`:''}${d?.missing?.length?`. Not loaded this time: ${esc(d.missing.join(', '))}`:''}. This is a guide, not the law: see the <a target="_blank" rel="noopener" href="https://www.ontario.ca/document/ontario-hunting-regulations-summary/general-regulations">hunting regulations</a>.</p>
    <button data-x>Close</button></div>`)}
$('shootKey').onclick=e=>{if(e.target.id==='shootRules')shootRules()};
/* ---- photos: private to the crew, shown through links that run out after a couple of hours ---- */
const seen={},pics=a=>a?.length?`<div class="pics">${a.map(p=>`<img data-ph="${esc(p)}" alt="Photo">`).join('')}</div>`:'';
async function fillPics(root=document){const imgs=[...root.querySelectorAll('img[data-ph]:not([src])')],need=[...new Set(imgs.map(i=>i.dataset.ph).filter(p=>!(seen[p]?.t>Date.now())))];
  if(need.length)try{for(const[p,u]of await api.sign(need))if(u)seen[p]={u,t:Date.now()+36e5}}catch{}
  for(const i of imgs)if(seen[i.dataset.ph])i.src=seen[i.dataset.ph].u}
document.addEventListener('click',e=>{const i=e.target.closest('div.pics>img[src]');if(i)window.open(i.src,'_blank')});
// This device's own spot: a dot on the exact place, with an arrow and a cone for the way you face once the phone reports it.
const SELF='<span class="cone"></span><svg class="selfdot" viewBox="-24 -24 48 48" aria-hidden="true"><path class="arr" d="M0 -22 L9.500 -9 Q0 -14 -9.500 -9 Z"/><circle r="9"/></svg>';
const mark=(cls,t)=>L.divIcon({className:'',iconSize:[0,0],html:`${/\bself\b/.test(cls)?SELF:''}<div class="mk ${cls}">${esc(t)}</div>`});
// Pin types and their icons. Hunts, catches and trips with a spot show on the map too, with their tab's icon.
const PIN={'Camp spot':'camp','Fishing spot':'fish','Hunting spot':'hunt','Stand or blind':'stand','Trail cam':'cam','Boat launch':'boat','Hiking':'hike','ATV':'atv','Truck or parking':'truck','Hazard':'hazard','General':'pin'};
const OLDPIN={Camp:'Camp spot',Stand:'Stand or blind',Truck:'Truck or parking',Other:'General',Jobsite:'General'};   // names used before December 2026
const TRIPIC={Hunting:'hunt',Fishing:'fish','Ice fishing':'fish',Hiking:'hike',ATV:'atv',Snowmobiling:'atv',Boating:'boat','Backcountry canoe trip':'boat',Scouting:'cam'};
const iconOf=r=>r.kind==='pin'?PIN[r.data.type]||PIN[OLDPIN[r.data.type]]||'pin':r.kind==='trip'?TRIPIC[r.data.type]||'camp':r.kind==='fish'?'fish':r.kind==='hunt'?'hunt':'pin';
const seeTxt=d=>Array.isArray(d.see)?d.see.length?'Shared with '+d.see.map(nameOf).join(', '):'Only you can see this':'';
const waitTxt=r=>r.pending?`<i>${r.err?'Only on this device. It couldn\'t be sent: '+esc(r.err):'Waiting for signal. Only on this device so far.'}</i><br>`:'';
const isCam=r=>r.kind==='pin'&&r.data.type==='Trail cam';
const pinBody=r=>{const d=r.data,el=document.createElement('div');el.innerHTML=`<b>${esc(r.title)}</b><br>${esc(d.type||d.result||'')}${d.bestwind?', best in a '+esc(d.bestwind)+' wind':''}${d.date||d.start?' '+day(d.date||d.start):''}${d.notes?'<br>'+esc(d.notes):''}${seeTxt(d)?`<br><i>${esc(seeTxt(d))}</i>`:''}${pics(d.photos)}<br>${isCam(r)?'<div class="camph"></div>':''}${waitTxt(r)}${Number.isFinite(d.acc)?`<small>GPS was within about ${d.acc} m here</small><br>`:''}${dir(d)} <button data-e>${r.kind==='trip'?'Open trip':'Edit'}</button>`;el.rec=r;
  el.querySelector('[data-e]').onclick=()=>r.kind==='trip'?openTrip(r.id):edit(r.kind,r);return el};
const tag=(k,t,ph,w)=>`<div class="mk lb t-${k}${w?' wait':''}"><span class="mi">${ic(k)}</span><span class="nm">${esc(t)}</span>${ph?`<img data-ph="${esc(ph)}" alt="">`:''}</div>`;
// Zoomed out a pin is just its icon; closer in it gets its name, and closer still its first photo under the name.
// Pins that would overlap on screen join into one bubble with a count. Zooming in splits them up again.
let pinRecs=[],grouped='';
// The pin filter on the map (kept on this device): which kinds, and how recent. Hazards always show.
const PGRP={hunt:['hunt','stand','cam'],fish:['fish','boat'],camp:['camp','hike','atv','truck','pin']};
const pinf=()=>store.get('pinf',{t:'all',d:'all'});
const pinOk=r=>{const f=pinf(),k=iconOf(r);if(k==='hazard')return true;if(f.t!=='all'&&!(PGRP[f.t]||[]).includes(k)&&!(f.t==='hunt'&&r.kind==='hunt')&&!(f.t==='fish'&&r.kind==='fish'))return false;
  return f.d==='all'||(r.data.date||r.updated_at||'').slice(0,10)>=today(-+f.d)};
function renderPins(){if(!map)return;const mc=mapCrew(),solo=mc===db.solo;pinRecs=db.records.filter(r=>(r.kind==='hunt'?(solo?r.created_by===me:r.crew_id===mc&&r.data.crewmap!==false):r.crew_id===mc)&&Number.isFinite(r.data.lat)&&Number.isFinite(r.data.lng)&&pinOk(r));grouped=null;drawPins();renderShapes();$('pinFilter')?.classList.toggle('on',JSON.stringify(pinf())!=='{"t":"all","d":"all"}')}
// One pin on several maps: each map gets its own copy, all sharing data.link (the first one's id).
// Saving any of your copies brings your other copies up to date. Copies others made are theirs to change.
const linkOf=r=>r.data.link||r.id,linked=r=>{if(!r)return[];const k=linkOf(r);return db.records.filter(x=>x.id!==r.id&&(x.data.link===k||x.id===k))};
function mapsField(at,r){const l=linked(r),ms=[...(at===db.solo?[]:[[db.solo||'mine','My map','only you']]),...db.crews.filter(c=>c.id!==at).map(c=>[c.id,c.name,''])];
  if(!ms.length)return'';
  return`<fieldset class="see"><legend>Also put it on</legend>${ms.map(([id,n,w])=>{const x=l.find(y=>y.crew_id===id)||(r?.also||[]).some(c=>c===id||c==='mine'&&id===db.solo)&&r,theirs=x&&x.created_by!==me;
    return`<label class="remember"><input type="checkbox" name="also" value="${esc(id)}"${x?' checked':''}${theirs?' disabled':''}>${esc(n)}${theirs||w?` <small class="fine">${theirs?'already there':w}</small>`:''}</label>`}).join('')}
    <p class="fine" style="margin:4px 0 0">Changes you make later show on every map you put it on.</p></fieldset>`}
async function copyPhoto(p,c){const[[,u]=[]]=await api.sign([p]);if(!u)throw new Error('no photo');const b=await(await fetch(u)).blob(),n=c+'/'+uuid()+'.jpg';await api.upload(n,b);return n}
const alsoOf=f=>[...f.querySelectorAll('[name=also]')].filter(b=>!b.disabled).map(b=>({c:b.value,on:b.checked}));
const linkCopies=(f,id)=>copyTo(alsoOf(f),id);
async function copyTo(maps,id){if(!maps.length)return;
  const self=await api.one(id);if(!self)return;const k=linkOf(self),l=linked(self),{photos,see,link,...base}=self.data;let lost=0;
  for(let{c,on}of maps){if(c==='mine'&&(db.solo||on))c=db.solo||await api.myMap();const have=l.find(x=>x.crew_id===c&&x.created_by===me);
    if(on){
      if(have){await api.edit(have.id,{title:self.title,data:{...have.data,...base,link:k}});continue}
      // Kept to yourself here, kept to yourself there. From your own map, the whole crew sees it.
      const s2=self.crew_id!==db.solo&&Array.isArray(see)?[]:undefined,ph=[];
      for(const p of photos||[])try{ph.push(await copyPhoto(p,c))}catch{lost++}
      await api.add({id:uuid(),crew_id:c,kind:'pin',title:self.title,data:{...base,link:k,...(s2?{see:s2}:{}),...(ph.length?{photos:ph}:{})}})}
    else if(have){if(isCam(have)&&(await api.camList([have.id],1)).length){toast(`Kept on ${db.crews.find(x=>x.id===c)?.name||'My map'}, because camera photos were added there. Delete that pin itself to remove them.`);continue}
      await api.del(have.id);if(have.data.photos?.length)api.unphoto(have.data.photos).catch(()=>{})}}
  if(lost)toast("Saved. Some photos didn't copy to the other maps, add them there if you want them.")}
// The button on the map that says which map you're looking at, and switches.
function mapChip(){const b=$('mapPick');if(b)b.innerHTML=`<span>${esc(onMine&&db.solo?'My map':(db.crews.find(c=>c.id===crew)?.name||'Crew')+' map')}</span>${onMine&&db.solo?'<small>only you</small>':''}`}
function mapDlg(){const ms=[...db.crews.map(c=>[c.id,c.name,'Only this crew sees the pins on it.']),['mine','My map','Only you see the pins on it.']],cur=onMine&&db.solo?'mine':crew;
  open(`<div class="pad"><h1>Which map</h1>${ms.map(([id,n,t])=>`<button type="button" class="mapopt" data-m="${esc(id)}" aria-pressed="${id===cur}"><b>${esc(n)}</b><small>${t}</small></button>`).join('')}
    <p class="fine" style="margin:0">To put a pin on more than one map, tick the others when you add it.</p><button type="button" data-x>Close</button></div>`);
  $('dlg').querySelector('.pad').addEventListener('click',async e=>{const b=e.target.closest('[data-m]');if(!b)return;const v=b.dataset.m;
    if(v==='mine'){if(!db.solo){b.disabled=true;try{await api.myMap();await load()}catch(x){b.disabled=false;return toast(x.message)}}onMine=!!db.solo}
    else{onMine=false;if(v!==crew){crew=v;store.set('crew',crew)}}
    store.set('mymap',onMine);close();drawn='';render(true)})}
$('mapPick').onclick=mapDlg;
function filterDlg(){const f=pinf(),seg=(k,o)=>`<div class="seg" role="group">${o.map(([a,b])=>`<button type="button" data-pf="${k}" data-v="${a}" aria-pressed="${f[k]===a}">${b}</button>`).join('')}</div>`;
  open(`<div class="pad"><h1>Show on the map</h1>${seg('t',[['all','Everything'],['hunt','Hunting'],['fish','Fishing'],['camp','Camp and travel']])}<b>From</b>${seg('d',[['all','Any time'],['30','Last 30 days'],['7','Last week']])}<p class="fine" style="margin:0">Hazards always show.</p><button class="go" data-x>Done</button></div>`);
  $('dlg').querySelector('.pad').addEventListener('click',e=>{const b=e.target.closest('[data-pf]');if(!b)return;const n={...pinf(),[b.dataset.pf]:b.dataset.v};store.set('pinf',n);b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));drawn='';renderPins()})}
function drawPins(){
  const z=map.getZoom(),mode=z<14?0:z<16?1:2,gs=[];
  for(const r of pinRecs){const p=map.project([r.data.lat,r.data.lng],z),ph=mode===2&&r.data.photos?.length;
    // The box each one takes on screen: an icon is centred on its spot; a name runs right of the icon, a photo hangs under it.
    const b=mode?{x:p.x-19,y:p.y-19,w:Math.min(r.title.length,30)*7.5+56,h:ph?112:38}:{x:p.x-19,y:p.y-19,w:38,h:38};
    const g=gs.find(g=>g.b.some(o=>o.x<b.x+b.w&&b.x<o.x+o.w&&o.y<b.y+b.h&&b.y<o.y+o.h));if(g){g.rs.push(r);g.b.push(b)}else gs.push({b:[b],rs:[r]})}
  const sig=mode+'|'+gs.map(g=>g.rs.map(r=>r.id).join()).join(';');if(sig===grouped)return;grouped=sig;   // same groups: leave the map alone, so an open pin stays open
  pinLayer.clearLayers();
  for(const g of gs){
    if(g.rs.length===1){const r=g.rs[0],d=pinBody(r),k=iconOf(r);
      const html=mode?tag(k,r.title,mode===2&&r.data.photos?.[0],r.pending):`<div class="mk ic t-${k}${r.pending?' wait':''}">${ic(k)}</div>`;
      L.marker([r.data.lat,r.data.lng],{title:r.title,icon:L.divIcon({className:'',iconSize:[0,0],html})}).bindPopup(d,{...(isCam(r)&&{minWidth:240}),autoPanPaddingTopLeft:[10,120],autoPanPaddingBottomRight:mobile?[64,10]:[10,10]}).on('popupopen',e=>{fillPics(d);fillCam(d,e.popup)}).addTo(pinLayer);continue}
    const b=L.latLngBounds(g.rs.map(r=>[r.data.lat,r.data.lng])),n=g.rs.length;
    const m=L.marker(b.getCenter(),{title:n+' pins',zIndexOffset:1000,icon:L.divIcon({className:'',iconSize:[0,0],html:`<div class="mk cl">${n}</div>`})}).addTo(pinLayer);
    // Tap a bubble to zoom in on its pins. If they still sit on top of each other all the way in, list them instead.
    m.on('click',()=>{if(map.getBoundsZoom(b,false,L.point(100,100))>z)return map.fitBounds(b,{padding:[50,50]});
      const d=document.createElement('div');d.className='plist';for(const r of g.rs)d.append(pinBody(r));m.bindPopup(d,{maxHeight:320}).openPopup();fillPics(d);for(const x of d.children)fillCam(x)})}
  fillPics($('map'))}
/* ---- trail cameras: photos from the card or the camera's app, added in batches to the camera's pin. Each keeps when it was taken and the weather then.
   They live in their own table (cam_photos), since a camera takes hundreds and an entry holds only a little. ---- */
const small=p=>p.replace(/\.jpg$/,'_s.jpg'),camPins=r=>[r,...linked(r)].filter(x=>!x.pending).map(x=>x.id);
async function camFiles(pin){const out=[];for(let i=0;;i+=1000){const l=await api.camList([pin],1000,i,'path');for(const x of l)out.push(x.path,small(x.path));if(l.length<1000)return out}}
const camDay=t=>new Date(t).toLocaleDateString('en-CA',{weekday:'long',month:'long',day:'numeric',...(new Date(t).getFullYear()!==new Date().getFullYear()&&{year:'numeric'})}),camTime=t=>new Date(t).toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'});
const camWhen=t=>t?new Date(t).toLocaleDateString('en-CA',{month:'short',day:'numeric',...(new Date(t).getFullYear()!==new Date().getFullYear()&&{year:'numeric'})})+', '+camTime(t):'No date';
const deg=n=>String(n).replace('-','\u2212')+'\u00a0°C';
const camWx=w=>w?[deg(w.temp),(SKY[w.code]||'').toLowerCase(),w.windkm<2?'calm':`wind from the ${w.wind} at ${w.windkm}\u00a0km/h`,`pressure ${w.pres}\u00a0hPa and ${w.trend}`].filter(Boolean).join(', '):'';
// In the pin's popup: the newest three, and the way in to the rest.
async function fillCam(el,popup){const b=el.querySelector('.camph'),r=el.rec;if(!b)return;
  if(r.pending){b.innerHTML='<p class="camn">Camera photos can be added once this pin has been sent.</p>';return}
  const draw=(h,n)=>{b.innerHTML=h+`<div class="row">${n?'<button type="button" data-all>All photos</button>':''}<button type="button" data-add>Add photos</button></div>`;
    b.querySelector('[data-add]').onclick=()=>camPick(r);const a=b.querySelector('[data-all]');if(a)a.onclick=()=>camOpen(r);b.querySelectorAll('[data-n]').forEach(x=>x.onclick=()=>camOpen(r,+x.dataset.n));fillPics(b);popup?.update()};
  if(!b.innerHTML)draw('<p class="camn">Loading photos…</p>',0);
  try{const l=await api.camList(camPins(r),3);
    draw(l.length?`<div class="cam3">${l.map((x,n)=>`<button type="button" data-n="${n}" aria-label="Photo from ${esc(camWhen(x.taken_at))}"><img data-ph="${esc(small(x.path))}" alt=""></button>`).join('')}</div><p class="camn">Newest: ${esc(camWhen(l[0].taken_at))}${l[0].wx?', '+deg(l[0].wx.temp):''}</p>`:'<p class="camn">No camera photos yet.</p>',l.length)}
  catch(e){draw(`<p class="camn">${esc(e instanceof Offline?'Camera photos need signal.':e.message)}</p>`,0)}}
// Every photo from one camera, newest first, by day. Tap one to see it large.
let camUi=null;
async function camOpen(r,at){const u=camUi={r,list:[],end:false,at:null};map.closePopup();
  open(`<div class="pad cam"><div data-grid><div class="top"><h1>${esc(r.title)}</h1><button type="button" data-add>Add photos</button></div><div data-list><p class="fine">Loading photos…</p></div><div class="row"><button type="button" data-more hidden>Show older</button><button type="button" data-x>Close</button></div></div><div data-one hidden></div></div>`);
  const d=$('dlg').querySelector('.cam');d.querySelector('[data-add]').onclick=()=>camPick(r);d.querySelector('[data-more]').onclick=()=>camMore(u);
  d.querySelector('[data-list]').onclick=e=>{const b=e.target.closest('[data-n]');if(b)camShow(u,+b.dataset.n)};
  let x0=null;const one=d.querySelector('[data-one]');one.addEventListener('touchstart',e=>x0=e.touches.length===1&&e.target.closest('.camimg')?[e.touches[0].clientX,e.touches[0].clientY]:null,{passive:true});
  one.addEventListener('touchend',e=>{if(!x0)return;const t=e.changedTouches[0],dx=t.clientX-x0[0];if(Math.abs(dx)>50&&Math.abs(dx)>2*Math.abs(t.clientY-x0[1]))camStep(u,dx<0?1:-1);x0=null});
  await camMore(u);if(at!=null&&u.list[at])camShow(u,at)}
const camBox=(u,s)=>camUi===u?$('dlg').querySelector('.cam '+s):null;
async function camMore(u){const m=camBox(u,'[data-more]');if(!m||u.busy)return;u.busy=true;m.disabled=true;
  try{const l=await api.camList(camPins(u.r),60,u.list.length);u.list.push(...l.filter(x=>!u.list.some(y=>y.id===x.id)));u.end=l.length<60;camGrid(u);camFillWx(u,l)}
  catch(e){const b=camBox(u,'[data-list]');if(b&&!u.list.length)b.innerHTML=`<p class="fine">${esc(e instanceof Offline?'Camera photos need signal.':e.message)}</p>`;else toast(e.message)}
  finally{u.busy=false;m.disabled=false}}
function camGrid(u){const b=camBox(u,'[data-list]');if(!b)return;let last;
  b.innerHTML=u.list.length?u.list.map((x,n)=>{const k=x.taken_at?camDay(x.taken_at):'No date',h=k===last?'':`${last===undefined?'':'</div>'}<h2>${esc(k)}</h2><div class="camg">`;last=k;
    return`${h}<button type="button" data-n="${n}" aria-label="Photo from ${esc(camWhen(x.taken_at))}"><img data-ph="${esc(small(x.path))}" alt="" loading="lazy"><span>${x.taken_at?esc(camTime(x.taken_at)):'Set date'}${x.wx?' · '+deg(x.wx.temp):''}</span></button>`}).join('')+'</div>'
    :'<p class="fine">No camera photos yet. Take the card out of the camera, or save the photos from its app, then tap Add photos.</p>';
  camBox(u,'[data-more]').hidden=u.end;fillPics(b)}
async function camStep(u,by){const n=u.at+by;if(u.at==null||n<0)return;if(n>=u.list.length&&!u.end)await camMore(u);if(u.list[n]&&u.at!=null)camShow(u,n)}
function camShow(u,n){const x=u.list[n],b=camBox(u,'[data-one]');if(!x||!b)return;u.at=n;const mineToo=x.created_by===me||db.crews.find(c=>c.id===x.crew_id)?.owner===me||x.crew_id===db.solo;
  camBox(u,'[data-grid]').hidden=true;b.hidden=false;
  b.innerHTML=`<div class="top"><h1>${x.taken_at?esc(camWhen(x.taken_at)):'No date'}</h1><button type="button" data-back>Back</button></div><div class="camimg"><img data-ph="${esc(x.path)}" alt="Camera photo, ${esc(camWhen(x.taken_at))}"></div>
    <p class="camwx">${x.wx?esc(camWx(x.wx)):x.taken_at?'No weather for this time yet.':'Set the date and time to get the weather. It\'s often printed on the picture.'}</p>${x.wx?'<p class="fine">Weather for this spot at that hour, from Open-Meteo. Not measured at the camera.</p>':''}
    <div class="row"><button type="button" data-prev${n?'':' disabled'}>Newer</button><button type="button" data-next${n<u.list.length-1||!u.end?'':' disabled'}>Older</button></div>
    ${mineToo?`<div class="row"><button type="button" data-date>${x.taken_at?'Change':'Set'} date</button><button type="button" class="bad" data-del>Delete</button></div><form class="camdt" hidden><label>Taken<input type="datetime-local" name="t" required value="${x.taken_at?localIn(x.taken_at):''}"></label><p class="err"></p><button class="go">Save date</button></form>`:''}`;
  fillPics(b);const q=s=>b.querySelector(s);
  q('[data-back]').onclick=()=>{u.at=null;b.hidden=true;camBox(u,'[data-grid]').hidden=false;camBox(u,`[data-n="${n}"]`)?.scrollIntoView({block:'center'})};
  q('[data-prev]').onclick=()=>camStep(u,-1);q('[data-next]').onclick=()=>camStep(u,1);
  if(!mineToo)return;const f=q('form');q('[data-date]').onclick=()=>{f.hidden=!f.hidden};
  f.onsubmit=e=>{e.preventDefault();busy(f,async()=>{const t=new Date(f.t.value);if(isNaN(t))throw new Error('Pick a date and time.');if(t>Date.now()+6e4)throw new Error('That time hasn\'t happened yet.');
    const s=camSpot(x,u.r),wx=(await weatherMany(s.lat,s.lng,[t]))(t);await api.camEdit(x.id,{taken_at:t.toISOString(),wx});x.taken_at=t.toISOString();x.wx=wx;
    u.list.sort((a,c)=>(c.taken_at||'').localeCompare(a.taken_at||''));camGrid(u);camShow(u,u.list.indexOf(x))})};
  q('[data-del]').onclick=async e=>{const k=e.target;if(!k.dataset.s){k.dataset.s=1;k.textContent='Delete for good?';return}k.disabled=true;
    try{await api.camDel(x.id);api.unphoto([x.path,small(x.path)]).catch(()=>{});u.list.splice(u.list.indexOf(x),1);camGrid(u);u.list.length?camShow(u,Math.min(n,u.list.length-1)):q('[data-back]').click()}catch(x2){toast(x2.message);k.disabled=false}}}
document.addEventListener('keydown',e=>{const u=camUi;if(!u||u.at==null||!camBox(u,'[data-one]')||e.target.matches?.('input'))return;if(e.key==='ArrowLeft')camStep(u,-1);else if(e.key==='ArrowRight')camStep(u,1)});
const localIn=t=>{const d=new Date(t);return`${ymd(d)}T${d.toTimeString().slice(0,5)}`},camSpot=(x,r)=>(db.records.find(y=>y.id===x.pin_id)||r).data;
// Photos saved while the weather couldn't be reached get it the next time they're looked at.
async function camFillWx(u,l){const n=l.filter(x=>x.taken_at&&!x.wx&&new Date(x.taken_at)<Date.now());if(!n.length)return;let got=0;
  for(const pin of new Set(n.map(x=>x.pin_id))){const xs=n.filter(x=>x.pin_id===pin),s=camSpot(xs[0],u.r),f=await weatherMany(s.lat,s.lng,xs.map(x=>new Date(x.taken_at)));
    for(const x of xs){const w=f(new Date(x.taken_at));if(w){x.wx=w;got++;if(x.created_by===me)api.camEdit(x.id,{wx:w}).catch(()=>{})}}}
  if(got&&camUi===u){camGrid(u);if(u.at!=null&&camBox(u,'form')?.hidden!==false)camShow(u,u.at)}}
// Add a batch: pick files, read when each was taken, check the clock, then upload.
function camPick(r){if(DEMO)return toast('Camera photos need the database connected. This is the demo.');const i=document.createElement('input');i.type='file';i.accept='image/*';i.multiple=true;i.hidden=true;
  document.querySelectorAll('.camfile').forEach(x=>x.remove());i.className='camfile';document.body.append(i);   // on the page, or iPhones can lose track of it
  i.onchange=()=>{const l=[...i.files];i.remove();if(l.length)camReview(r,l)};i.click()}
async function camReview(r,files){map?.closePopup();camUi=null;const job={};
  open('<div class="pad camup"><h1>Camera photos</h1><p class="fine" role="status">Reading the photos…</p><button type="button" data-x>Cancel</button></div>');
  const box=$('dlg').querySelector('.camup'),alive=()=>box.isConnected&&$('dlg').open,pics=files.filter(f=>f.type.startsWith('image/')||/\.jpe?g$/i.test(f.name)),other=files.length-pics.length;
  const have=new Set();try{for(let i=0;;i+=1000){const l=await api.camList([r.id],1000,i,'sig');for(const x of l)have.add(x.sig);if(l.length<1000)break}}catch(e){if(alive())close();return toast(e.message)}
  const items=[];let dup=0;
  for(const f of pics){const ex=await takenAt(f);if(!alive())return;const sig=(ex||f.name.slice(-60)+' '+f.lastModified)+'|'+f.size;if(have.has(sig)){dup++;continue}have.add(sig);
    const[y,m,d,h,mi,s]=ex?ex.split(/[: ]/).map(Number):[];items.push({f,sig,id:uuid(),t:ex?new Date(y,m-1,d,h,mi,s):null})}
  const dated=items.filter(x=>x.t).sort((a,b)=>a.t-b.t),bare=items.filter(x=>!x.t),n=items.length,pl=(k,w)=>k+' '+w+(k===1?'':'s');
  const skip=[dup?`${pl(dup,'photo')} already here, skipped.`:'',other?`${pl(other,'file')} skipped, since only photos can be added (no videos).`:''].filter(Boolean).join(' ');
  if(!n){box.innerHTML=`<h1>Nothing new to add</h1><p class="fine">${esc(skip)}</p><button type="button" class="go">OK</button>`;box.querySelector('button').onclick=close;return}
  open(`<form class="camup"><h1>Add ${pl(n,'photo')} to ${esc(r.title)}</h1>${skip?`<p class="fine">${esc(skip)}</p>`:''}
    ${dated.length?`<p class="camspan">${esc(camWhen(dated[0].t))}${dated.length>1?' to '+esc(camWhen(dated.at(-1).t)):''}</p><label>First photo was taken<input type="datetime-local" name="t" required value="${localIn(dated[0].t)}"></label><p class="fine">Wrong? The camera's clock was off. Set the right time and every photo moves by the same amount.</p>`:''}
    ${bare.length?`<p class="fine">${bare.length===n?'These photos have':pl(bare.length,'photo')+(bare.length===1?' has':' have')} no date inside. Photos saved from an app often lose it. You can set it on each photo later.</p><label class="remember"><input type="checkbox" name="fd">Use each file's own date instead. Right for photos straight off the card, wrong for downloads.</label>`:''}
    <p class="fine" data-st role="status"></p><progress max="${n}" value="0" hidden></progress><p class="err"></p><div class="row"><button type="button" data-x>Cancel</button><button class="go">Add ${pl(n,'photo')}</button></div></form>`,
  f=>busy(f,async()=>{const st=f.querySelector('[data-st]'),bar=f.querySelector('progress'),here=()=>f.isConnected&&$('dlg').open;
    f.querySelector('[data-x]').disabled=false;   // Cancel stops after the ones being sent
    if(!job.ready){const now=Date.now();if(dated.length){const v=f.t.value,by=v===localIn(dated[0].t)?0:new Date(v)-dated[0].t;if(+dated.at(-1).t+by>now+864e5)throw new Error('That would put some photos in the future. Check the date.');for(const x of dated)x.at=new Date(+x.t+by)}
      for(const x of bare)x.at=f.fd.checked?new Date(x.f.lastModified):null;
      st.textContent='Getting the weather…';const w=await weatherMany(r.data.lat,r.data.lng,items.filter(x=>x.at).map(x=>x.at));for(const x of items)x.wx=x.at?w(x.at):null;
      for(const e of f.querySelectorAll('input'))e.disabled=true;job.ready=true;keepOn=true;awakeCam()}
    const left=items.filter(x=>!x.done);let bad=null;bar.hidden=false;keepOn=true;awakeCam();
    const show=()=>{const k=items.filter(x=>x.done).length;bar.value=k;st.textContent=`Added ${k} of ${n}. Keep Tailgate open.`};show();
    const one=async()=>{for(let x;!bad&&here()&&(x=left.shift());)try{await camSend(r,x);x.done=true;show()}catch(e){if(e instanceof Offline||e.status){bad=e}else{x.done=x.bad=true;show()}}};
    try{await Promise.all([one(),one(),one()])}finally{keepOn=false;camLock?.release?.().catch(()=>{});camLock=null}
    if(!here()){const k=items.filter(x=>x.done&&!x.bad).length;if(k)toast(`Stopped. ${pl(k,'photo')} added.`);return}
    if(bad){f.querySelector('.go').textContent='Keep going';throw new Error(bad instanceof Offline?'Lost the connection. What was added is saved. Tap Keep going when you have signal.':bad.message)}
    const broken=items.filter(x=>x.bad).length;close();await camOpen(r);toast(`${pl(n-broken,'photo')} added.${broken?` ${broken} could not be read.`:''}${items.some(x=>x.at&&!x.wx&&!x.bad)?' The weather for some fills in later.':''}`)}))}
let keepOn=false,camLock=null;async function awakeCam(){try{if(keepOn&&!document.hidden)camLock=await navigator.wakeLock?.request('screen')}catch{}}
document.addEventListener('visibilitychange',awakeCam);
async function camSend(r,x){const p=`${r.crew_id}/cam/${me}/${x.id}.jpg`,[big,little]=await twoSizes(x.f);
  await api.upload(p,big).catch(sameAlready);await api.upload(small(p),little).catch(sameAlready);
  await api.camAdd({id:x.id,crew_id:r.crew_id,pin_id:r.id,path:p,sig:x.sig,taken_at:x.at?x.at.toISOString():null,wx:x.wx}).catch(sameAlready)}
/* ---- map layers from Ontario's open data (crown land, lake depths) and wind arrows from Open-Meteo ---- */
const DRAWN='Your drawings',CROWN='Crown land',DEPTH='Lake depths',WIND='Wind',BOAT='Boat launches',PARCEL='Property lines',LOTS='Township lots';
const LIOB='https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/';
// One layer of a government map service, drawn in our own colours, as map tiles. min: zoomed out past this it isn't drawn.
function lio(svc,id,sym,min,label,lab={}){const d=[{id,source:{type:'mapLayer',mapLayerId:id},drawingInfo:{renderer:{type:'simple',symbol:sym},showLabels:!!label,
    labelingInfo:label?[{labelExpression:label,labelPlacement:lab.at||'esriServerLinePlacementCenterAlong',symbol:{type:'esriTS',color:lab.color||[21,88,214,255],font:{size:11,family:'Arial',weight:'bold'},haloColor:[255,255,255,255],haloSize:2}}]:undefined}}];
  const base=LIOB+svc+'/MapServer/export?bboxSR=3857&imageSR=3857&format=png32&transparent=true&f=image&size=512,512&dpi=192&dynamicLayers='+encodeURIComponent(JSON.stringify(d));
  const T=L.TileLayer.extend({getTileUrl(c){const W=20037508.342789244,t=2*W/2**c.z,x0=-W+c.x*t,y1=W-c.y*t;return base+'&bbox='+[x0,y1-t,x0+t,y1].map(v=>v.toFixed(1)).join(',')}});
  return new T('',{minZoom:min,maxZoom:19,opacity:.95,attribution:'Contains information licensed under the Open Government Licence – Ontario'})}
// A slim arrow pointing the way the wind blows, a little longer when it's stronger, with the speed in km/h beside it.
const windMark=(deg,km)=>{const h=Math.round(14+Math.min(km,40)/40*10);return`<div class="wmk"><svg viewBox="0 0 12 24" width="12" height="${h}" style="transform:rotate(${deg}deg)" aria-hidden="true"><path d="M6 2v19M2.500 17 6 21.500 9.500 17"/></svg><b>${Math.round(km)}</b></div>`};
let windT,windAt='';const loadWindSoon=()=>{clearTimeout(windT);windT=setTimeout(loadWind,600)};
async function loadWind(){const b=map.getBounds(),key=b.toBBoxString()+map.getZoom();if(key===windAt)return;windAt=key;
  const la=[],lo=[],n=5,m=7;for(let i=0;i<m;i++)for(let j=0;j<n;j++){la.push((b.getSouth()+(i+.5)*(b.getNorth()-b.getSouth())/m).toFixed(3));lo.push((b.getWest()+(j+.5)*(b.getEast()-b.getWest())/n).toFixed(3))}
  try{const res=await fetch('https://api.open-meteo.com/v1/forecast?latitude='+la.join(',')+'&longitude='+lo.join(',')+'&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m');if(!res.ok)throw 0;
    const j=await res.json(),a=Array.isArray(j)?j:[j];if(windAt!==key||!map.hasLayer(windLayer))return;windLayer.clearLayers();
    a.forEach((x,k)=>{const c=x.current;if(!c)return;L.marker([+la[k],+lo[k]],{interactive:false,icon:L.divIcon({className:'',iconSize:[0,0],html:windMark(c.wind_direction_10m,c.wind_speed_10m)})}).addTo(windLayer)})}
  catch{windAt='';toast('Could not get the wind right now.')}}
/* ---- property lines: real parcel boundaries, from the regions that publish them as open data. Ontario's own province-wide
   parcel file is licensed and not public. Add a region to PARCELS when its licence allows this use. Everywhere else, the
   Township lots layer (above, from Ontario) shows the original lots and concessions, which are not ownership lines. ---- */
let parcelLayer,lotLayer,parcelR,parcelT,parcelNote=false,parcelBad=0;const parcelCells=new Set(),parcelIds=new Set();let parcels=[];
// Each place that publishes its parcels with terms that allow use in an app. box: S, W, N, E. z: how far in before they load (closer
// in cities, where there are thousands). n: the most its server sends at once. addr: the address, where the map has one.
// Left out: Caledon and Peterborough (their terms), Bruce County (terms we couldn't find), Oshawa and Sudbury (servers
// we couldn't reach), Windsor (its parcel layer is empty).
const AGO=(n,org,name,layer=0)=>`https://services${n}.arcgis.com/${org}/arcgis/rest/services/${name}/FeatureServer/${layer}`;
const ogl=(who,url)=>url?`Contains information licensed under the <a target="_blank" rel="noopener" href="${url}">Open Government Licence – ${who}</a>`:`Contains information licensed under the Open Government Licence – ${who}`;
const caps=t=>(t||'').trim().toLowerCase().replace(/(^|[\s-])[a-z]/g,c=>c.toUpperCase());
const PARCELS=[
  {id:'york',name:'York Region',box:[43.74,-79.79,44.37,-79.15],url:'https://ww8.yorkmaps.ca/arcgis/rest/services/OpenData/Planning/FeatureServer/0',fields:'LOCATION,MUNNAME',addr:p=>p.LOCATION?.trim()&&p.LOCATION.trim()+(p.MUNNAME?', '+p.MUNNAME:''),
    credit:"Contains public sector information made available under The Regional Municipality of York's Open Data Licence"},
  {id:'toronto',name:'Toronto',box:[43.57,-79.64,43.86,-79.11],z:16,url:AGO(3,'b9WvedVPoizGfvfD','COTGEO_MUN_PARCEL'),credit:ogl('Toronto','https://www.toronto.ca/city-government/data-research-maps/open-data/open-data-licence/')},
  {id:'mississauga',name:'Mississauga',box:[43.48,-79.82,43.74,-79.52],z:16,oid:'FID',url:AGO(6,'hM5ymMLbxIyWTjn2','Parcel'),
    credit:'Parcels: City of Mississauga, under its <a target="_blank" rel="noopener" href="https://mississauga.maps.arcgis.com/sharing/rest/content/items/961c790805c14d8da258ec91bf4117e3/data">Terms of Use</a>'},
  {id:'barrie',name:'Barrie',box:[44.29,-79.77,44.46,-79.58],z:16,n:1000,url:'https://gispublic.barrie.ca/arcgis/rest/services/Open_Data/ParcelPublishing/MapServer/2',credit:ogl('Barrie','https://www.barrie.ca/Online%20Services/PublishingImages/OpenData_Images/COB_DataLicense.pdf')},
  {id:'guelph',name:'Guelph',box:[43.44,-80.36,43.62,-80.09],z:16,url:'https://gismaps.guelph.ca/hosting/rest/services/OpenData/OpenData1/FeatureServer/16',credit:ogl('City of Guelph','https://gismaps.guelph.ca/Images/OpenDataLicenceVersion2.pdf')},
  {id:'brantford',name:'Brantford',box:[43.09,-80.36,43.21,-80.18],z:16,url:'https://services.arcgis.com/aji2lCmjXt0KpGzI/arcgis/rest/services/OP_Property_Parcel2/FeatureServer/0',fields:'SITEADDRESSNUMBER,SITEADDRESSROAD',addr:p=>p.SITEADDRESSROAD&&[p.SITEADDRESSNUMBER,caps(p.SITEADDRESSROAD)].filter(Boolean).join(' ')+', Brantford',credit:ogl('Brantford','https://www.brantford.ca/your-government/open-data/open-data-licence/')},
  {id:'brant',name:'County of Brant',box:[42.98,-80.62,43.31,-79.98],url:AGO(1,'ZG34JIhRAfwP1ItJ','Brant_County_Parcels_view'),credit:'Parcels: County of Brant (CC0)'},
  {id:'oxford',name:'Oxford County',box:[42.82,-81.14,43.36,-80.43],url:'https://public.oxfordcounty.ca/gis/rest/services/OpenData/OXFORD_OpenData/MapServer/10',where:"PropertyClass<>'SUBSURFACE'",credit:ogl('County of Oxford','https://webresources.oxfordcounty.ca/documents/mapping/OpenGovernmentLicence-OxfordCounty.pdf')},
  {id:'norfolk',name:'Norfolk County',box:[42.53,-80.75,43.04,-80.04],oid:'FID',url:AGO(1,'mSGV2hCLXHNsfQqK','Parcels'),credit:"Contains public sector Information made available under Norfolk County's Open Data Licence"},
  {id:'stcath',name:'St. Catharines',box:[43.1,-79.33,43.25,-79.17],z:16,n:1000,url:AGO(6,'Yx1h0qHJ9wIpQWuU','Parcel_Fabric_Public'),fields:'PROPERTYNAME',addr:p=>p.PROPERTYNAME?.trim()&&p.PROPERTYNAME.trim()+', St. Catharines',credit:ogl('The Corporation of the City of St. Catharines')},
  {id:'niagara',name:'Niagara Falls',box:[42.95,-79.19,43.16,-79],z:16,url:AGO(9,'oMFQlUUrLd1Uh1bd','Niagara_Falls_Property_Parcels'),fields:'ADDRESS',addr:p=>p.ADDRESS?.trim()&&caps(p.ADDRESS)+', Niagara Falls',credit:ogl('Niagara Falls','https://niagaraopendata.ca/pages/open-government-license-2-0-niagara-falls')},
  {id:'london',name:'London',box:[42.82,-81.4,43.08,-81.1],z:16,n:1000,url:'/parcels/london',credit:'Parcels: <a target="_blank" rel="noopener" href="https://london.ca/government/council-civic-administration/open-data">City of London open data</a>'},
  {id:'cornwall',name:'Cornwall',box:[45,-74.86,45.1,-74.66],z:16,n:1000,oid:'ESRI_OID',url:AGO(2,'tPtW2sjE3XOR63A7','Properties_Parcels',25),credit:ogl('City of Cornwall','https://www.cornwall.ca/media/5i0aznnd/city-of-cornwall-open-government-licence.pdf')},
  {id:'pec',name:'Prince Edward County',box:[43.82,-77.63,44.2,-76.57],url:AGO(1,'4HnHVMMKSNypEIkS','Parcel',2),credit:ogl('the Corporation of the County of Prince Edward','https://open-data-pec.hub.arcgis.com/pages/open-data-licence')},
  {id:'tbay',name:'Thunder Bay',box:[48.28,-89.44,48.53,-89.11],z:16,url:AGO(5,'h9xShea49ZANgOtx','Property_Parcel_Feature_Layer'),credit:'Contains information licensed under the <a target="_blank" rel="noopener" href="https://www.thunderbay.ca/en/city-services/resources/City-of-Thunder-Bay-Open-Data-Licence.pdf">Open Data Licence – The Corporation of the City of Thunder Bay</a>'}];
const parcelBox=s=>L.latLngBounds([s.box[0],s.box[1]],[s.box[2],s.box[3]]);
// Credit only the places whose lines are on screen.
const credited=new Set();
function parcelCredits(on=true){const b=map.getBounds(),want=new Set(on&&map.getZoom()>=14?parcels.filter(o=>o.bb.intersects(b)).map(o=>o.src):[]);
  for(const s of PARCELS)if(want.has(s)!==credited.has(s)){if(want.has(s)){credited.add(s);map.attributionControl.addAttribution(s.credit)}else{credited.delete(s);map.attributionControl.removeAttribution(s.credit)}}}
function parcelsOn(on){if(on){parcelNote=false;loadParcels()}else parcelCredits(false)}
const loadParcelsSoon=()=>{clearTimeout(parcelT);parcelT=setTimeout(loadParcels,400)};
// Only from close in, a hundredth of a degree square at a time, each fetched once.
async function loadParcels(){if(tab!=='map'||!map.hasLayer(parcelLayer))return;
  const note=t=>{if(!parcelNote){parcelNote=true;toast(t)}},b=map.getBounds(),z=map.getZoom(),near=PARCELS.filter(p=>b.intersects(parcelBox(p)));
  const none="No free property lines found for this spot. For the old lot lines, turn on Township lots.";
  if(!near.length)return note(none);
  const srcs=near.filter(p=>z>=(p.z||15));if(!srcs.length)return note('Zoom in to see property lines.');
  // After a lot of moving around, start over with what's on screen, so a phone doesn't slow down.
  if(parcels.length>25000){parcels=[];parcelIds.clear();parcelCells.clear();parcelLayer.clearLayers()}
  const ok=await Promise.all(srcs.map(loadParcelsFrom));if(tab!=='map'||!map.hasLayer(parcelLayer))return;
  parcelCredits();
  if(ok.includes(false)){if(Date.now()-parcelBad>60000){parcelBad=Date.now();toast(navigator.onLine?"Some property lines didn't load. Move the map to try again.":"No signal, so property lines can't load.")}return}
  if(!parcels.some(o=>o.bb.intersects(map.getBounds())))note(near.length>srcs.length?'Zoom in to see property lines.':none)}
async function loadParcelsFrom(src){const b=map.getBounds(),B=src.box,s=.01,c=[];
  for(let y=Math.floor(Math.max(b.getSouth(),B[0])/s);y<=Math.floor(Math.min(b.getNorth(),B[2])/s);y++)for(let x=Math.floor(Math.max(b.getWest(),B[1])/s);x<=Math.floor(Math.min(b.getEast(),B[3])/s);x++)if(!parcelCells.has(src.id+y+','+x))c.push([y,x]);
  if(!c.length)return true;c.forEach(([y,x])=>parcelCells.add(src.id+y+','+x));
  const ys=c.map(k=>k[0]),xs=c.map(k=>k[1]),oid=src.oid||'OBJECTID',n=src.n||2000,box=[Math.min(...xs)*s,Math.min(...ys)*s,(Math.max(...xs)+1)*s,(Math.max(...ys)+1)*s].map(v=>v.toFixed(2)).join(',');
  try{for(let o=0;;){
      const r=await fetch(src.url+'/query?'+new URLSearchParams({where:src.where||'1=1',geometry:box,geometryType:'esriGeometryEnvelope',inSR:'4326',outSR:'4326',outFields:oid+(src.fields?','+src.fields:''),orderByFields:oid,geometryPrecision:'6',maxAllowableOffset:'0.000001',resultOffset:o,resultRecordCount:n,f:'geojson'}));
      if(!r.ok)throw 0;const j=await r.json();if(!j.features)throw 0;
      const fresh=j.features.filter(f=>{const k=src.id+f.properties[oid];return f.geometry?.coordinates?.length&&!parcelIds.has(k)&&parcelIds.add(k)});
      for(const f of fresh)parcels.push({src,p:f.properties,g:f.geometry,bb:L.geoJSON(f).getBounds()});
      parcelR??=L.canvas({padding:.3,pane:'parcels'});
      // White under the colour, so the lines read on satellite as well as on the light maps.
      for(const[color,weight,opacity]of[['#fff',4,.75],['#c2188b',2,1]])L.geoJSON(fresh,{pane:'parcels',renderer:parcelR,interactive:false,style:{color,weight,opacity,fill:false}}).addTo(parcelLayer);
      o+=j.features.length;if(!j.features.length||!(j.exceededTransferLimit||j.properties?.exceededTransferLimit||j.features.length>=n))return true}}
  catch{c.forEach(([y,x])=>parcelCells.delete(src.id+y+','+x));return false}}
// The parcel under a tap; the smallest one, where they stack.
const polys=g=>g.type==='Polygon'?[g.coordinates]:g.coordinates,ringPts=r=>r.slice(0,-1).map(([x,y])=>[y,x]);
const parcelArea=g=>polys(g).reduce((t,p)=>t+p.reduce((a,r,i)=>a+(i?-1:1)*areaOf(ringPts(r)),0),0),parcelRound=g=>polys(g).reduce((t,p)=>t+pathLen(ringPts(p[0]),true),0);
function parcelTxt(ll){const x=parcels.filter(o=>o.bb.contains(ll)&&inGeo(ll.lng,ll.lat,o.g)).map(o=>({...o,a:parcelArea(o.g)})).sort((a,b)=>a.a-b.a)[0];
  return x?`<div><p><b>${esc(x.src.addr?.(x.p)||'Lot in '+x.src.name)}</b></p><p>${fmtArea(x.a)}, ${fmtLen(parcelRound(x.g))} around</p><p class="fine">From ${esc(x.src.name)}'s map. Not a survey, so don't use it to settle a boundary. A line on the map isn't permission to enter.</p></div>`:''}
function parcelAt(ll){const t=parcelTxt(ll);if(t)L.popup({maxWidth:230,autoPanPaddingTopLeft:[10,110],autoPanPaddingBottomRight:[66,10]}).setLatLng(ll).setContent(`<div class="shootpop">${t}</div>`).openOn(map)}
/* ---- boat launches: public launches from Ontario's Fishing Access Points (the whole province, loaded once) and
   OpenStreetMap slipways anywhere (loaded as you zoom in), as one layer. A launch in both shows once, with what each knows. ---- */
let boatLayer,boatR,boatOnt=null,boatOsmT,boatToast=0;const boatCells=new Set(),boatPts=[];
const BOAT_ON='https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open07/MapServer/15/query';
const BOAT_ATTR='Boat launches: Ontario Fishing Access Points (Open Government Licence – Ontario) and © OpenStreetMap contributors';
function boatsOn(on){if(on){map.attributionControl.addAttribution(BOAT_ATTR);savedBoats();boatOnt??=loadOntBoats();loadOsmBoatsSoon()}else map.attributionControl.removeAttribution(BOAT_ATTR)}
// The same launch from both sources: within about 150 m, or within about 1 km with the same lake in the name
// (Ontario's points can sit a few hundred metres off). OpenStreetMap's spot and name win, since they're usually on the ramp itself.
const boatKey=n=>(n||'').toLowerCase().replace(/\(.*?\)|#\d+|\b(public|boat|launch|ramp|access|point|site|landing)\b|[^a-z ]/g,' ').replace(/\s+/g,' ').trim();
function addBoat(p){const k=boatKey(p.name),same=x=>{const dy=Math.abs(x.lat-p.lat),dx=Math.abs(x.lng-p.lng)*.7;
    return dy<.0014&&dx<.0014||k&&x.key&&dy<.009&&dx<.009&&(x.key.startsWith(k)||k.startsWith(x.key))},o=boatPts.find(same);
  if(o){const osm=p.src[0]==='OpenStreetMap'&&!o.src.includes('OpenStreetMap');
    if(osm){o.lat=p.lat;o.lng=p.lng;o.m.setLatLng([p.lat,p.lng]);if(p.name)o.name=p.name,o.key=k}
    for(const f in p)if(o[f]==null||o[f]==='')o[f]=p[f];if(p.fee==='Permit needed')o.fee=p.fee;if(!o.src.includes(p.src[0]))o.src.push(p.src[0]);return}
  p.src=[...p.src];p.key=k;boatPts.push(p);boatR??=L.canvas({padding:.5});
  p.m=L.circleMarker([p.lat,p.lng],{renderer:boatR,radius:7,color:'#fff',weight:2,fillColor:'#0a7d8c',fillOpacity:1,bubblingMouseEvents:false})
    .on('click',()=>openBoat(p)).addTo(boatLayer)}
async function loadOntBoats(){const w=encodeURIComponent("FISHING_ACCESS_POINT_TYPE='Boat Launch' AND SITE_OWNERSHIP_TYPE<>'Private' AND VISIBILITY_IND='Yes'"),
    yn=(v,y,n)=>v==='Yes'?y:v==='No'?n:'';
  try{for(let o=0;;o+=2000){const r=await fetch(`${BOAT_ON}?where=${w}&outFields=SITE_NAME,SITE_OWNERSHIP_TYPE,USER_FEE_FLG,PARKING_PRESENCE_FLG,MATERIAL_TYPE,ACCESSIBILITY_FLG&outSR=4326&resultOffset=${o}&resultRecordCount=2000&orderByFields=OBJECTID&f=geojson`);
      if(!r.ok)throw 0;const j=await r.json();
      for(const f of j.features||[]){const[lng,lat]=f.geometry.coordinates,a=f.properties;
        addBoat({lat:+lat.toFixed(6),lng:+lng.toFixed(6),name:a.SITE_NAME&&!/^[A-Z]{1,3}-\d+$/.test(a.SITE_NAME)?a.SITE_NAME:'',own:a.SITE_OWNERSHIP_TYPE==='Unknown'?'':a.SITE_OWNERSHIP_TYPE,
          fee:yn(a.USER_FEE_FLG,'Fee to launch','No fee'),park:yn(a.PARKING_PRESENCE_FLG,'Parking','No parking'),surf:/Unknown|Other/.test(a.MATERIAL_TYPE||'Unknown')?'':a.MATERIAL_TYPE.toLowerCase(),
          acc:yn(a.ACCESSIBILITY_FLG,'Accessible',''),src:['Ontario']})}
      if(!(j.exceededTransferLimit||j.properties?.exceededTransferLimit))break}}
  catch{boatOnt=null;toast(navigator.onLine?"Ontario's boat launches didn't load. Check your signal, then turn the layer on again.":savedAreas().length?'No signal. Showing the boat launches in the areas you saved for offline.':'No signal, so boat launches can\'t load. Areas you save for offline keep theirs.')}}
// OpenStreetMap: only from close enough in (zoom 10), a quarter degree square at a time, each fetched once.
const loadOsmBoatsSoon=()=>{clearTimeout(boatOsmT);boatOsmT=setTimeout(loadOsmBoats,700)};
async function loadOsmBoats(){if(!map.hasLayer(boatLayer)||map.getZoom()<10)return;const b=map.getBounds(),s=.25,c=[];
  for(let y=Math.floor(b.getSouth()/s);y<=Math.floor(b.getNorth()/s);y++)for(let x=Math.floor(b.getWest()/s);x<=Math.floor(b.getEast()/s);x++)if(!boatCells.has(y+','+x))c.push([y,x]);
  if(!c.length)return;c.forEach(([y,x])=>boatCells.add(y+','+x));
  const S=Math.min(...c.map(k=>k[0]))*s,W=Math.min(...c.map(k=>k[1]))*s,N=(Math.max(...c.map(k=>k[0]))+1)*s,E=(Math.max(...c.map(k=>k[1]))+1)*s;
  try{await osmBoats(S,W,N,E)}
  catch{c.forEach(([y,x])=>boatCells.delete(y+','+x));if(navigator.onLine&&Date.now()-boatToast>60000){boatToast=Date.now();toast("Some boat launches didn't load. Move the map to try again.")}}}
async function osmBoats(S,W,N,E){const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:`[out:json][timeout:25];nwr["leisure"="slipway"](${S},${W},${N},${E});out center tags;`})});
  if(!r.ok)throw new Error('OpenStreetMap is busy.');
  for(const e of (await r.json()).elements||[]){const t=e.tags||{},lat=e.lat??e.center?.lat,lng=e.lon??e.center?.lon;
    if(lat==null||/^(private|no|customers|members|residents|delivery)$/.test(t.access||'')||t.boat==='no')continue;
    addBoat({lat:+lat.toFixed(6),lng:+lng.toFixed(6),name:t.name||'',own:t.operator||'',
      fee:t.access==='permit'?'Permit needed':t.fee==='yes'?'Fee to launch':t.fee==='no'?'No fee':'',park:'',surf:(t.surface||'').replace(/_/g,' '),acc:'',src:['OpenStreetMap']})}}
// Offline: the launches kept with each saved area (Save this area for offline, in Spots for today) go on the layer too, so they show with no signal.
let boatSaved=false;
async function savedBoats(){if(boatSaved||!('indexedDB'in window))return;boatSaved=true;
  for(const a of savedAreas()){const d=await kvGet(a.id).catch(()=>null);for(const p of d?.boats||[])addBoat({...p})}}
// Every launch in a box, both sources, ready to keep: Ontario's whole list is loaded once anyway; OpenStreetMap is asked for just this box.
async function boatsIn(box){await (boatOnt??=loadOntBoats());let osm=true;try{await osmBoats(...box)}catch{osm=false}
  const list=boatPts.filter(p=>inBox([p.lat,p.lng],box)).map(({m,key,...p})=>p);return{list,osm}}
// A satellite close-up of the launch, made from Esri's imagery tiles, centred on it. Close in (about 170 m across) where OpenStreetMap
// places the ramp; wider (about 680 m) for Ontario-only points, which can sit 100 m or more from the water. Where the close imagery isn't there yet
// (the far north), Esri's tile map says so, and it steps back a zoom.
const SAT='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/',BW=280,BH=160;
const boatZ=p=>p.src.includes('OpenStreetMap')?18:16;
function satTiles(lat,lng,z,W=BW,H=BH){const n=2**z,px=(lng+180)/360*n*256,py=(1-Math.log(Math.tan(lat*Math.PI/180)+1/Math.cos(lat*Math.PI/180))/Math.PI)/2*n*256,t=[];
  for(let x=Math.floor((px-W/2)/256);x<=Math.floor((px+W/2)/256);x++)for(let y=Math.floor((py-H/2)/256);y<=Math.floor((py+H/2)/256);y++)
    t.push({u:`${SAT}${z}/${y}/${x}`,l:Math.round(x*256-px+W/2),t:Math.round(y*256-py+H/2)});return t}
const satHas=(p,z)=>{const n=2**z,x=Math.floor((p.lng+180)/360*n),y=Math.floor((1-Math.log(Math.tan(p.lat*Math.PI/180)+1/Math.cos(p.lat*Math.PI/180))/Math.PI)/2*n);
  return SAT.replace('/tile/','/tilemap/')+`${z}/${y}/${x}/1/1`};
async function boatSat(el,p,w,h){for(let z=boatZ(p);z>=15;z--){const t=satTiles(p.lat,p.lng,z,w,h);
    try{const r=await fetch(satHas(p,z));if(!r.ok)throw 0;if(!(await r.json()).data?.[0])continue}catch{if(z>15)continue}
    el.innerHTML=t.map(x=>`<img src="${x.u}" alt="" onerror="this.closest('.bsat')?.remove()" style="left:${x.l}px;top:${x.t}px">`).join('')+`<i></i>${boatZ(p)<18?'<small class="ap">Approximate spot</small>':''}<small>© Esri, Maxar, Earthstar Geographics</small>`;
    el.setAttribute('aria-label','Satellite view of the launch');return}el.remove()}
// Every picture tile for a launch at the zooms it might use, to keep with an area saved for offline.
const boatSatUrls=p=>[18,17,16,15].filter(z=>z<=boatZ(p)&&z>=boatZ(p)-1).flatMap(z=>[satHas(p,z),...satTiles(p.lat,p.lng,z).map(x=>x.u)]);
function openBoat(p){const d=document.createElement('div'),own=p.own&&(/^(Provincial|Municipal|Federal)$/.test(p.own)?p.own+' launch':p.own);
  d.innerHTML=`<div class="bsat" role="img"></div><b>${esc(p.name||'Boat launch')}</b><br>${[own,p.fee,p.park,p.surf&&p.surf[0].toUpperCase()+p.surf.slice(1)+' ramp',p.acc].filter(Boolean).map(esc).join(', ')||'Public boat launch'}
    <br><small>From ${p.src.join(' and ')}. Check signs at the launch for fees and rules.</small><br>${dir(p)} <button>Pin this spot</button>`;
  d.querySelector('button').onclick=()=>{map.closePopup();edit('pin',null,{title:p.name||'Boat launch',type:'Boat launch',lat:p.lat,lng:p.lng})};
  // On a phone the popup fits between the left edge and the column of map buttons on the right.
  const nar=map.getSize().x<600,w=nar?Math.min(BW,map.getSize().x-136):BW,h=Math.round(w*BH/BW),el=d.querySelector('.bsat');el.style.width=w+'px';el.style.height=h+'px';boatSat(el,p,w,h);
  L.popup({minWidth:w,maxWidth:w,...(nar?{autoPanPaddingTopLeft:L.point(6,130),autoPanPaddingBottomRight:L.point(66,20)}:{autoPanPaddingTopLeft:L.point(110,150),autoPanPaddingBottomRight:L.point(70,20)})}).setLatLng([p.lat,p.lng]).setContent(d).openOn(map)}
/* ---- drawing on the map: lines (trails, boundaries) and areas (property, food plots), and measuring ---- */
const SHAPES={line:{'Trail':'#f2c200','Property line':'#ff6a13','Road or route':'#ffffff','Fence':'#c77d4a','Other line':'#e040fb'},
  area:{'Property':'#ff6a13','Food plot':'#7cb342','Bedding area':'#a1887f','Clear-cut':'#d4e157','Swamp or marsh':'#26a69a','No-go area':'#e53935','Other area':'#e040fb'}};
const shapeColor=d=>SHAPES[d.geo]?.[d.type]||'#e040fb';
const R0=6371008.8,rad=x=>x*Math.PI/180;
const dist=(a,b)=>{const x=Math.sin(rad(b[0]-a[0])/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(rad(b[1]-a[1])/2)**2;return 2*R0*Math.asin(Math.sqrt(x))};
const pathLen=(pts,closed)=>{let t=0;for(let i=1;i<pts.length;i++)t+=dist(pts[i-1],pts[i]);if(closed&&pts.length>2)t+=dist(pts[pts.length-1],pts[0]);return t};
const areaOf=pts=>{if(pts.length<3)return 0;let t=0;for(let i=0;i<pts.length;i++){const[a1,o1]=pts[i],[a2,o2]=pts[(i+1)%pts.length];t+=rad(o2-o1)*(2+Math.sin(rad(a1))+Math.sin(rad(a2)))}return Math.abs(t*R0*R0/2)};
const bearing=(a,b)=>{const y=Math.sin(rad(b[1]-a[1]))*Math.cos(rad(b[0])),x=Math.cos(rad(a[0]))*Math.sin(rad(b[0]))-Math.sin(rad(a[0]))*Math.cos(rad(b[0]))*Math.cos(rad(b[1]-a[1]));return(Math.atan2(y,x)*180/Math.PI+360)%360};
const fmtLen=m=>distU()==='metric'?(m<1000?Math.round(m)+' m':(m/1000).toFixed(m<1e4?2:1)+' km'):(m<402?Math.round(m*3.28084)+' ft':(m/1609.344).toFixed(m<16093?2:1)+' mi');
const fmtArea=m2=>distU()==='metric'?(m2/1e4<10?(m2/1e4).toFixed(2):(m2/1e4).toFixed(1))+' ha':(m2/4046.86<10?(m2/4046.86).toFixed(2):(m2/4046.86).toFixed(1))+' acres';
const shapeSize=d=>d.geo==='area'?fmtArea(areaOf(d.pts))+', '+fmtLen(pathLen(d.pts,true))+' around':fmtLen(pathLen(d.pts));
const isShape=r=>r.kind==='pin'&&(r.data.geo==='line'||r.data.geo==='area')&&Array.isArray(r.data.pts);
// Whoever drew or recorded it can delete it, and so can the crew's owner. The database enforces the same rule.
const canDel=r=>r.created_by===me||db.crews.find(c=>c.id===r.crew_id)?.owner===me;
const delAsk=r=>r.crew_id===db.solo||Array.isArray(r.data.see)&&!r.data.see.length?'Delete for good?':'Delete for everyone?';
function shapeBody(r){const d=r.data,el=document.createElement('div');el.innerHTML=`<b>${esc(r.title)}</b><br>${esc(d.type||'')}<br>${esc(shapeSize(d))}${d.notes?'<br>'+esc(d.notes):''}${seeTxt(d)?`<br><i>${esc(seeTxt(d))}</i>`:''}<br><span class="shb"><button>Edit</button><button>Send</button>${canDel(r)?'<button class="bad">Delete</button>':''}</span>`;
  const[be,bs,bx]=el.querySelectorAll('button');be.onclick=()=>{map.closePopup();editShape(r)};bs.onclick=()=>{map.closePopup();sendShape(r)};
  if(bx)bx.onclick=async()=>{if(!bx.dataset.s){bx.dataset.s=1;be.hidden=bs.hidden=true;bx.textContent=delAsk(r);return}
    bx.disabled=true;try{await delRec(r);map.closePopup();toast(`Deleted ${r.title}`);await load()}catch(e){toast(e.message);bx.disabled=false}};return el}
// Opens clear of the search box on top and the buttons down the right side, so Delete is never under them.
const SHPOP={autoPanPaddingTopLeft:[10,115],autoPanPaddingBottomRight:[70,10]};
function renderShapes(){if(!shapeLayer)return;shapeLayer.clearLayers();
  for(const r of db.records)if(r.crew_id===mapCrew()&&isShape(r)){const d=r.data,c=shapeColor(d),prop=d.type==='Property'||d.type==='Property line';
    const st={color:c,weight:prop?4:3,opacity:.95,dashArray:prop?'10 6':null,fillColor:c,fillOpacity:d.type==='Property'?.06:.22};
    const l=(d.geo==='area'?L.polygon(d.pts,st):L.polyline(d.pts,st)).bindPopup(()=>shapeBody(r),SHPOP).addTo(shapeLayer);
    // A line is too thin for a finger, so a wide see-through one over it takes the tap. It is off while drawing or placing a pin.
    if(d.geo==='line')L.polyline(d.pts,{weight:24,opacity:0}).bindPopup(()=>shapeBody(r),SHPOP).addTo(shapeLayer);
    l.bindTooltip(esc(r.title),{permanent:true,direction:'center',className:'shlab'+(d.geo==='line'?' shline':'')})}}
// Draw mode. dr: {mode:'line'|'area'|'measure', pts, layer}
let dr=null;
function startDraw(mode){if(!map)return;if(placed)placing(false);if(dr)endDraw();spotsClose?.();dr={mode,pts:[],layer:L.layerGroup().addTo(map)};map.doubleClickZoom.disable();map.getContainer().classList.add('drawing');
  $('maptools').hidden=$('mapPick').hidden=$('mapsearch').hidden=$('mapbtns').hidden=true;$('drawbar').hidden=false;map.closePopup();drawUi()}
function endDraw(){if(!dr)return;dr.layer.remove();dr=null;map.doubleClickZoom.enable();map.getContainer().classList.remove('drawing');$('drawbar').hidden=true;$('maptools').hidden=$('mapPick').hidden=$('mapsearch').hidden=$('mapbtns').hidden=false;renderPeople()}
function drawTap(ll){dr.pts.push([+ll.lat.toFixed(6),+ll.lng.toFixed(6)]);drawUi()}
function drawUi(){const{mode,pts}=dr,area=mode==='area';dr.layer.clearLayers();
  const c=mode==='measure'?'#ffffff':'#ff6a13';
  if(pts.length>1)(area&&pts.length>2?L.polygon(pts,{color:c,weight:3,fillOpacity:.2,interactive:false}):L.polyline(pts,{color:c,weight:3,dashArray:mode==='measure'?'6 6':null,interactive:false})).addTo(dr.layer);
  pts.forEach((q,i)=>L.circleMarker(q,{radius:i===pts.length-1?7:5,color:'#fff',weight:2,fillColor:c,fillOpacity:1,interactive:false}).addTo(dr.layer));
  let read;if(!pts.length)read=area?'Tap the map at each corner of the area.':mode==='line'?'Tap the map along the line.':'Tap two or more points to measure.';
  else if(mode==='measure'){const n=pts.length;read=n<2?'Tap the next point.':`<b>${fmtLen(pathLen(pts))}</b>${n>2?' in total':''}, last leg ${fmtLen(dist(pts[n-2],pts[n-1]))}, heading ${Math.round(bearing(pts[n-2],pts[n-1]))}° ${compassOf(bearing(pts[n-2],pts[n-1]))}`}
  else read=area?(pts.length<3?'Keep tapping corners: an area needs 3.':`<b>${fmtArea(areaOf(pts))}</b>, ${fmtLen(pathLen(pts,true))} around`):(pts.length<2?'Tap the next point.':`<b>${fmtLen(pathLen(pts))}</b> long`);
  const can=mode==='measure'?false:area?pts.length>2:pts.length>1;
  $('drawbar').innerHTML=`<div class="seg" role="group" aria-label="Draw">${[['area','area','Area'],['line','line','Line'],['measure','ruler','Measure']].map(([k,i,t])=>`<button data-dm="${k}" aria-pressed="${mode===k}">${ic(i)}${t}</button>`).join('')}</div>
    <p class="dread">${read}</p>${pts.length||mode==='measure'?'':`<div class="row more"><button data-dx="rec">${ic('rec')}Record a walk</button><button data-dx="gpx">${ic('file')}Open GPX file</button></div>`}<div class="row"><button data-dx="undo"${pts.length?'':' disabled'}>${ic('undo')}Undo</button><button data-dx="cancel">${mode==='measure'?'Close':'Cancel'}</button>${mode==='measure'?'':`<button class="go" data-dx="done"${can?'':' disabled'}>Save</button>`}</div>`}
const compassOf=d=>['N','NE','E','SE','S','SW','W','NW'][Math.round(d/45)%8];
$('drawbar').onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if(spotsUi){const D=b.dataset;if(D.spk)return D.spk===spotsUi.key?undefined:(spLeave(),spEnter(D.spk));if(D.spn)return spGo((spNow()?.sel||0)+ +D.spn);
    if(D.spx==='close')return spotsClose();if(D.spx==='find')return spotsFind();if(D.spx==='all')return spAll();if(D.spx==='save')return spotsSave();if(D.spx==='unsave')return spotsUnsave();return}
  if(b.dataset.rx&&rec)return recBtn(b.dataset.rx);if(!dr)return;
  if(b.dataset.dx==='rec')return startRec();if(b.dataset.dx==='gpx')return importGpx();
  if(b.dataset.dm){const keep=dr.pts;dr.mode=b.dataset.dm;dr.pts=keep;return drawUi()}
  const x=b.dataset.dx;if(x==='undo'){dr.pts.pop();drawUi()}else if(x==='cancel')endDraw();else if(x==='done'){const g={geo:dr.mode,pts:dr.pts};endDraw();editShape(null,g)}};
L&&L.DomEvent&&$('drawbar')&&L.DomEvent.disableClickPropagation($('drawbar'));
// The form for a drawing: name, kind, notes and who can see it. g: the new shape's geometry.
function editShape(r,g){const d=r?{...r.data}:{...g,type:g.type||Object.keys(SHAPES[g.geo])[0]},others=mates().filter(y=>y.user_id!==me),sm=Array.isArray(d.see)?d.see.length?'some':'me':'all';
  const can=!r||canDel(r);
  open(`<form><h1>${r?'Edit':'Save'} ${d.geo==='area'?'area':'line'}</h1><p class="fine" style="margin:0">${esc(shapeSize(d))}</p>
    <label>Name<input name="title" maxlength="80" required value="${esc(r?.title||g?.name||'')}" placeholder="${d.geo==='area'?'e.g. Back 40, Clover plot':'e.g. Ridge trail'}"></label>
    <label>Kind<select name="type">${Object.keys(SHAPES[d.geo]).map(t=>`<option${t===d.type?' selected':''}>${t}</option>`).join('')}</select></label>
    <label>Notes<textarea name="notes" rows="3" maxlength="4000">${esc(d.notes||'')}</textarea></label>
    <fieldset class="see"${(r?r.crew_id:mapCrew())===db.solo?' hidden':''}><legend>Who can see it</legend>${[['all','Everyone in the crew'],['me','Only me'],...(others.length?[['some','Pick people']]:[])].map(([a,b])=>`<label class="remember"><input type="radio" name="see_m" value="${a}"${a===sm?' checked':''}>${b}</label>`).join('')}
      <div class="pick"${sm==='some'?'':' hidden'}>${others.map(y=>`<label class="remember"><input type="checkbox" name="see_u" value="${esc(y.user_id)}"${d.see?.includes(y.user_id)?' checked':''}>${esc(y.name)}</label>`).join('')}</div></fieldset>
    ${mapsField(r?r.crew_id:mapCrew(),r)}<p class="err"></p><div class="row">${r&&can?'<button type="button" class="bad" id="shDel">Delete</button>':''}<button type="button" data-x>Cancel</button><button class="go">Save</button></div></form>`,
  f=>busy(f,async()=>{const t=f.title.value.trim();if(!t)throw new Error('Give it a name.');const m=f.querySelector('[name=see_m]:checked').value;
    const n={geo:d.geo,pts:fit(d.pts),type:f.type.value,notes:f.notes.value.trim(),see:m==='all'?undefined:m==='me'?[]:[...f.querySelectorAll('[name=see_u]:checked')].map(c=>c.value)};
    const showDrawn=()=>{if(!map.hasLayer(shapeLayer)){shapeLayer.addTo(map);store.set('ov',{...store.get('ov',{}),[DRAWN]:true})}};
    const q=await waiting(r);if(!r||q){showDrawn();return savePin({id:r?.id||uuid(),crew_id:r?r.crew_id:mapCrew(),title:t,data:{...q?.data,...n},also:alsoOf(f).filter(x=>x.on).map(x=>x.c)})}
    const cur=await api.one(r.id);if(!cur)throw new Error('Someone already deleted that.');await api.edit(r.id,{title:t,data:{...cur.data,...n}});await linkCopies(f,r.id);
    close();showDrawn();await load()}));
  const fm=$('dlg').querySelector('form');fm.addEventListener('change',()=>{fm.querySelector('.pick').hidden=fm.querySelector('[name=see_m]:checked')?.value!=='some'});
  const x=$('shDel');if(x)x.onclick=()=>{if(!x.dataset.s){x.dataset.s=1;x.textContent=delAsk(r);return}busy(x.form,async()=>{await delRec(r);close();await load()})}}
/* ---- trails: send a line or area as a GPX file with its coordinates, record a walk, and open a GPX file someone sent ---- */
const xmlEsc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const ll5=p=>p[0].toFixed(5)+', '+p[1].toFixed(5);
// GPX 1.1: one track (an area is closed back to its first corner), plus Start and End waypoints.
function toGpx(name,d){const pts=d.geo==='area'&&d.pts.length>2?[...d.pts,d.pts[0]]:d.pts,e=xmlEsc(name);
  return`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Tailgate" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${e}</name></metadata>\n`
    +`<wpt lat="${pts[0][0]}" lon="${pts[0][1]}"><name>${e}: start</name></wpt>\n<wpt lat="${pts.at(-1)[0]}" lon="${pts.at(-1)[1]}"><name>${e}: end</name></wpt>\n`
    +`<trk><name>${e}</name>${d.notes?`<desc>${xmlEsc(d.notes)}</desc>`:''}${d.type?`<type>${xmlEsc(d.type)}</type>`:''}<trkseg>\n${pts.map(p=>`<trkpt lat="${p[0]}" lon="${p[1]}"/>`).join('\n')}\n</trkseg></trk>\n</gpx>\n`}
// The plain-text summary: length, start and end, then every point with the distance and direction from the one before.
function trailText(name,d){const p=d.pts,area=d.geo==='area';
  return[`${name}${d.type?' ('+d.type+')':''}`,area?`Area: ${fmtArea(areaOf(p))}, ${fmtLen(pathLen(p,true))} around, ${p.length} corners`:`Length: ${fmtLen(pathLen(p))}, ${p.length} points`,
    `Start: ${ll5(p[0])}`,area?'':`End: ${ll5(p.at(-1))}`,d.notes?`Notes: ${d.notes}`:'','',area?'Corners (latitude, longitude):':'Points (latitude, longitude):',
    ...p.map((q,i)=>`${i+1}. ${ll5(q)}${i?`  (${fmtLen(dist(p[i-1],q))} ${compassOf(bearing(p[i-1],q))} of ${i})`:''}`),'',
    'The attached GPX file opens in onX, Gaia GPS, CalTopo, Google Earth and most GPS units, and shows the line on their maps.'].filter((x,i,a)=>x!==''||a[i-1]!=='').join('\n')}
const fileName=n=>(n.replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'trail')+'.gpx';
function sendShape(r){const d=r.data,txt=trailText(r.title,d),gpx=toGpx(r.title,d),fn=fileName(r.title);
  const file=['application/gpx+xml','application/octet-stream'].map(t=>new File([gpx],fn,{type:t})).find(f=>navigator.canShare?.({files:[f]}));
  open(`<form><h1>Send ${esc(r.title)}</h1><p class="fine" style="margin:0">A GPX file of the ${d.geo==='area'?'area':'line'} and the coordinates of every point. Anyone can open it on their own map, with or without Tailgate.</p>
    <pre class="coords">${esc(txt)}</pre><p class="err"></p>
    <div class="row">${file?'<button type="button" class="go" id="tShare">Share file and coordinates</button>':''}<button type="button" id="tCopy">Copy coordinates</button><button type="button" id="tDl">Download GPX</button></div><div class="row"><button type="button" data-x>Close</button></div></form>`,()=>{});
  const say=m=>{const e=$('dlg').querySelector('.err');e.textContent=m};
  if(file)$('tShare').onclick=async()=>{try{await navigator.share({files:[file],title:r.title,text:txt})}catch(x){if(x.name!=='AbortError')say('Sharing did not work here. Use Copy coordinates or Download GPX.')}};
  $('tCopy').onclick=async()=>{try{await navigator.clipboard.writeText(txt);toast('Coordinates copied')}catch{say('Could not copy. Select the text above and copy it.')}};
  $('tDl').onclick=()=>{const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([gpx],{type:'application/gpx+xml'})),download:fn});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}}
// Open a GPX file: each track or route becomes a line. One line opens the save form; more are saved straight away.
// An entry in the database holds about 490 points, and a long walk has more. Drop the points that change the line least
// (Douglas-Peucker), starting at half a metre and allowing more only until it fits.
function fit(pts,max=360){if(pts.length<=max)return pts;const kx=111320*Math.cos(rad(pts[0][0])),xy=pts.map(p=>[p[1]*kx,p[0]*111320]);let out=pts;
  for(let tol=.5;out.length>max;tol*=1.4){const on=new Set([0,pts.length-1]),st=[[0,pts.length-1]];
    while(st.length){const[a,b]=st.pop(),[x,y]=xy[a],dx=xy[b][0]-x,dy=xy[b][1]-y,L2=dx*dx+dy*dy;let far=0,at=-1;
      for(let i=a+1;i<b;i++){const px=xy[i][0]-x,py=xy[i][1]-y,t=L2?Math.max(0,Math.min(1,(px*dx+py*dy)/L2)):0,d=Math.hypot(px-t*dx,py-t*dy);if(d>far){far=d;at=i}}
      if(far>tol){on.add(at);st.push([a,at],[at,b])}}
    out=pts.filter((_,i)=>on.has(i))}
  return out}
function thin(pts,max=3000){if(pts.length<=max)return pts;const k=Math.ceil(pts.length/max);return pts.filter((_,i)=>i%k===0||i===pts.length-1)}
function readGpx(text,fname){const x=new DOMParser().parseFromString(text,'application/xml');if(x.querySelector('parsererror'))throw new Error('That file is not a GPX file.');
  const pt=n=>[+(+n.getAttribute('lat')).toFixed(6),+(+n.getAttribute('lon')).toFixed(6)],nm=el=>el.querySelector(':scope>name')?.textContent.trim();
  const out=[];for(const t of x.querySelectorAll('trk')){const pts=[...t.querySelectorAll('trkpt')].map(pt);if(pts.length>1)out.push({name:nm(t),pts})}
  for(const t of x.querySelectorAll('rte')){const pts=[...t.querySelectorAll('rtept')].map(pt);if(pts.length>1)out.push({name:nm(t),pts})}
  if(!out.length){const pts=[...x.querySelectorAll('wpt')].map(pt);if(pts.length>1)out.push({name:'',pts})}
  if(!out.length)throw new Error('No line found in that file.');
  const base=fname.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ');
  return out.map((o,i)=>({name:o.name||(out.length>1?base+' '+(i+1):base),pts:thin(o.pts.filter(p=>Number.isFinite(p[0])&&Number.isFinite(p[1])))}))}
function importGpx(){const f=Object.assign(document.createElement('input'),{type:'file'});
  f.onchange=async()=>{const file=f.files[0];if(!file)return;try{const ls=readGpx(await file.text(),file.name);endDraw();
      map.fitBounds(L.latLngBounds(ls.flatMap(l=>l.pts)),{padding:[40,40]});
      if(ls.length===1)return editShape(null,{geo:'line',pts:ls[0].pts,name:ls[0].name,type:'Trail'});
      for(const l of ls)await api.add({id:uuid(),crew_id:mapCrew(),kind:'pin',title:l.name.slice(0,80),data:{geo:'line',pts:fit(l.pts),type:'Trail',notes:'From '+file.name,see:mapCrew()===db.solo?undefined:[]}});
      if(!map.hasLayer(shapeLayer)){shapeLayer.addTo(map);store.set('ov',{...store.get('ov',{}),[DRAWN]:true})}await load();toast(`Added ${ls.length} lines from ${file.name}, only you can see them. Tap one to change that.`)}
    catch(x){toast(x.message||'Could not open that file.')}};f.click()}
// Record a walk. Points are kept on this device as you go, so a reload or a locked phone doesn't lose them.
let rec=null,recLock=null;const REC='rec';
async function keepAwake(){try{if(rec&&!rec.paused&&document.visibilityState==='visible')recLock=await navigator.wakeLock?.request('screen')}catch{}}
document.addEventListener('visibilitychange',()=>{if(rec)keepAwake()});
function startRec(resume){if(!map)return;endDraw();rec=resume||{pts:[],t0:Date.now(),paused:false};rec.layer=L.layerGroup().addTo(map);
  $('maptools').hidden=$('mapPick').hidden=$('mapsearch').hidden=$('mapbtns').hidden=true;$('drawbar').hidden=false;recWatch();keepAwake();recUi();if(rec.pts.length)map.setView(rec.pts.at(-1),Math.max(map.getZoom(),16))}
function recWatch(){if(rec.w!=null)navigator.geolocation.clearWatch(rec.w);rec.w=null;rec.msg='Finding you';if(rec.paused)return;
  rec.w=navigator.geolocation.watchPosition(p=>{const c=p.coords,q=[+c.latitude.toFixed(6),+c.longitude.toFixed(6)],last=rec.pts.at(-1);rec.acc=Math.round(c.accuracy);
      if(c.accuracy>35){rec.msg=`Weak GPS (within ${rec.acc} m), waiting for a better fix`;return recUi()}
      rec.msg='';if(!last||dist(last,q)>=Math.max(4,c.accuracy/3)){rec.pts.push(q);store.set(REC,{pts:rec.pts,t0:rec.t0,paused:false});if(!last)map.setView(q,Math.max(map.getZoom(),17))}recUi()},
    e=>{rec.msg=gpsErr(e);recUi()},{enableHighAccuracy:true,maximumAge:0,timeout:30000})}
function recStop(){if(!rec)return;if(rec.w!=null)navigator.geolocation.clearWatch(rec.w);recLock?.release?.().catch(()=>{});recLock=null;rec.layer.remove();rec=null;store.set(REC,null);
  $('drawbar').hidden=true;$('maptools').hidden=$('mapPick').hidden=$('mapsearch').hidden=$('mapbtns').hidden=false;renderPeople()}
function recUi(){if(!rec)return;const p=rec.pts;rec.layer.clearLayers();
  if(p.length>1)L.polyline(p,{color:'#ff6a13',weight:4,interactive:false}).addTo(rec.layer);if(p.length)L.circleMarker(p.at(-1),{radius:7,color:'#fff',weight:2,fillColor:'#ff6a13',fillOpacity:1,interactive:false}).addTo(rec.layer);
  const min=Math.round((Date.now()-rec.t0)/6e4);
  $('drawbar').innerHTML=`<p class="dread"><b>${rec.paused?'Paused':'Recording'}: ${fmtLen(pathLen(p))}</b>, ${p.length} points, ${min<60?min+' min':Math.floor(min/60)+' h '+min%60+' min'}<br>${esc(rec.paused?'Tap Resume to keep going.':rec.msg||'Keep this screen open while you walk. If the phone locks, recording stops until you come back.')}</p>
    ${rec.ask?`<p class="dread"><b>Delete this walk?</b><br>It can't be brought back.</p><div class="row"><button data-rx="keep">Keep it</button><button class="bad" data-rx="del">Delete walk</button></div>`
      :`<div class="row"><button data-rx="pause">${rec.paused?'Resume':'Pause'}</button><button class="bad" data-rx="cancel">Delete</button><button class="go" data-rx="done"${p.length>1?'':' disabled'}>Finish</button></div>`}`}
function recBtn(x){if(x==='pause'){rec.paused=!rec.paused;store.set(REC,{pts:rec.pts,t0:rec.t0,paused:rec.paused});recWatch();keepAwake();if(rec.paused){recLock?.release?.().catch(()=>{});recLock=null}recUi()}
  else if(x==='cancel'){if(rec.pts.length<2)return recStop();rec.ask=true;recUi()}   // kept on rec: the bar is redrawn at every GPS fix
  else if(x==='keep'){rec.ask=false;recUi()}else if(x==='del'){recStop();toast('Walk deleted')}
  else if(x==='done'){const g={geo:'line',pts:rec.pts,type:'Trail',name:'Walk '+new Date(rec.t0).toLocaleDateString('en-CA',{month:'short',day:'numeric'})};recStop();editShape(null,g)}}
/* ---- suggested spots on the map: where to sit or fish today, with the reasons ---- */
const lcName=n=>/^Canada/.test(n)?n:n.toLowerCase();
const SPOT_KEYS=['deer','moose','bear','turkey','grouse','ducks','geese','walleye','smallmouth','largemouth','pike','laketrout','muskie','perch'],COVER_KEYS=['turkey','grouse','geese'];
let spotsUi=null;
// Areas kept for offline use: the list in localStorage, the data (depths, land cover, land shape, wind forecast, boat launches) in IndexedDB.
const kv=(mode,fn)=>new Promise((ok,no)=>{const q=indexedDB.open('tailgate-spots',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onerror=()=>no(q.error);
  q.onsuccess=()=>{const t=q.result.transaction('kv',mode),r=fn(t.objectStore('kv'));t.oncomplete=()=>{ok(r?.result);q.result.close()};t.onerror=()=>no(t.error)}});
const kvGet=k=>kv('readonly',s=>s.get(k)),kvSet=(k,v)=>kv('readwrite',s=>s.put(v,k)),kvDel=k=>kv('readwrite',s=>s.delete(k));
const savedAreas=()=>store.get('spa',[]),inBox=(p,b)=>p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3];
// The saved area under the middle of the screen, or one within about 1 km of it.
const savedAt=(lat,lng)=>{const l=savedAreas(),pad=b=>[b[0]-.01,b[1]-.014,b[2]+.01,b[3]+.014];return l.find(a=>inBox([lat,lng],a.box))||l.find(a=>inBox([lat,lng],pad(a.box)))};
const sqBox=(c,half)=>{const h=half/111320,w=half/(111320*Math.cos(c[0]*Math.PI/180));return[c[0]-h,c[1]-w,c[0]+h,c[1]+w]};
const clip=(a,b)=>[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
// What was found, per species: {list, msg, note, sel (the spot being read), sq (the square searched), area, busy, err, left}.
// left: when you moved on to another species or closed the panel. Coming back within SPOT_KEEP puts it all back.
const SPOT_KEEP=30e3,spRes={},spNow=()=>spotsUi&&spRes[spotsUi.key];
function spotsOpen(){if(!map||spotsUi)return;endDraw();map.closePopup();const k=store.get('spk');spotsUi={key:'',layer:L.layerGroup().addTo(map),marks:[],area:null,auto:false};
  $('maptools').hidden=$('mapPick').hidden=$('mapsearch').hidden=$('mapbtns').hidden=true;$('drawbar').hidden=false;map.on('moveend',spMoved);map.on('movestart',spMoving);map.on('dragstart',spDragged);spEnter(SPOT_KEYS.includes(k)?k:gSpecies('hunt'))}
function spotsClose(){if(!spotsUi)return;spLeave();spotsUi.layer.remove();spotsUi=null;map.off('moveend',spMoved);map.off('movestart',spMoving);map.off('dragstart',spDragged);$('drawbar').hidden=true;$('maptools').hidden=$('mapPick').hidden=$('mapsearch').hidden=$('mapbtns').hidden=false;renderPeople()}
function spLeave(){const r=spNow();if(r)r.left=Date.now()}
function spEnter(key){const r=spRes[key];if(r&&!r.busy&&r.left&&Date.now()-r.left>SPOT_KEEP)delete spRes[key];else if(r)r.left=0;
  spotsUi.key=key;spDraw();const k=spNow();if(k?.list.length){spotsUi.area=k.area;if(!spInView(k.list[k.sel]))k.read?spGlide():spAll()}}
// The area searched is remembered until you move the map yourself, so each species looks at the same ground even after the map has glided to a spot.
function spMoved(){if(spotsUi)spotsUi.auto=false;spSaveRefresh()}
function spMoving(){if(spotsUi&&!spotsUi.auto)spotsUi.area=null}
function spDragged(){if(spotsUi)spotsUi.area=null}
// The part of the map not covered by the panel, in screen pixels.
function spClear(){const z=map.getSize(),top=60;return{w:z.x,top,bottom:Math.max(top+80,z.y-$('drawbar').offsetHeight-34)}}
function spInView(s){const p=map.latLngToContainerPoint([s.lat,s.lng]),c=spClear();return p.x>24&&p.x<c.w-24&&p.y>c.top-30&&p.y<c.bottom}
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
// Slide the map, at the same zoom, until the spot being read sits in the middle of the clear part.
function spGlide(){const r=spNow(),s=r?.list[r.sel];if(!s)return;if(map._animatingZoom)return map.once('zoomend',()=>setTimeout(spGlide));
  const p=map.latLngToContainerPoint([s.lat,s.lng]),c=spClear();spotsUi.auto=true;map.panBy([p.x-c.w/2,p.y-(c.top+c.bottom)/2],{animate:!calm(),duration:.4,easeLinearity:.3})}
function spAll(){const r=spNow();if(!r?.list.length)return;const c=spClear();spotsUi.auto=true;
  map.fitBounds(L.latLngBounds(r.list.map(s=>[s.lat,s.lng])),{paddingTopLeft:[40,c.top],paddingBottomRight:[40,map.getSize().y-c.bottom],maxZoom:15,animate:!calm()})}
// Read spot i: from its number on the map, the arrows, or swiping the cards (swiped: the cards are already there).
function spGo(i,swiped){const r=spNow();if(!r?.list[i])return;r.sel=i;r.read=true;spMark();
  if(!swiped){const el=$('drawbar').querySelector('.spcards'),k=el?.children[i];if(k)el.scrollTo({left:k.offsetLeft-el.offsetLeft,behavior:calm()?'auto':'smooth'})}
  spGlide()}
function spMark(){const r=spNow(),n=$('drawbar').querySelector('.spnav');if(!r)return;
  spotsUi.marks.forEach((m,i)=>{m.getElement()?.querySelector('.spmark').classList.toggle('on',i===r.sel);m.setZIndexOffset(i===r.sel?4000:3000)});
  if(n){n.querySelector('b').textContent=`Spot ${r.sel+1} of ${r.list.length}`;n.querySelector('[data-spn="-1"]').disabled=!r.sel;n.querySelector('[data-spn="1"]').disabled=r.sel===r.list.length-1}}
function spDraw(){const u=spotsUi,r=spNow();u.layer.clearLayers();u.marks=[];
  if(r?.sq&&!r.busy)L.rectangle([[r.sq[0],r.sq[1]],[r.sq[2],r.sq[3]]],{color:'#fff',weight:1,dashArray:'4 6',fill:false,interactive:false}).addTo(u.layer);
  u.marks=(r?.list||[]).map((s,i)=>L.marker([s.lat,s.lng],{icon:L.divIcon({className:'',iconSize:[0,0],html:`<span class="spmark">${i+1}</span>`}),title:s.title,zIndexOffset:3000}).on('click',()=>spGo(i)).addTo(u.layer));
  spotsBar()}
// The offline line under the message: save the area in the middle of the screen, or update or remove it.
function spSaveLine(){const u=spotsUi;if(u.saving)return`<p class="spsave">${esc(u.saving)}</p>`;const c=map.getCenter(),a=savedAt(c.lat,c.lng);
  return`<p class="spsave">${a?`Saved for offline ${esc(day(ymd(new Date(a.t))))}. <button type="button" class="linkb" data-spx="save">Update</button> <button type="button" class="linkb" data-spx="unsave">Remove</button>`:`<button type="button" class="linkb" data-spx="save">Save this area for offline</button>`}</p>`}
function spSaveRefresh(){const el=spotsUi&&$('drawbar').querySelector('.spsave');if(el)el.outerHTML=spSaveLine()}
function spotsBar(){const u=spotsUi;if(!u)return;const S=SPECIES[u.key],r=spNow()||{list:[]},n=r.list.length,was=$('drawbar').querySelector('.gchips')?.scrollLeft;
  $('drawbar').innerHTML=`<div class="gchips" role="group" aria-label="Species">${SPOT_KEYS.map(k=>`<button type="button" data-spk="${k}" aria-pressed="${k===u.key}">${esc(SPECIES[k].n)}</button>`).join('')}</div>
    ${n?`<div class="spnav"><button type="button" data-spn="-1" aria-label="Previous spot">‹</button><span role="status"><b></b><small>${esc(r.note)}</small></span><button type="button" data-spn="1" aria-label="Next spot">›</button></div>
    <div class="spcards">${r.list.map((s,i)=>`<article><h3><b>${i+1}</b>${esc(s.title)}<small>${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}</small></h3><ul class="spwhy">${s.why.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></article>`).join('')}</div>`
    :`<p class="dread" role="status">${r.busy?`Looking for ${esc(lcName(S.n))} spots…`:r.msg?esc(r.msg):`Finds spots for ${esc(lcName(S.n))} in the area on screen, using today's wind${S.kind==='fish'||u.key==='ducks'?' and the lake depth map':COVER_KEYS.includes(u.key)?`, Ontario's map of woods, water and wetlands${u.key==='turkey'?', the shape of the land':''} and what you've drawn`:', the shape of the land and what you\'ve drawn'}.`}</p>`}
    ${spSaveLine()}
    <div class="row sprow"><button type="button" data-spx="close">Close</button>${n>1?'<button type="button" data-spx="all">Show all</button>':''}<button type="button" class="go" data-spx="find"${r.busy?' disabled':''}>${n?'Look again':r.err?'Try again':'Find spots here'}</button></div>`;
  const g=$('drawbar').querySelector('.gchips'),on=g.querySelector('[aria-pressed=true]');
  if(was==null)g.scrollLeft=on.offsetLeft-10;else{g.scrollLeft=was;if(on.offsetLeft<was||on.offsetLeft+on.offsetWidth>was+g.clientWidth)g.scrollTo({left:on.offsetLeft-10,behavior:calm()?'auto':'smooth'})}
  const el=$('drawbar').querySelector('.spcards');if(!el)return;spMark();
  el.scrollLeft=el.children[r.sel].offsetLeft-el.offsetLeft;let t;
  // When a swipe settles, the map follows to the card in front.
  el.addEventListener('scroll',()=>{clearTimeout(t);t=setTimeout(()=>{if(!el.isConnected||spNow()!==r)return;
    const k=[...el.children],x=el.scrollLeft+el.offsetLeft,end=el.scrollLeft>=el.scrollWidth-el.clientWidth-2,i=end?k.length-1:k.reduce((a,c,j)=>Math.abs(c.offsetLeft-x)<Math.abs(k[a].offsetLeft-x)?j:a,0);
    if(i!==r.sel)spGo(i,true)},110)},{passive:true})}
const centroid=p=>[p.reduce((a,x)=>a+x[0],0)/p.length,p.reduce((a,x)=>a+x[1],0)/p.length];
// Map pieces around a spot, z10 to z16, about 4 km across (1.5 km at the closest zoom). Kept by public/sw.js.
function tilesAround(lat,lng){const urls=[];
  for(let z=10;z<=16;z++){const km=z<16?4:1.5,n=2**z,x0=(lng+180)/360*n,y0=(1-Math.log(Math.tan(lat*Math.PI/180)+1/Math.cos(lat*Math.PI/180))/Math.PI)/2*n,dx=km/(40075*Math.cos(lat*Math.PI/180)/n),dy=dx;
    for(let x=Math.floor(x0-dx);x<=Math.floor(x0+dx);x++)for(let y=Math.floor(y0-dy);y<=Math.floor(y0+dy);y++)urls.push(tileUrl(z,x,y))}return urls}
async function cacheTiles(urls,prog){const c=await caches.open('tailgate-tiles');let done=0,bad=0;
  for(let i=0;i<urls.length;i+=6)await Promise.all(urls.slice(i,i+6).map(async u=>{try{if(!await c.match(u)){const res=await fetch(u,{mode:'cors'}).catch(()=>fetch(u,{mode:'no-cors'}));await c.put(u,res)}done++}catch{bad++}prog?.(Math.round((done+bad)/urls.length*100))}));
  return{done,bad,all:urls.length}}
// Save about 6 km around the middle of the screen: lake depths, land cover, land shape, boat launches, the two-week wind forecast and the map.
async function spotsSave(){const u=spotsUi;if(u.saving)return;if(!('indexedDB'in window))return toast('This browser can\'t keep spots offline.');
  const c=map.getCenter(),ctr=[c.lat,c.lng],box=sqBox(ctr,3000),step=t=>{u.saving=t;spSaveRefresh()};
  try{step('Saving the lake depth map…');const lines=await depthLines(...box);
    step('Saving the map of woods and water…');const cover=await landCover(box);
    step('Saving the shape of the land…');const g=await elevGrid(ctr,4200,23,()=>step('Saving the shape of the land: the free service needs a minute between big lookups…'));
    step('Saving boat launches…');const bt=await boatsIn(box);
    const w=await weather(c.lat,c.lng).catch(()=>null),id='a'+Date.now();
    await kvSet(id,{lines,cover,grid:{n:g.n,pts:g.pts,el:g.el,step:g.step},days:(w?.days||[]).map(d=>({t:d.t,wind:d.wind,wdeg:d.wdeg,windkm:d.windkm})),boats:bt.list});
    let tl={bad:0};if('caches'in window){step('Saving the map… 0%');tl=await cacheTiles([...tilesAround(c.lat,c.lng),...bt.list.flatMap(boatSatUrls)],p=>step(`Saving the map… ${p}%`))}
    const old=savedAreas().filter(a=>inBox(ctr,a.box));for(const a of old)await kvDel(a.id).catch(()=>{});
    const keep=savedAreas().filter(a=>!old.includes(a)),list=[...keep,{id,box,t:Date.now()}];
    while(list.length>10){const x=list.shift();await kvDel(x.id).catch(()=>{})}
    store.set('spa',list);u.saving='';spSaveRefresh();
    const nb=bt.list.length;
    toast(`Saved for offline: about 6 km around here, with lake depths, woods and water, land shape, ${nb?nb+(nb===1?' boat launch':' boat launches'):'boat launches (none here)'} and the wind forecast to ${day(w?.days?.at(-1)?.t||ymd(new Date()))}.${tl.bad?' Some map pieces didn\'t save; try again with better signal.':''}${bt.osm?'':' OpenStreetMap\'s launches didn\'t save, only Ontario\'s; tap Update with better signal.'}`)}
  catch(x){u.saving='';spSaveRefresh();toast((x.message||'Could not save right now')+' Nothing was saved.')}}
async function spotsUnsave(){const c=map.getCenter(),a=savedAt(c.lat,c.lng);if(!a)return;await kvDel(a.id).catch(()=>{});store.set('spa',savedAreas().filter(x=>x.id!==a.id));spSaveRefresh();toast('Removed the saved area. The map pieces stay until the trip maps are cleared.')}
async function spotsFind(){const u=spotsUi,key=u.key,S=SPECIES[key];
  if(!u.area&&map.getZoom()<11){spRes[key]={list:[],msg:'Zoom in closer first: to an area a few kilometres across.'};return spDraw()}
  if(!u.area){const c=map.getCenter(),b=map.getBounds(),cl=(v,a,m)=>Math.max(a-m,Math.min(a+m,v));
    u.area={ctr:[c.lat,c.lng],view:[cl(b.getSouth(),c.lat,.03),cl(b.getWest(),c.lng,.045),cl(b.getNorth(),c.lat,.03),cl(b.getEast(),c.lng,.045)]}}
  const{ctr,view}=u.area,saveArea=savedAt(...ctr),r=spRes[key]={list:[],msg:'',note:'',sel:0,area:u.area,busy:true};
  spDraw();store.set('spk',key);
  try{const wx=Promise.race([weather(...ctr).catch(()=>null),new Promise(ok=>setTimeout(ok,8000,null))]);   // a slow forecast never holds up the spots
    const saved=saveArea?await kvGet(saveArea.id).catch(()=>null):null,now=new Date(),month=now.getMonth()+1,ice=month<=3||month===12&&now.getDate()>15;
    const wind=async()=>{const w=await wx,d=!w&&saved?.days.find(x=>x.t===ymd(now)),x=w||d;if(x)r.note=`Wind from the ${x.wind} at ${x.windkm} km/h${w?'':' (forecast from when you saved)'}`;return x?.wdeg??null};
    const shapes=db.records.filter(r=>isShape(r)&&(r.crew_id===mapCrew()||r.crew_id===db.solo)).map(r=>({type:r.data.type,title:r.title,c:centroid(r.data.pts)}));
    const grid=async(side,n)=>saved?gridOf(saved.grid):elevGrid(ctr,side,n),sq=sqBox(ctr,1200);let list=[];
    if(S.kind==='fish'||key==='ducks'){const lines=saved?saved.lines.filter(l=>l.pts.some(p=>inBox(p,view))):await depthLines(...view);
      if(!lines.length)r.msg='No depth map for the water here. Ontario has mapped many lakes, but not this one. Try the guide hints instead.';
      else{list=pick(waterSpots(key,lines,targetDepth(key,month,ice),await wind()),6,200);if(!list.length)r.msg=`No water in view at the depth ${lcName(S.n)} like right now. Move the map to another part of the lake and look again.`}}
    else if(COVER_KEYS.includes(key)){const bx=key==='turkey'?sq:view,box=saved?clip(bx,saveArea.box):bx,cover=saved?saved.cover:await landCover(box),wf=await wind();
      if(key==='geese')list=pick(geeseSpots(box,cover,wf,shapes),6,400);
      else if(key==='grouse')list=pick(grouseSpots(box,cover,shapes),6,300);
      else{list=pick(turkeySpots(box,cover,landforms(await grid()).filter(f=>inBox(f.pt,sq)),shapes),6,300);r.sq=box}
      if(!list.length)r.msg=key==='geese'?'No open fields in view. Geese feed in fields near big water: move the map to farm country near a lake or river.':key==='grouse'?'No bush roads or forest edges in view, away from town. Move the map into the woods.':'No field edges near the woods in this square. Move the map and look again.'}
    else{const look=async(half,n)=>{const b=sqBox(ctr,half),g=await grid(half*2,n);r.sq=b;return pick(landSpots(key,landforms(g).filter(f=>inBox(f.pt,b)),await wind(),shapes),6,300)};
      list=await look(1200,14);if(!list.length)list=await look(2100,23).catch(()=>[]);   // gentle ground: look wider, about 4 km across
      if(!list.length)r.msg='The ground is too flat here: no clear ridges, saddles or benches within about 2 km. Move the map toward hillier ground and look again.'}
    r.list=list;if(saved)r.note+=(r.note?'. ':'')+'From your saved area'}
  catch(x){r.err=true;r.msg=!navigator.onLine&&!saveArea?'No signal here, and this area isn\'t saved for offline. Before you go, open Spots for today over the area and tap Save this area for offline.':x.message||'Could not look right now.'}
  r.busy=false;if(spNow()===r){spDraw();spAll()}else r.left=Date.now()}   // finished after you moved on: kept, without touching the map
function renderPeople(){
  // This device's own marker uses its latest position, which is newer than the one last sent to the crew.
  const l=shown().map(x=>x.user_id===me&&!otherMe(x)&&mine?{...x,lat:mine.lat,lng:mine.lng,acc:mine.acc,fix_at:new Date(mine.at).toISOString()}:x);let reading=false;userLayer?.eachLayer(x=>{if(x.isPopupOpen?.())reading=true});if(map&&!reading){userLayer.clearLayers();
    for(const x of l){const old=Date.now()-new Date(x.fix_at)>18e4,m=x.user_id===me;L.circle([x.lat,x.lng],{radius:Math.min(x.acc||0,2000),weight:1,color:m?'#1558d6':'#b83f00'}).addTo(userLayer);
      const nm=otherMe(x)?'You, other device':nameOf(x.user_id);
      L.marker([x.lat,x.lng],{zIndexOffset:2000,icon:mark((m?otherMe(x)?'me':'me self':'u')+(old?' old':''),nm+(old?' · '+ago(x.fix_at):''))}).bindPopup(`<b>${esc(nm)}</b><br>${ago(x.fix_at)}, within ${Math.round(x.acc||0)} m<br>${m?'':dir(x)}`).addTo(userLayer)}
    if(mine&&!(share&&l.some(x=>x.user_id===me)))L.marker([mine.lat,mine.lng],{zIndexOffset:2000,icon:mark('me self','You')}).addTo(userLayer)}
  const b=$('bar');b.hidden=!share;$('share').hidden=!!share;
  if(share)$('barText').textContent=`Sharing with ${db.crews.find(c=>c.id===share.crew)?.name||'crew'} until ${new Date(share.until).toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'})}${gpsMsg?': '+gpsMsg:''}`}
// The "i" on the map opens a small window with the safety note about positions. A tap anywhere else, or Esc, closes it.
const infoShow=on=>{$('infoPop').hidden=!on;$('infoBtn').setAttribute('aria-expanded',on)};
$('infoBtn').onclick=()=>infoShow($('infoPop').hidden);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#mapinfo'))infoShow(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')infoShow(false)});
// The map scale, top left of the map.
{const box=Object.assign(document.createElement('div'),{id:'maptl'}),sc=document.querySelector('#mapbox .leaflet-control-scale');if(sc)box.append(sc);$('mapbox').append(box)}
// Which way you face, shown on your own marker (north is up on the map). Computers have no compass, so theirs is just the dot.
let hdg=null,facing=false;
function onOri(e){let h=e.webkitCompassHeading;if(h==null&&e.absolute&&e.alpha!=null)h=360-e.alpha;if(h==null||isNaN(h)||e.webkitCompassAccuracy<0)return;
  h+=screen.orientation?.angle||0;hdg=hdg==null?h:hdg+((h-hdg)%360+540)%360-180;   // always the short way round, so the arrow never spins past north
  onOri.r||=requestAnimationFrame(()=>{onOri.r=0;if(!facing)return;const m=$('map');m.style.setProperty('--hdg',hdg.toFixed(1)+'deg');m.classList.add('hdg')})}
const ORI=['deviceorientationabsolute','deviceorientation'];
function faceOff(){facing=false;hdg=null;ORI.forEach(t=>removeEventListener(t,onOri));$('map').classList.remove('hdg')}
// iPhones ask before sharing the compass, and only right after a tap. Once allowed, opening the map is enough.
async function faceOn(asked){const D=window.DeviceOrientationEvent;if(facing||!D)return;
  if(D.requestPermission){if(!asked&&phone&&!store.get('face'))return;
    let a;try{a=await D.requestPermission()}catch{return}
    store.set('face',a==='granted');if(a!=='granted'){if(asked&&mobile)toast('Allow motion and orientation to see which way you face.');return}}
  if(facing||!onMap())return;facing=true;ORI.forEach(t=>addEventListener(t,onOri))}
// While the map is open your marker moves with you. It starts by itself where location is already allowed, otherwise after Find me.
let watchId=null,geoOk=false;
const onMap=()=>tab==='map'&&!document.hidden&&!!(DEMO||session);
function followMe(){
  if(!onMap()){if(watchId!=null)navigator.geolocation.clearWatch(watchId);watchId=null;if(facing)faceOff();return}
  faceOn();if(watchId!=null||!navigator.geolocation||!(mine||geoOk))return;
  watchId=navigator.geolocation.watchPosition(p=>{const c=p.coords,was=mine;mine={lat:c.latitude,lng:c.longitude,acc:c.accuracy,at:p.timestamp,got:Date.now()};
      if(!was||dist([was.lat,was.lng],[mine.lat,mine.lng])>=2)renderPeople()},
    e=>{if(e.code===1){geoOk=false;if(watchId!=null)navigator.geolocation.clearWatch(watchId);watchId=null}},{enableHighAccuracy:true,maximumAge:5000,timeout:30000})}
navigator.permissions?.query({name:'geolocation'}).then(p=>{const set=()=>{geoOk=p.state==='granted';followMe()};p.onchange=set;set()}).catch(()=>{});
document.addEventListener('visibilitychange',followMe);
$('locate').onclick=async()=>{const b=$('locate');if(b.classList.contains('busy'))return;b.classList.add('busy');b.setAttribute('aria-label','Finding you');faceOn(true);
  try{const p=await roughFix();map?.setView([p.lat,p.lng],15);renderPeople();followMe()}catch(e){toast(gpsErr(e))}b.classList.remove('busy');b.setAttribute('aria-label','Find me')};
// Add pin: the button stays lit and the next tap on the map drops the pin there. Dragging still moves the map (Leaflet sends no click after a drag).
let placed=null;
const placing=(on,ok,no)=>{if(on&&dr)endDraw();$('place').hidden=!on;$('maptools').hidden=on;placed=on?{ok,no}:null;
  const b=$('addPin');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?'Cancel adding a pin':'Add pin');b.title=b.getAttribute('aria-label');
  map?.getContainer().classList.toggle('placing',on)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&placed)$('placeNo').click()});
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
// Species suggestions under the box. Shows the whole list when the box is empty or already holds a species, so it can be changed.
function pickList(i,box,src){
  const show=()=>{const all=typeof src==='function'?src():src,q=i.value.trim().toLowerCase(),l=!q||all.some(x=>x.toLowerCase()===q)?all:all.filter(x=>x.toLowerCase().includes(q));
    box.innerHTML=l.map(x=>`<button type="button">${esc(x)}</button>`).join('');box.hidden=!l.length};
  i.onfocus=i.onclick=i.oninput=show;
  // The list stays open while you scroll or tap in it (on a phone, touching it takes focus off the box first) and closes when you go anywhere else.
  const out=e=>{if(e.target!==i&&!box.contains(e.target))box.hidden=true},f=i.closest('form')||document;f.addEventListener('pointerdown',out);f.addEventListener('focusin',out);
  box.onclick=e=>{const b=e.target.closest('button');if(b){i.value=b.textContent;box.hidden=true;i.blur();i.form?.dispatchEvent(new Event('input'))}}}
// Map search: go to the address and offer to pin it.
let hit;lookup($('mq'),$('mqs'),a=>{if(!map)return;hit?.remove();map.setView([a.lat,a.lng],16);
  const d=document.createElement('div');d.innerHTML=`<b>${esc(a.label)}</b><br>${dir(a)} <button>Pin this spot</button>`;
  d.querySelector('button').onclick=()=>{hit.remove();edit('pin',null,{title:a.label.split(',')[0],lat:a.lat,lng:a.lng})};
  hit=L.marker([a.lat,a.lng],{icon:mark('p',a.label.split(',')[0])}).bindPopup(d).addTo(map).openPopup()});
$('addPin').onclick=()=>!map?toast('The map has not loaded yet.'):placed?$('placeNo').click():placing(true,c=>edit('pin',null,c));
$('placeNo').onclick=()=>{const p=placed;placing(false);p?.no?.()};
$('share').onclick=askShare;$('stop').onclick=stopShare;

/* ---- lists and forms ---- */
const who=()=>[['','Anyone'],...mates().map(m=>[m.user_id,m.name])],link=(k,none)=>()=>[['',none],...recs(k).map(r=>[r.id,r.title])];
// Weight, length and map distances each have their own choice, so any mix works. Before they were split, one choice set all three.
const units=()=>store.get('units','imperial'),wtU=()=>store.get('wtu',units()),lenU=()=>store.get('lenu',units()),distU=()=>store.get('distu',units());
const hm=t=>t?new Date('2000-01-01T'+t).toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'}):'';
const nowHM=()=>new Date().toTimeString().slice(0,5);
const BOW=['Compound bow','Recurve or longbow','Crossbow'],DIRS=['','Calm','N','NE','E','SE','S','SW','W','NW'];
// Species that need a tag to hunt in Ontario (2: only in some WMUs). Antlered ones also get a points box when harvested.
const TAG={'white-tailed deer':1,moose:1,'black bear':1,elk:1,'wild turkey':1,wolf:2,coyote:2},ANTLER=['white-tailed deer','moose','elk'];
const sp=v=>(v.title||'').trim().toLowerCase();
// The days of a trip, for food: [date, "Day 1, Fri, May 17"].
const tripDays=id=>{const t=recs('trip').find(x=>x.id===id),o=[['','Any day']];if(!t?.data.start)return o;
  for(let x=t.data.start,i=1;x<=(t.data.end||t.data.start)&&i<=30;x=plus(x,1),i++)o.push([x,`Day ${i}, ${day(x)}`]);return o};
// Each field: [name, label, type, options]. The label may change with what's typed, and options.when hides a field until it applies.
const WXNOTE='With a date, time and spot on the map, the wind and temperature fill in from the weather there, with the air pressure and moon.',STANDISH=['Stand or blind','Hunting spot'];
const F={
  pin:{n:'pin',t:'Name',f:[['type','Type',Object.keys(PIN)],['bestwind','Best wind for this spot',DIRS,{when:v=>STANDISH.includes(v.type)}],['gps','Spot on the map'],['see','Who can see it','see'],['notes','Notes','area'],['photos','Photos','photo']]},
  hunt:{n:'game',t:'Species',pick:huntSpecies,f:[['date','Date and time','when'],['result','Result',['Seen','Harvested','Nothing seen']],
    ['method','Hunting with',['','Rifle','Shotgun','Muzzle-loader','Compound bow','Recurve or longbow','Crossbow','Other']],
    ['ammo',v=>BOW.includes(v.method)?'Arrow and broadhead':'Ammo','text',{ph:v=>BOW.includes(v.method)?'e.g. 400 spine, 100 gr broadhead':'e.g. .308 Win 150 gr'}],
    ['tag',v=>TAG[sp(v)]===2?'Tag number (needed in some WMUs)':'Tag number','text',{when:v=>TAG[sp(v)]}],
    ['count','How many','number'],['kg','Weight','wt',{when:v=>v.result==='Harvested'}],['points','Antler points','number',{when:v=>v.result==='Harvested'&&ANTLER.includes(sp(v))}],
    ['spot','Location','text',{ph:'e.g. North field stand'}],['gps','Spot on the map'],['crewmap','Show it on the crew map too','check',{note:'It always goes on My map, where only you see it. Your crew still sees the entry in the log.'}],['_wx',WXNOTE,'note'],['wind','Wind direction',DIRS],['windkm','Wind (km/h)','number'],['temp','Temperature (°C)','number'],['notes','Notes','area'],['photos','Photos','photo']]},
  fish:{n:'catch',t:'Species',pick:fishSpecies,f:[['date','Date and time','when'],['result','Result',['Kept','Released']],['len_cm','Length','len'],['kg','Weight','wt'],
    ['lure','Lure or bait'],['rod','Rod and reel','text',{ph:'e.g. 7 ft medium spinning, 2500 reel'}],['spot','Location','text',{ph:'e.g. East shore'}],['gps','Spot on the map'],['_wx',WXNOTE,'note'],
    ['temp','Air temperature (°C)','number'],['wind','Wind direction',DIRS],['windkm','Wind (km/h)','number'],
    ['_w','Water conditions','head'],['wtemp','Water temperature (°C)','number'],['clarity','Water clarity',['','Clear','Slightly stained','Stained','Muddy']],
    ['surface','Surface',['','Calm','Light chop','Choppy','Rough']],['level','Water level',['','Low','Normal','High']],['depth','Depth','text',{ph:'e.g. 18 ft'}],['notes','Notes','area'],['photos','Photos','photo']]},
  trip:{n:'trip',t:'Trip name',f:[['type','Type of trip',['',...TRIP_TYPES]],['start','From','date'],['end','To','date'],['place','Location','addr',{ph:'Address, town or place'}],['gps','Spot on the map'],['notes','Notes','area'],
    ['_e','Emergency info','head'],['hosp','Nearest hospital','text',{ph:'Name and address'}],['ems','Emergency numbers and contacts','area',{ph:'e.g. Conservation officer, camp owner, next of kin'}],['photos','Photos','photo']]},
  gear:{n:'packing item',t:'Item',f:[['trip','Trip',link('trip','No trip')],['cat','Group',['',...GEAR_GROUPS]],['qty','How many'],['who','Who is bringing it',who]]},
  food:{n:'food or drink',t:'Item',f:[['trip','Trip',link('trip','No trip')],['meal','Meal',['','Breakfast','Lunch','Dinner','Snacks','Drinks']],['day','Day',v=>tripDays(v.trip),{dyn:1}],['qty','How much'],['who','Who is bringing it',who]]},
  task:{n:'task',t:'Task',f:[['trip','Trip',link('trip','No trip')],['who','Assigned to',who],['due','Due','date'],['notes','Notes','area']]},
  event:{n:'reminder',t:'Reminder',f:[['date','Date','date'],['time','Time','time'],['trip','Trip',link('trip','No trip')],['see','Who sees it','see'],['notes','Notes','area']]}};
const close=()=>$('dlg').close();
// The map inside a form: tap to set the spot. Only one exists at a time, and it goes when the form does.
let fmap=null;
const dropFmap=()=>{fmap?.remove();fmap=null};
function formMap(el,spot,onSet){dropFmap();if(!L){el.innerHTML='<p class="fine">The map did not load.</p>';return null}
  const v=store.get('view')||{c:[45.2,-79.2],z:7};
  fmap=L.map(el,{attributionControl:false}).setView(spot?[spot.lat,spot.lng]:v.c,spot?Math.max(v.z,14):v.z);tiles().addTo(fmap);
  let m=null,ring=null;const put=s=>{m?.remove();ring?.remove();ring=s?.acc>3?L.circle([s.lat,s.lng],{radius:s.acc,color:'#1558d6',weight:2,fillOpacity:.12,interactive:false}).addTo(fmap):null;m=s&&L.marker([s.lat,s.lng],{icon:L.divIcon({className:'',iconSize:[0,0],html:`<div class="mk ic t-pin">${ic('pin')}</div>`})}).addTo(fmap)};
  put(spot);fmap.on('click',e=>{const s={lat:+e.latlng.lat.toFixed(6),lng:+e.latlng.lng.toFixed(6)};put(s);onSet(s)});
  setTimeout(()=>fmap?.invalidateSize(),80);
  return{set(s){put(s);if(s&&fmap)fmap.setView([s.lat,s.lng],Math.max(fmap.getZoom(),s.acc<=50?17:15))}}}
function open(html,submit){dropFmap();const d=$('dlg');d.innerHTML=html;const f=d.querySelector('form');if(f)f.onsubmit=e=>{e.preventDefault();submit(f)};d.querySelectorAll('[data-x]').forEach(b=>b.onclick=close);if(!d.open){d.showModal();hPush(true)}
  // Opening a form shouldn't pop up the keyboard: the browser puts the cursor in the first box, so hand focus to the form itself instead.
  const a=document.activeElement;if(a&&d.contains(a)&&a.matches('input:not([type=checkbox]):not([type=radio]),textarea')){d.tabIndex=-1;d.focus({preventScroll:true})}}
$('dlg').addEventListener('close',()=>{dropFmap();document.body.append($('toast'));if(!hQuiet&&history.state?.dlg){const v={...history.state,dead:1};hStack[hIdx]=v;history.replaceState(v,'')}});
function edit(kind,r,preset={}){
  const k=F[kind],d={...(r?r.data:['hunt','fish'].includes(kind)&&{date:today(),time:nowHM()}),...preset};let spot=Number.isFinite(d.lat)?{lat:d.lat,lng:d.lng,...(Number.isFinite(d.acc)&&{acc:d.acc})}:null,gpsRun=0,wxT=0,wxK='',wxGot=null;const wxAuto={};
  if(kind==='pin'&&OLDPIN[d.type])d.type=OLDPIN[d.type];
  const ph=d._ph||{keep:[...(d.photos||[])],add:[]};
  const fl=k.f.map(([key,lab,t,o])=>({key,lab,t:t||'text',o:o||{}})),u=units();
  const raw=f=>{const E=f.elements;return{title:E.title.value,method:E.method?.value,result:E.result?.value,trip:E.trip?.value,type:E.type?.value}};
  const labOf=(x,v)=>typeof x.lab==='function'?x.lab(v):x.lab,phOf=(x,v)=>typeof x.o.ph==='function'?x.o.ph(v):x.o.ph||'';
  const opts=(x,v)=>{const o=typeof x.t==='function'?x.t(v):x.t.map(y=>[y,y||'Not noted']),cur=d[x.key]??'';if(cur&&!o.some(y=>y[0]===cur))o.push([cur,'(no longer listed)']);return o};
  const optHtml=(o,cur)=>o.map(([a,b])=>`<option value="${esc(a)}"${a===cur?' selected':''}>${esc(b)}</option>`).join('');
  const v0={title:d.title??r?.title??'',method:d.method,result:d.result||(kind==='hunt'?'Seen':''),trip:d.trip,type:d.type||(kind==='pin'?Object.keys(PIN)[0]:'')};
  const field=x=>{const{key,t,o}=x,v=d[key]??'',lab=`<span class="lt">${esc(labOf(x,v0))}</span>`,hid=o.when&&!o.when(v0)?' hidden':'';
    if(key==='gps')return`<div id="gps" class="lab"><span class="lt">${esc(labOf(x,v0))}</span><div class="fmap"></div><p class="fine" id="gpsMsg"></p><div class="row"><button type="button" data-p="here">Where I am</button><button type="button" class="bad" data-p="off">Remove</button></div></div>`;
    if(t==='photo')return'<div id="ph"></div>';
    if(t==='head')return`<h2 class="fh">${esc(labOf(x,v0))}</h2>`;
    if(t==='note')return`<p class="fine" style="margin:0"${key==='_wx'?' id="wxMsg" role="status"':''}>${esc(labOf(x,v0))}</p>`;
    if(t==='when')return`<div class="lab" data-f="${key}">${lab}<div class="row"><input name="date" type="date" value="${esc(d.date||'')}"><input name="time" type="time" value="${esc(d.time||'')}"></div></div>`;
    if(t==='len'){const q=lenTo(d.len_cm,lenU());return`<div class="lab meas" data-f="${key}" data-u="${lenU()}">${lab}<div class="row"><input class="imp" name="len_ft" type="number" inputmode="decimal" min="0" step="1" placeholder="ft" value="${q.ft??''}"><input class="imp" name="len_in" type="number" inputmode="decimal" min="0" step="any" placeholder="in" value="${q.in??''}"><input class="met" name="len_m" type="number" inputmode="decimal" min="0" step="any" placeholder="m" value="${q.m??''}"><select name="len_u" data-unit="len">${optHtml([['imperial','ft and in'],['metric','m']],lenU())}</select></div>${d.length&&!d.len_cm?`<p class="fine">Noted before as ${esc(d.length)}</p>`:''}</div>`}
    if(t==='wt')return`<div class="lab meas" data-f="${key}"${hid}>${lab}<div class="row"><input name="kg_v" type="number" inputmode="decimal" min="0" step="any" value="${wtTo(d.kg,wtU())}"><select name="kg_u" data-unit="wt">${optHtml([['imperial','lb'],['metric','kg']],wtU())}</select></div>${d.weight&&!d.kg?`<p class="fine">Noted before as ${esc(d.weight)}</p>`:''}</div>`;
    if(t==='see'){if(at===db.solo)return'';const s=d.see,m=Array.isArray(s)?s.length?'some':'me':'all',others=mates().filter(y=>y.user_id!==me);
      return`<fieldset class="see" data-f="see"><legend>${esc(labOf(x,v0))}</legend>${[['all','Everyone in the crew'],['me','Only me'],...(others.length?[['some','Pick people']]:[])].map(([a,b])=>`<label class="remember"><input type="radio" name="see_m" value="${a}"${a===m?' checked':''}>${b}</label>`).join('')}
        <div class="pick"${m==='some'?'':' hidden'}>${others.map(y=>`<label class="remember"><input type="checkbox" name="see_u" value="${esc(y.user_id)}"${s?.includes(y.user_id)?' checked':''}>${esc(y.name)}</label>`).join('')}</div></fieldset>`}
    if(t==='check')return`<div class="lab" data-f="${key}"><label class="remember"><input type="checkbox" name="${key}"${(r?d[key]!==false:d[key]===true)?' checked':''}>${esc(labOf(x,v0))}</label>${o.note?`<p class="fine" style="margin:4px 0 0">${esc(o.note)}</p>`:''}</div>`;
    if(Array.isArray(t)||typeof t==='function')return`<label data-f="${key}"${hid}>${lab}<select name="${key}">${optHtml(opts(x,v0),v)}</select></label>`;
    if(t==='area')return`<label data-f="${key}">${lab}<textarea name="${key}" rows="3" maxlength="4000" placeholder="${esc(phOf(x,v0))}">${esc(v)}</textarea></label>`;
    if(t==='addr')return`<label data-f="${key}">${lab}<input name="${key}" maxlength="200" autocomplete="off" data-addr placeholder="${esc(phOf(x,v0))}" value="${esc(v)}"></label><div class="sug" hidden></div>`;
    return`<label data-f="${key}"${hid}>${lab}<input name="${key}" type="${t}"${t==='number'?' inputmode="decimal" step="any"':''} maxlength="200" placeholder="${esc(phOf(x,v0))}" value="${esc(v)}"></label>`};
  // What the form holds, as it will be saved. Hidden fields are cleared, so a tag number doesn't stay on a grouse.
  const vals=f=>{const n={},E=f.elements;
    for(const x of fl){const{key,t}=x,el=f.querySelector(`[data-f="${key}"]`),off=el?.hidden;
      if(key==='gps'||t==='photo'||t==='head'||t==='note')continue;
      if(t==='when'){n.date=E.date.value;n.time=E.time.value}
      else if(t==='len')n.len_cm=off?null:lenFrom(E.len_u.value,E.len_ft.value,E.len_in.value,E.len_m.value);
      else if(t==='wt')n.kg=off?null:wtFrom(E.kg_u.value,E.kg_v.value);
      else if(t==='check')n[key]=!!E.namedItem(key)?.checked;
      else if(t==='see'){const m=f.querySelector('[name=see_m]:checked')?.value||'all';n.see=m==='all'?undefined:m==='me'?[]:[...f.querySelectorAll('[name=see_u]:checked')].map(c=>c.value)}
      else n[key]=off?'':(E.namedItem(key)?.value??'').trim()}
    return n};
  const can=r&&(r.created_by===me||db.crews.find(c=>c.id===crew)?.owner===me),at=r?r.crew_id:kind==='pin'?mapCrew():crew;
  const prev=!r&&['hunt','fish'].includes(kind)&&!Object.keys(preset).length&&recs(kind).filter(x=>x.created_by===me).sort(byWhen)[0];
  open(`<form>${prev?`<div class="top"><h1>Add ${k.n}</h1><button type="button" id="again" title="Same species, spot and gear as last time">Same as last</button></div>`:`<h1>${r?'Edit':'Add'} ${k.n}</h1>`}<label>${k.t}<input name="title" maxlength="200" required value="${esc(v0.title)}"${k.pick?' autocomplete="off"':''}></label>${k.pick?'<div class="sug spk" id="spk" hidden></div>':''}${fl.map(field).join('')}${kind==='pin'?mapsField(at,r):''}<p class="err"></p><div class="row">${can?'<button type="button" class="bad" id="del">Delete</button>':''}<button type="button" data-x>Cancel</button><button class="go">Save</button></div></form>`,
  f=>busy(f,async()=>{const title=f.elements.title.value.trim();if(!title)throw new Error(k.t+' is blank.');
    const n=vals(f);
    if(kind==='trip'&&n.start&&n.end&&n.end<n.start)throw new Error('The trip ends before it starts.');
    if(kind==='pin'&&!spot)throw new Error('Tap the map to place the pin.');
    if(['hunt','fish'].includes(kind)&&n.date){const at2=new Date(n.date+'T'+(n.time||'12:00'));n.moon=moon(at2).name;
      if(spot&&wxGot&&wxK===[spot.lat,spot.lng,n.date,n.time].join()){n.pres=wxGot.pres;n.ptrend=wxGot.trend}
      if(spot&&!n.temp&&!n.wind&&!n.windkm)try{const w=await Promise.race([weatherAt(spot.lat,spot.lng,n.date,n.time),new Promise(ok=>setTimeout(()=>ok(null),5000))]);
        if(w){n.temp=String(w.temp);n.wind=w.wind;n.windkm=String(w.windkm);n.pres=w.pres;n.ptrend=w.trend}}catch{}}
    const pos=spot?{acc:undefined,...spot}:{lat:null,lng:null,acc:undefined},drop=(r?.data.photos||[]).filter(p=>!ph.keep.includes(p));
    if(kind==='pin'){const q=await waiting(r);if(!r||q){if(DEMO&&ph.add.length)await api.upload();
      const add=ph.add.map(a=>[`${at}/${uuid()}.jpg`,a.blob]),photos=[...ph.keep,...add.map(a=>a[0])];
      await savePin({id:r?.id||uuid(),crew_id:at,title,data:{...q?.data,...n,...pos,photos:photos.length?photos:undefined},also:alsoOf(f).filter(x=>x.on).map(x=>x.c)},add);
      for(const p of drop)kvDel('ph:'+p).catch(()=>{});return}}
    while(ph.add.length){const p=`${at}/${uuid()}.jpg`;await api.upload(p,ph.add[0].blob);ph.keep.push(p);ph.add.shift()}
    const pics=cur=>pe?{photos:[...new Set([...(cur?.photos||[]).filter(p=>!drop.includes(p)),...ph.keep])]}:{};
    const id=r?.id||uuid();
    if(r){const cur=await api.one(r.id);if(!cur)throw new Error('Someone already deleted that.');await api.edit(r.id,{title,data:{...cur.data,...n,...pos,...pics(cur.data)}})}
    else await api.add({id,crew_id:at,kind,title,data:{...n,...(spot||{}),...pics()}});
    if(kind==='hunt'&&spot&&n.crewmap===false&&!db.solo)await api.myMap().catch(()=>{});if(kind==='pin')await linkCopies(f,id);close();if(drop.length)api.unphoto(drop).catch(()=>{});await load();
    // A new trip like an earlier one (same name, or same type and place) starts with that trip's packing and food lists.
    if(kind==='trip'&&!r){const t=db.records.find(x=>x.id===id),p=t&&lastTime(t);
      if(p){const c=await copyLists(p,t).catch(()=>0);if(c){toast(`Brought over ${c} items from ${p.title}${p.data.start?' ('+p.data.start.slice(0,4)+')':''}.`);await load()}}
      openTrip(id)}}));
  // Fields that depend on others: the ammo label, the tag box, weight and points, the days of a trip, who can see a pin.
  const fm=$('dlg').querySelector('form'),refresh=e=>{const v=raw(fm);
    for(const x of fl){const el=fm.querySelector(`[data-f="${x.key}"]`);if(!el)continue;
      if(x.o.when)el.hidden=!x.o.when(v);const lt=el.querySelector('.lt');if(lt&&typeof x.lab==='function')lt.textContent=x.lab(v);
      const inp=el.querySelector('input:not([type=radio]):not([type=checkbox])');if(inp&&typeof x.o.ph==='function')inp.placeholder=x.o.ph(v);
      if(x.o.dyn&&e?.target?.name==='trip'){const s=el.querySelector('select'),c=s.value;s.innerHTML=optHtml(x.t(v),c)}}
    const pk=fm.querySelector('.see .pick');if(pk)pk.hidden=fm.querySelector('[name=see_m]:checked')?.value!=='some'};
  fm.addEventListener('input',refresh);fm.addEventListener('change',e=>{
    // Switching units converts what was typed.
    const un=e.target.dataset?.unit,E=fm.elements;
    if(un==='len'){const was=E.len_u.value==='metric'?'imperial':'metric',cm=lenFrom(was,E.len_ft.value,E.len_in.value,E.len_m.value),q=lenTo(cm,E.len_u.value);E.len_ft.value=q.ft??'';E.len_in.value=q.in??'';E.len_m.value=q.m??'';e.target.closest('.meas').dataset.u=E.len_u.value}
    if(un==='wt'){const was=E.kg_u.value==='metric'?'imperial':'metric';E.kg_v.value=wtTo(wtFrom(was,E.kg_v.value),E.kg_u.value)}
    refresh(e)});
  // Photos: tap a thumbnail to take it off; new ones upload when the form is saved.
  const pe=$('ph'),drawPh=()=>{pe.innerHTML=`<b>Photos</b><div class="pics">${ph.keep.map((p,n)=>`<button type="button" data-k="${n}" aria-label="Remove photo"><img data-ph="${esc(p)}" alt=""></button>`).join('')}${ph.add.map((a,n)=>`<button type="button" data-a="${n}" aria-label="Remove photo"><img src="${a.url}" alt=""></button>`).join('')}</div>${ph.keep.length+ph.add.length<6?`<label class="btn">${ph.keep.length+ph.add.length?'Add another photo':'Take or add a photo'}<input type="file" accept="image/*" multiple></label>`:''}`;fillPics(pe)};
  if(pe){drawPh();pe.onclick=e=>{const b=e.target.closest('[data-k],[data-a]');if(!b)return;b.dataset.k?ph.keep.splice(b.dataset.k,1):ph.add.splice(b.dataset.a,1);drawPh()};
    pe.onchange=async e=>{for(const f of[...e.target.files].slice(0,6-ph.keep.length-ph.add.length))try{const blob=await shrink(f);ph.add.push({blob,url:URL.createObjectURL(blob)})}catch(x){toast(x.message)}drawPh()}}
  // The spot on the crew map: tap the little map, or use where you stand.
  const g=$('gps'),msg=t=>{if(!g)return;$('gpsMsg').textContent=t||(spot?'Pinned. Tap the map to move it.':'Not on the map yet. Tap the map to set the spot.');g.querySelector('[data-p=off]').hidden=!spot;wxSoon()};
  // The weather at that spot and time fills the wind and temperature, unless you typed your own. It updates when the spot or time changes.
  function wxSoon(){if(!['hunt','fish'].includes(kind))return;clearTimeout(wxT);wxT=setTimeout(wxFill,400)}
  async function wxFill(){const E=fm.elements,m=$('wxMsg');if(!E.date||!m)return;const dt=E.date.value,tm=E.time.value;
    if(!spot||!dt){wxK='';wxGot=null;m.textContent=WXNOTE;return}
    const key=[spot.lat,spot.lng,dt,tm].join();if(key===wxK)return;wxK=key;wxGot=null;m.textContent='Getting the weather for that time and spot…';
    let w=null;try{w=await weatherAt(spot.lat,spot.lng,dt,tm)}catch{}if(key!==wxK)return;wxGot=w;
    if(!w){m.textContent=new Date(dt+'T'+(tm||'12:00'))>Date.now()+864e5?'That time is too far ahead for the weather. Fill it in yourself if you like.':'No weather found for that time. Fill it in yourself if you like.';return}
    for(const[k2,v]of Object.entries({temp:String(w.temp),wind:w.windkm<2?'Calm':w.wind,windkm:String(w.windkm)})){const el=E.namedItem(k2);if(el&&(el.value===''||el.value===wxAuto[k2])){el.value=v;wxAuto[k2]=v}}
    m.textContent=`Filled in from the weather there at that time: ${w.temp}°C, wind ${w.windkm<2?'calm':'from the '+w.wind+' at '+w.windkm+'\u00a0km/h'}, pressure ${w.pres} hPa and ${w.trend}. Change anything that was different where you were.`}
  fm.addEventListener('change',e=>{if(e.target.name==='date'||e.target.name==='time')wxSoon()});
  let mini=null;if(g){mini=formMap(g.querySelector('.fmap'),spot,s=>{gpsRun++;spot=s;msg()});msg();
    // A new hunt or catch starts where you are, if the phone can tell.
    if(!r&&!spot&&['hunt','fish'].includes(kind)){msg('Finding where you are…');fix().then(x=>{if(spot||!g.isConnected)return;spot={lat:+x.lat.toFixed(6),lng:+x.lng.toFixed(6)};mini?.set(spot);msg('Pinned where you are. Tap the map to move it.')}).catch(()=>{if(!spot)msg()})}
    g.onclick=async e=>{const p=e.target.closest('[data-p]')?.dataset.p;if(!p)return;
      const run=++gpsRun;if(p==='off'){spot=null;mini?.set(null);return msg()}
      // Tapping the map, Remove or this button again takes over from a reading still going.
      const live=()=>run===gpsRun&&g.isConnected,put=x=>{spot={lat:+x.lat.toFixed(6),lng:+x.lng.toFixed(6),acc:Math.max(1,Math.round(x.acc))};mini?.set(spot)};
      msg('Finding you. Hold still for a few seconds…');
      try{const x=await steady(x=>{if(live()){put(x);msg(`Within about ${spot.acc} m so far. Hold still for a closer reading…`)}},live);if(!live())return;put(x);msg(accTxt(spot.acc))}
      catch(e){if(live()){toast(gpsErr(e));msg()}}}}
  // Picking a suggested address also pins it, on forms that have a map.
  $('dlg').querySelectorAll('[data-addr]').forEach(i=>lookup(i,i.closest('label').nextElementSibling,a=>{if(g){spot={lat:a.lat,lng:a.lng};mini?.set(spot);msg('Pinned at this address. Tap the map to move it.')}}));
  if(k.pick)pickList($('dlg').querySelector('[name=title]'),$('spk'),k.pick);
  for(const[fk,lk]of[['ammo',['ammo','head']],['rod',['rod','reel']],['lure',['lure','bait']]]){const i=$('dlg').querySelector(`[name=${fk}]`),l=[...new Set(loItems(lk).map(x=>[x.title,x.data.det].filter(Boolean).join(', ')))].sort();
    if(i&&l.length){const box=document.createElement('div');box.className='sug spk';box.hidden=true;i.closest('label,.lab').after(box);i.autocomplete='off';pickList(i,box,l)}}
  if(prev)$('again').onclick=()=>{const q=prev.data,keep={title:prev.title};for(const y of['spot','lat','lng','method','ammo','rod','lure','depth'])if(q[y]!=null&&q[y]!=='')keep[y]=q[y];edit(kind,null,{date:today(),time:nowHM(),...keep})};
  const x=$('del');if(x)x.onclick=()=>{if(!x.dataset.s){x.dataset.s=1;x.textContent=isCam(r)?'Delete it and its photos?':'Delete for everyone?';return}busy(x.form,async()=>{await delRec(r);if(r.data.photos?.length&&!r.pending)api.unphoto(r.data.photos).catch(()=>{});close();await load()})}}
async function change(id,fn){try{const r=await api.one(id);if(!r)throw new Error('Someone already deleted that.');fn(r.data);await api.edit(id,{data:r.data})}catch(e){toast(e.message)}await load()}
const join=(...a)=>a.filter(Boolean).map(esc).join(', '),notes=d=>d.notes?`<p>${esc(d.notes)}</p>`:'';
const item=(r,sub,extra='')=>`<div class="item${r.data.done?' done':''}">${['gear','task','food'].includes(r.kind)?`<button class="check" data-done="${r.id}" aria-pressed="${!!r.data.done}" aria-label="Done: ${esc(r.title)}">${r.data.done?'✓':''}</button>`:''}<div><b>${esc(r.title)}</b>${sub}${notes(r.data)}${pics(r.data.photos)}${extra}</div><button data-edit="${r.id}" aria-label="Edit ${esc(r.title)}">Edit</button></div>`;
const list=(a,e)=>a.join('')||`<p class="empty">${e}</p>`,head=(h,k,b,tag='h1')=>`<div class="top"><${tag}>${h}</${tag}><button class="go" data-add="${k}">${b}</button></div>`;
const open1=(a,b)=>!!a.data.done-!!b.data.done||(a.data.due||'9').localeCompare(b.data.due||'9');
const byWhen=(a,b)=>(b.data.date||'').localeCompare(a.data.date||'')||(b.data.time||'').localeCompare(a.data.time||'');
// Size, in this phone's units: weight, length (or what was typed before units existed), antler points.
const size=d=>[showWt(d.kg,wtU())||d.weight,showLen(d.len_cm,lenU())||d.length,d.points&&d.points+' points'].filter(Boolean).join(', ');
const windTxt=d=>d.wind||d.windkm?'Wind '+[d.wind,d.windkm&&d.windkm+' km/h'].filter(Boolean).join(' '):'';
// A hunt or catch in the log: species and a result badge, the big numbers, then one line each for where, gear and weather.
const RES={Harvested:'hot',Kept:'hot',Seen:'ok',Released:'ok'};
function logCard(r){const d=r.data,k=r.kind,row=(i,main,soft)=>main||soft?`<div class="ri">${ic(i)}<span>${esc(main||'')}${soft?` <span class="s">${esc(soft)}</span>`:''}</span></div>`:'';
  const res=d.result?d.result+(d.count>1?' '+d.count:''):d.count>1?d.count+' animals':'';
  const st=[k==='fish'&&[showLen(d.len_cm,lenU())||d.length,'length'],[showWt(d.kg,wtU())||d.weight,'weight'],k==='hunt'&&[d.points,'points']].filter(x=>x&&x[0]);
  const wx=[d.temp&&d.temp+'°C',d.wind==='Calm'?'calm':d.wind||d.windkm?'wind '+(d.wind?'from the '+d.wind:'')+(d.windkm?' at '+d.windkm+'\u00a0km/h':''):''].filter(Boolean).join(', ');
  const wat=d.wtemp||d.clarity||d.surface||d.level||d.depth?'Water '+join(d.wtemp&&d.wtemp+'°C',d.clarity&&d.clarity.toLowerCase(),d.surface&&d.surface.toLowerCase(),d.level&&d.level.toLowerCase()+' level',d.depth&&'at '+d.depth):'';
  return`<div class="item lg"><div class="lgtop"><div><b class="lt">${esc(r.title)}</b>${res?` <span class="badge ${RES[d.result]||'no'}">${esc(res)}</span>`:''}<div class="when">${esc(day(d.date)+(d.time?' at '+hm(d.time):''))}</div></div><button class="ied" data-edit="${r.id}" aria-label="Edit ${esc(r.title)}">${ic('draw')}</button></div>
  ${st.length?`<div class="stats">${st.map(([v,l])=>`<div><b>${esc(String(v))}</b><small>${l}</small></div>`).join('')}</div>`:''}
  ${row('map',d.spot)}${k==='hunt'?row('scope',join(d.method,d.ammo),d.tag&&'Tag '+d.tag):row('hook',join(d.rod,d.lure))}${row('wind',wx&&wx.charAt(0).toUpperCase()+wx.slice(1),join(d.pres&&d.pres+' hPa'+(d.ptrend?' '+d.ptrend:''),d.moon&&d.moon.toLowerCase()))}${row('water',wat)}
  ${d.notes?`<p class="lnote">${esc(d.notes)}</p>`:''}${pics(d.photos)}<div class="foot">${face(r.created_by)}<span>${esc(nameOf(r.created_by))}</span>${Number.isFinite(d.lat)?`<span class="coord">${Math.abs(d.lat).toFixed(3)}° ${d.lat<0?'S':'N'}&nbsp; ${Math.abs(d.lng).toFixed(3)}° ${d.lng<0?'W':'E'}</span>`:''}</div></div>`}
const log=k=>recs(k).sort(byWhen).map(logCard);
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
const choose=(k,z)=>{store.set('zone.'+k,z);syncPush();if(here[k]?.zone!==z)delete here[k];picking[k]=false;render(true);$('s-'+k).scrollTop=0};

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
  return row('camp',tripIc(d),esc(trip.title),join(span(d.start,d.end),n&&n+' going'),days<=0?'On now':days===1?'Tomorrow':days+' days',` data-trip="${trip.id}"`)}
const tripIc=d=>TRIPIC[d.type]||'camp';
// The crew card on Home: the crew's name and faces, and who is out or overdue. It opens the crew in the Camp tab.
function crewCard(c){if(!c)return'';const ms=mates().sort((a,b)=>(b.user_id===me)-(a.user_id===me)||a.name.localeCompare(b.name)),n=ms.length,o=outs(),lateO=o.filter(r=>Date.now()>new Date(r.data.until)),who=r=>r.created_by===me?'You':esc(nameOf(r.created_by)),be=l=>l.length===1?(l[0].created_by===me?'You are':who(l[0])+' is'):l.length+' people are';
  const st=[lateO.length&&`<span class="late">${be(lateO)} overdue</span>`,o.length>lateO.length&&be(o.filter(r=>!lateO.includes(r)))+' out now'].filter(Boolean).join('. ');
  return`<h2 class="sec">Your crew</h2><div class="grp"><button data-cpane="crew"><span class="faces">${ms.slice(0,4).map(m=>face(m.user_id)).join('')}</span><span class="t"><b>${esc(c.name)}</b><small>${st||`${n} ${n===1?'person':'people'}. Records, leaderboard and what everyone's up to`}</small></span><span class="chev" aria-hidden="true">›</span></button></div>`}
// Reminders: each person picks how far ahead (Settings > Reminders). Kept on this phone, and sent with notifications.
const rprefs=()=>{const p=store.get('remind',{});return{lead:{...LEAD,...p.lead},watch:p.watch||null,licences:p.licences||[]}};
const remindFor=(from,to)=>{const p=rprefs();return reminders({recs:db.records.filter(r=>r.crew_id===crew),me,zones:{hunt:zoneOf('hunt'),fish:zoneOf('fish')},watch:p.watch,licences:p.licences,seasons:S,from,to})};
// The ones whose time has come, soonest first. Trips have their own row.
const soon=()=>{const t=today(),p=rprefs();return remindFor(t,plus(t,62)).filter(x=>x.kind!=='trip'&&plus(x.date,-p.lead[x.kind])<=t)};
const until=s=>{const n=Math.round((new Date(s+'T12:00')-new Date(today()+'T12:00'))/864e5);return n<=0?'Today':n===1?'Tomorrow':n+' days'};
const remIc=x=>x.kind==='season'?(/^FMZ/.test(x.sub)?'fish':'hunt'):x.kind==='event'?'cal':'task';
/* ---- outside today: legal light, moon, weather, and which stands suit the wind ---- */
const clock=d=>d.toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'});
const left=ms=>{const m=Math.round(ms/6e4);return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')};
const spotNow=()=>{if(mine)return mine;const v=store.get('view');return v?{lat:v.c[0],lng:v.c[1]}:{lat:45.2,lng:-79.2}};
let wx=null,wxAt=0,wxBusy=false;
function getWx(){const p=spotNow();if(wxBusy||Date.now()-wxAt<18e5&&wx)return;wxBusy=true;
  weather(p.lat,p.lng).then(w=>{wx=w;wxAt=Date.now()}).catch(()=>{wxAt=Date.now()}).finally(()=>{wxBusy=false;if(['home','hunt','fish'].includes(tab))render(true)})}
const info=(i,t,sub,v='')=>`<div class="ir"><span class="dot">${ic(i)}</span><span class="t"><b>${t}</b><small>${sub}</small></span>${v?`<span class="v">${v}</span>`:''}</div>`;
// Weather pictures: a few line icons, picked from the Open-Meteo weather code.
const CLOUD='M7 17h10a4 4 0 0 0 .5-7.970A6 6 0 0 0 6 10.500 3.300 3.300 0 0 0 7 17z';
const wxIc=(c,day=1)=>{const k=c<=1?(day?'clear':'night'):c===2?'part':c===3?'cloud':c<=48?'fog':c>=95?'storm':(c>=71&&c<=77)||c>=85?'snow':'rain';
  const P={clear:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600l1.400 1.400M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
    night:'<path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>',
    part:'<path d="M8 4.500V3M4.500 8H3M5.500 5.500l-1-1M11.500 5.500l1-1"/><path d="M5.200 10.500A3.500 3.500 0 0 1 11.800 8.300"/><path d="'+CLOUD+'" transform="translate(2 2) scale(.9)"/>',
    cloud:'<path d="'+CLOUD+'"/>',fog:'<path d="M4 9h16M4 13h16M6 17h12"/>',
    rain:'<path d="'+CLOUD+'" transform="translate(0 -3)"/><path d="M9 17l-1 3M13 17l-1 3M17 17l-1 3"/>',
    snow:'<path d="'+CLOUD+'" transform="translate(0 -3)"/><path d="M8 19h.01M12 18h.01M16 19h.01M10 21h.01M14 21h.01"/>',
    storm:'<path d="'+CLOUD+'" transform="translate(0 -3)"/><path d="m12 14-2 4h4l-2 4"/>'};
  return`<svg class="i wi" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`};
// An arrow pointing the way the wind blows, for a wind that comes from `deg`.
const windArrow=(deg,cls='wa')=>`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${deg||0}deg)"><path d="M12 3v16M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const trendArrow=t=>t==='rising'?'↑':t==='falling'?'↓':'→';
const hr=t=>{const h=+t.slice(11,13);return h===0?'12 a':h<12?h+' a':h===12?'12 p':(h-12)+' p'};
const hourly=w=>`<div class="wxh">${w.hours.map((h,n)=>`<div><small>${n?hr(h.t):'Now'}</small>${wxIc(h.code,h.day)}<b>${h.temp}°</b>${h.pop>=20?`<i>${h.pop}%</i>`:'<i></i>'}<span>${windArrow(h.wdeg,'wa sm')}${h.windkm}</span></div>`).join('')}</div>`;
// Outside today: the next 12 hours, the week or two weeks, picked with a switch. The choice is kept on this device.
const WXV=[['hours','Hourly'],['week','Week'],['2wk','2 weeks']];
const wday=(t,n)=>n?new Date(t+'T12:00').toLocaleDateString('en-CA',{weekday:'short'}).replace(/\.$/,''):'Today';
const daily=(w,n)=>`<div class="wxd">${w.days.slice(0,n).map((d,j)=>`<div><small>${wday(d.t,j)}${n>7?`<br>${+d.t.slice(8)}`:''}</small>${wxIc(d.code,1)}<b>${d.hi}°</b><em>${d.lo}°</em>${d.pop>=20?`<i>${d.pop}%</i>`:'<i></i>'}<span>${windArrow(d.wdeg,'wa sm')}${d.windkm}</span></div>`).join('')}</div>`;
const forecast=w=>{const v=store.get('wxv','week');return`<div class="wxf"><div class="seg wxseg" role="group" aria-label="Forecast">${WXV.map(([k,t])=>`<button type="button" data-wxv="${k}" aria-pressed="${k===v}">${t}</button>`).join('')}</div>${v==='hours'?hourly(w):daily(w,v==='week'?7:14)}</div>`};
// The legal-light day as a bar: night, legal light before sunrise, daylight, legal light after sunset, night; a tick for now.
function lightBar(s,now){const a=+s.rise-18e5,b=+s.set+18e5,f=a-36e5,t=b+36e5,pc=x=>Math.max(0,Math.min(100,(x-f)/(t-f)*100)).toFixed(1)+'%';
  return`<div class="lbar"><div class="lb-l" style="left:${pc(a)};right:calc(100% - ${pc(b)})"></div><div class="lb-d" style="left:${pc(+s.rise)};right:calc(100% - ${pc(+s.set)})"></div>${now>f&&now<t?`<i style="left:${pc(+now)}"></i>`:''}</div>
    <div class="lbt"><span>${clock(new Date(a))}</span><span>Sunrise ${clock(s.rise)}</span><span>Sunset ${clock(s.set)}</span><span>${clock(new Date(b))}</span></div>`}
// Desktop-only Home cards (class wide). On a phone, Home stays short.
const homeMap=()=>{const ms=hmOpts(),cur=hmSel();return`<h2 class="sec">Your area</h2>${ms.length>1?`<div class="seg hseg" role="group" aria-label="Which map">${ms.map(([id,n])=>`<button type="button" data-hm="${esc(id)}" aria-pressed="${id===cur}">${esc(n)}</button>`).join('')}</div>`:''}<div data-hmap></div><p class="fine" id="hmNote" style="margin:6px 0 0">${esc(hmNote(cur))}</p><!--wide-->`};
// The small map on Home can show any of your crews' maps or My map, without changing which crew the rest of Home is about.
const hmOpts=()=>[...db.crews.map(c=>[c.id,c.name]),['mine','My map']];
function hmSel(){const v=store.get('hmap');return v==='mine'||db.crews.some(c=>c.id===v)?v:(onMine&&db.solo?'mine':crew)}
const hmNote=v=>(v==='mine'?'Only you see the pins on My map.':'Only '+(db.crews.find(c=>c.id===v)?.name||'this crew')+' sees these pins.')+(matchMedia('(pointer:coarse)').matches?' Tap':' Click')+' it to open the map.';
function seasonSoFar(){const y=today().slice(0,4),h=recs('hunt').filter(r=>(r.data.date||'').startsWith(y)),f=recs('fish').filter(r=>(r.data.date||'').startsWith(y));
  const top=l=>{const c={};for(const r of l)c[r.title]=(c[r.title]||0)+1;return Object.entries(c).sort((a,b)=>b[1]-a[1])[0]?.[0]||'–'};
  const t=(n,v,s)=>`<div class="tile"><small>${n}</small><div class="trow"><b class="tv${typeof v==='string'?' tname':''}">${v}</b></div>${s?`<p>${s}</p>`:''}</div>`;
  return`<h2 class="sec">The crew's ${y} so far</h2><div class="tiles two">${t('Game logged',h.length,h.filter(r=>r.data.result==='Harvested').length+' harvested')}${t('Catches',f.length,f.filter(r=>r.data.result==='Kept').length+' kept')}${t('Most hunted',esc(top(h)),'')}${t('Most caught',esc(top(f)),'')}</div>`}
const hmp={};
function placeHomeMap(){const slot=$('s-home').querySelector('[data-hmap]');
  if(!matchMedia('(min-width:900px)').matches)return;
  if(slot){hmp.el??=Object.assign(document.createElement('div'),{className:'tmap hmap',title:'Open the map'});slot.replaceWith(hmp.el)}else if(!hmp.el?.isConnected)return;
  if(!L)return;
  if(!hmp.map){hmp.map=L.map(hmp.el,{attributionControl:false,zoomControl:false,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,touchZoom:false});tiles().addTo(hmp.map);hmp.layer=L.layerGroup().addTo(hmp.map);hmp.el.onclick=()=>{const v=hmSel();if(v==='mine'&&db.solo)onMine=true;else if(v!=='mine'){onMine=false;if(v!==crew){crew=v;store.set('crew',crew)}}store.set('mymap',onMine);drawn='';show('map')}}
  for(const b of $('s-home').querySelectorAll('[data-hm]'))b.onclick=async()=>{const v=b.dataset.hm;
    if(v==='mine'&&!db.solo){b.disabled=true;try{await api.myMap();await load()}catch(x){b.disabled=false;return toast(x.message)}}
    store.set('hmap',v);for(const o of $('s-home').querySelectorAll('[data-hm]'))o.setAttribute('aria-pressed',o.dataset.hm===v);$('hmNote').textContent=hmNote(v);placeHomeMap()};
  const sel=hmSel(),hid=sel==='mine'?db.solo:sel;
  hmp.layer.clearLayers();const pts=[];
  for(const p of db.records)if(p.crew_id===hid&&p.kind==='pin'&&Number.isFinite(p.data.lat)&&pts.push([p.data.lat,p.data.lng]))
    L.marker([p.data.lat,p.data.lng],{interactive:false,icon:L.divIcon({className:'',iconSize:[0,0],html:`<div class="mk ic sm t-${iconOf(p)}">${ic(iconOf(p))}</div>`})}).addTo(hmp.layer);
  const same=sel==='mine'?onMine&&!!db.solo:!onMine&&sel===crew,v=same?store.get('view'):null,k=sel+(v?v.c.join():pts.join());if(hmp.at!==k){hmp.at=k;if(v)hmp.map.setView(v.c,Math.min(v.z,14));else if(pts.length)hmp.map.fitBounds(pts,{padding:[30,30],maxZoom:14});else hmp.map.setView([spotNow().lat,spotNow().lng],11)}
  setTimeout(()=>hmp.map.invalidateSize(),0)}
// The big numbers under the crew name on Home: legal light, the wind and the temperature now.
function heroNums(){const p=spotNow(),now=new Date(),s=sun(p.lat,p.lng,now),w=wx,o=[],big=d=>{const[t,ap]=clock(d).split(' ');return esc(t)+(ap?`<small>${esc(ap)}</small>`:'')};
  if(s){const a=new Date(+s.rise-18e5),b=new Date(+s.set+18e5);o.push(now<a?[big(a),'Legal light starts']:now<b?[big(b),'Legal light ends']:['Over','Legal light today'])}
  if(w)o.push([esc(w.wind==='Calm'?'Calm':w.wind+' '+w.windkm),w.wind==='Calm'?'Wind':'Wind, km/h'],[esc(w.temp+'°'),'Now']);
  return o.length?`<div class="hnum">${o.map(([v,l])=>`<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>`:''}
function outsideToday(){const p=spotNow(),now=new Date(),s=sun(p.lat,p.lng,now),m=moon(now),so=solunar(p.lat,p.lng,now);getWx();
  const w=wx;
  const a=s&&new Date(+s.rise-18e5),b=s&&new Date(+s.set+18e5),cd=!s?'':now<a?'Legal light in '+left(a-now):now<b?left(b-now)+' of legal light left':'Legal light is over';
  const good=w?recs('pin').filter(r=>r.data.bestwind&&r.data.bestwind===w.wind):[];
  const goodRow=good.length?`<div class="grp" style="margin-top:8px">${row('map','stand','Good wind today',good.map(r=>esc(r.title)).join(', '),'',` data-pinat="${good[0].id}"`)}</div>`:'';
  let html='';
  { // Four tiles, the legal-light day bar, the next 12 hours, then the moon
    html=`<div class="tiles">
      <div class="tile"><small>Now</small><div class="trow">${w?wxIc(w.code,w.day):''}<b class="tv">${w?w.temp+'°':'…'}</b></div><p>${w?`${SKY[w.code]||''}<br>High ${w.hi}°, low ${w.lo}°<br>${w.pop}% chance of rain`:'Getting the weather'}</p></div>
      <div class="tile"><small>Wind</small><div class="trow">${w?windArrow(w.wdeg,'wa lg'):''}<b class="tv">${w?w.wind:'…'}</b></div><p>${w?`${w.windkm} km/h${w.gust>w.windkm+8?', gusts '+w.gust:''}<br>From the ${w.wind}`:''}</p></div>
      <div class="tile"><small>Pressure</small><div class="trow"><b class="tv">${w?w.pres:'…'}</b><span class="tu">hPa ${w?trendArrow(w.trend):''}</span></div><p>${w?w.trend[0].toUpperCase()+w.trend.slice(1)+' (last 3 h)':''}</p></div>
      <div class="tile"><small>Legal light</small><div class="trow"><b class="tv">${s?(now<a?clock(a):now<b?left(b-now):'Over'):'–'}</b></div><p>${s?(now<a?'Starts':now<b?'Left, ends '+clock(b):'Ended '+clock(b)):''}<br>${m.name}, ${m.lit}%</p></div></div>
      ${s?`<div class="wxcard wxbar">${lightBar(s,now)}</div>`:''}${w?forecast(w):''}`+goodRow}
  const pk=p.lat.toFixed(2)+','+p.lng.toFixed(2),pn=(()=>{try{return localStorage.getItem('tg.place.'+pk)}catch{return null}})();
  if(!pn)placeAt(p.lat,p.lng).then(n=>{for(const e of document.querySelectorAll(`[data-wxwhere="${pk}"]`))e.textContent='Near '+n}).catch(()=>{});
  return`<h2 class="sec">Outside today</h2><p class="wxwhere">${ic('map')}<span><b data-wxwhere="${pk}">${pn?'Near '+esc(pn):p.lat.toFixed(3)+', '+p.lng.toFixed(3)}</b><small>${mine?'Where you are now':'Where you last looked on the map'}</small></span>${mine?'':`<span class="usehere"><button type="button" data-here="ask">${ic('me')}Use my location</button></span>`}</p>${html}`}
/* ---- heading out: tell the crew where you're going and when you'll be back ---- */
const outs=()=>recs('event').filter(r=>r.data.out&&!r.data.back&&Date.now()-new Date(r.data.until)<864e5);
function outNow(){const o=outs();if(!o.length)return'';
  return`<h2 class="sec">Out now</h2><div class="grp">${o.map(r=>{const d=r.data,late=Date.now()>new Date(d.until),mineO=r.created_by===me;
    return`<div class="item out${late?' lateo':''}">${face(r.created_by)}<div><b>${esc(nameOf(r.created_by))}${mineO&&nameOf(me)!=='You'?' (you)':''}: ${esc(r.title)}</b><p class="${late?'late':''}">${late?'Overdue, was back by ':'Back by '}${clock(new Date(d.until))}</p>${Number.isFinite(d.lat)?`<p>${dir(d)} · <button class="linkb" data-outmap="${r.id}">Show on the map</button></p>`:''}</div>${mineO?`<button class="go" data-back="${r.id}">I'm back</button>`:''}</div>`}).join('')}</div>`}
// Check-in contacts: people to text when you head out. Kept on this phone only, added by hand (a web app can't read iPhone contacts).
const contacts=()=>store.get('contacts',[]);
const telOf=p=>p.replace(/[^\d+]/g,'');
function editContacts(then){const list=contacts();
  open(`<form><h1>Check-in contacts</h1><p class="fine" style="margin:0">People you can text when you head out. They are kept on this phone only and don't need Tailgate.</p>
    <div class="grp" id="ctList">${list.map((c,i)=>`<div class="item"><div><b>${esc(c.n)}</b><p>${esc(c.p)}</p></div><button type="button" class="bad" data-ctdel="${i}">Remove</button></div>`).join('')||'<p class="empty">No contacts yet.</p>'}</div>
    <h2 class="sec">Add someone</h2><label>Name<input name="n" maxlength="60" autocomplete="name" placeholder="e.g. Sarah"></label><label>Phone number<input name="p" type="tel" maxlength="30" autocomplete="tel" placeholder="e.g. 705 555 0123"></label>
    <p class="err"></p><div class="row"><button type="button" data-x>Done</button><button class="go">Add</button></div></form>`,
  f=>busy(f,async()=>{const n=f.n.value.trim(),p=f.p.value.trim();if(!n||telOf(p).replace('+','').length<7)throw new Error('Add a name and a full phone number.');
    store.set('contacts',[...contacts(),{n,p}]);toast(n+' added');setTimeout(()=>editContacts(then));if(tab==='settings')render(true)}));
  const fm=$('dlg').querySelector('form');fm.querySelector('[data-x]').onclick=()=>{close();then?.()};
  fm.onclick=e=>{const d=e.target.closest('[data-ctdel]');if(!d)return;const l=contacts();l.splice(+d.dataset.ctdel,1);store.set('contacts',l);editContacts(then);if(tab==='settings')render(true)}}
// The text: where, back by, and a map link to where you are.
const outText=(w,until,g)=>`Heading out: ${w}. Back by ${clock(until).replace(/\.?$/,'.')}${Number.isFinite(g.lat)?` I'm here: https://maps.apple.com/?ll=${g.lat},${g.lng}&q=${encodeURIComponent(w)}`:''} (sent from Tailgate)`;
const smsHref=(to,body)=>to.length===1?`sms:${telOf(to[0].p)}&body=${encodeURIComponent(body)}`:`sms://open?addresses=${to.map(c=>telOf(c.p)).join(',')}&body=${encodeURIComponent(body)}`;
function headOut(){const t=new Date(Date.now()+4*36e5),hh=t.toTimeString().slice(0,5),cs=contacts(),last=store.get('outTo',[]);
  open(`<form><h1>Heading out</h1><p class="fine" style="margin:0">The crew sees where you went and when you'll be back. If you're not back by then, it shows as overdue on their Home screen.</p>
    <label>Where<input name="w" maxlength="100" required placeholder="e.g. North field stand"></label><label>Back by<input name="b" type="time" required value="${hh}"></label>
    <label class="remember"><input type="checkbox" name="g" checked>Include where I am now</label>
    <fieldset class="see"><legend>Text someone too</legend>${cs.length?cs.map((c,i)=>`<label class="remember"><input type="checkbox" name="to" value="${i}"${last.includes(c.p)?' checked':''}>${esc(c.n)}</label>`).join(''):'<p class="fine" style="margin:0">Add people to text, like someone at home.</p>'}<button type="button" class="linkb" id="ctAdd">${cs.length?'Change contacts':'Add a contact'}</button></fieldset>
    <p class="err"></p><div class="row"><button type="button" data-x>Cancel</button><button class="go">Let the crew know</button></div></form>`,
  f=>busy(f,async()=>{let until=new Date(today()+'T'+f.b.value);if(until<new Date())until=new Date(+until+864e5);let g={};
    if(f.g.checked)try{const x=await fix();g={lat:+x.lat.toFixed(5),lng:+x.lng.toFixed(5)}}catch(e){toast(gpsErr(e))}
    await api.add({id:uuid(),crew_id:crew,kind:'event',title:'out at '+f.w.value.trim(),data:{out:true,date:today(),time:nowHM(),until:until.toISOString(),...g}});
    const to=[...f.querySelectorAll('[name=to]:checked')].map(c=>cs[+c.value]);store.set('outTo',to.map(c=>c.p));await load();
    if(!to.length)return close();
    // Messages opens from a tap, so the text is one more button: iPhone only lets a tap open it.
    open(`<form><h1>Text ${esc(to.map(c=>c.n).join(' and '))}</h1><p class="fine" style="margin:0">The crew can see you are out. Tap below to open Messages with this ready to send:</p><pre class="coords">${esc(outText(f.w.value.trim(),until,g))}</pre><div class="row"><button type="button" data-x>Skip</button><a class="btn go" href="${esc(smsHref(to,outText(f.w.value.trim(),until,g)))}" id="smsGo">Open Messages</a></div></form>`,()=>{});$('smsGo').onclick=()=>setTimeout(close,500)}));
  $('ctAdd').onclick=()=>editContacts(headOut)}
function exportCsv(){const cols=['kind','title','date','time','result','count','kg','len_cm','points','method','ammo','tag','lure','rod','spot','lat','lng','wind','windkm','temp','pres','ptrend','moon','wtemp','clarity','depth','notes','by'];
  const q=v=>{v=v==null?'':String(v);return/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const rows=[...recs('hunt'),...recs('fish')].sort(byWhen).map(r=>cols.map(c=>q(c==='kind'?r.kind:c==='title'?r.title:c==='by'?nameOf(r.created_by):r.data[c])).join(','));
  const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([cols.join(',')+'\n'+rows.join('\n')],{type:'text/csv'})),download:'tailgate-log-'+today()+'.csv'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
// Phone Home: a bar of section names that stays at the top; tap one to jump there, and the one you are scrolling through lights up.
const JUMPS=[['add','Quick draw'],['wx','Weather'],['soon','Coming up'],['crew','Crew']];
const jumpBar=(have,html,cls='')=>`<div class="jump" role="navigation" aria-label="Home sections">${[...have].map(k=>JUMPS.find(x=>x[0]===k)).filter(Boolean).map(([k,t])=>`<button type="button" data-jump="${k}">${t}</button>`).join('')}</div><div class="cols${cls||''}">${html}`;
function jumpWatch(){const sec=$('s-home'),bar=sec.querySelector('.jump');if(!bar||sec.jw)return;sec.jw=1;
  const mark=()=>{const b=sec.querySelector('.jump');if(!b||!b.offsetParent)return;const top=b.getBoundingClientRect().bottom+8;let cur=null;
    for(const k of [...sec.querySelectorAll('[data-j]')].sort((a,c)=>a.getBoundingClientRect().top-c.getBoundingClientRect().top))if(k.getBoundingClientRect().top<=top)cur=k.dataset.j;
    if(sec.scrollTop+sec.clientHeight>=sec.scrollHeight-4)cur=[...b.querySelectorAll('button')].pop()?.dataset.jump;
    for(const x of b.querySelectorAll('button'))x.setAttribute('aria-current',x.dataset.jump===cur?'true':'false')};
  sec.addEventListener('scroll',()=>requestAnimationFrame(mark),{passive:true});sec.jmark=mark}
/* ---- Home: each person picks which cards show, their order, and the Quick draw buttons ---- */
// [id, name in Customize Home, what it shows, column on a computer, order on a phone (0 = computer only), jump bar section]. Everything else about the crew is in the Camp tab.
const CARDS=[['add','Quick draw','Buttons to log game, a catch and more',2,1,'add'],['wx','Outside today','Weather, sun, moon and the week ahead',1,2,'wx'],
  ['soon','Coming up','Your next trip and reminders',3,3,'soon'],
  ['crew','Your crew','Who is in the crew, and who is out',3,4,'crew'],
  ['map','Your area','A map of your pins',2,0,''],['open','Open today','Which seasons are open',2,0,'']];
const CARD=Object.fromEntries(CARDS.map(c=>[c[0],c])),CARD_IDS=CARDS.map(c=>c[0]);
// Quick draw choices: [icon, button label, name in Customize Home]
const QD={hunt:['hunt','Game','Add game'],fish:['fish','Catch','Add a catch'],task:['task','Task','Add a task'],out:['out','Heading out','Heading out'],
  pin:['pin','Pin','Add a pin'],trip:['camp','Trip','Add a trip'],event:['cal','Reminder','Add a reminder'],spots:['scope','Spots','Spots for today']};
const QD_DEF=['hunt','fish','task',canOut?'out':'pin'],QD_MAX=4;
// The layout is kept on this device and, signed in, in your account (order null = the standard layout).
const homeLay=()=>{const l=store.get('home')||{},ok=a=>Array.isArray(a)?a:null;
  return{order:ok(l.order)?.filter(x=>CARD[x]).concat(CARD_IDS.filter(x=>!l.order.includes(x)))||null,hide:ok(l.hide)||[],qd:(ok(l.qd)||QD_DEF).filter(x=>QD[x]&&(x!=='out'||canOut)).slice(0,QD_MAX),at:l.at||0}};
const quickDraw=qd=>qd.length?`<h2 class="sec">Quick draw</h2><div class="adds" style="--qn:${qd.length}">${qd.map(k=>{const[i,n]=QD[k];return`<button ${k==='spots'?'data-qspots="1"':`data-add="${k}"`}>${ic(i)}${n}</button>`}).join('')}</div>`:'';
function homeView(){const jumps=new Set(),lay=homeLay(),custom=!!lay.order,wide=matchMedia('(min-width:1500px)').matches?3:2;
  const t=today(),c=db.crews.find(x=>x.id===crew),my=mates().find(m=>m.user_id===me)?.name;
  const H={wx:outsideToday,add:()=>quickDraw(lay.qd),map:homeMap,open:()=>group('Open today',[seasonRow('hunt'),seasonRow('fish')]),
    soon:()=>group('Coming up',[tripRow(t),...soon().slice(0,3).map(x=>row('camp',remIc(x),esc(x.title),x.kind==='event'?join(x.sub&&hm(x.sub)):join(x.sub),until(x.date),` data-calgo="${x.date}"`))]),
    crew:()=>crewCard(c)};
  const ids=(lay.order||CARD_IDS).filter(id=>!lay.hide.includes(id)),html={};for(const id of ids){const x=H[id]();if(x&&x.trim())html[id]=x}
  const shown=ids.filter(id=>html[id]),pos=id=>custom?shown.indexOf(id)+1:CARD[id][4];
  const phone=shown.filter(id=>CARD[id][4]).sort((a,b)=>pos(a)-pos(b));
  const cols=custom?['']:['','',''];
  for(const id of phone)jumps.add(CARD[id][5]);
  for(const id of shown){const[, , ,n,o,j]=CARD[id];
    cols[custom?0:n-1]+=`<div class="blk${o?'':' wide'}${id===phone[0]?' first':''}" style="--o:${o?pos(id):99}"${j?` data-j="${j}"`:''}>${html[id]}</div>`}
  return`<div class="hello hero"><button class="icon" data-go="settings" aria-label="Settings">${ic('settings')}</button><div><p class="lead hi">${new Date().toLocaleDateString('en-CA',{weekday:'long',month:'long',day:'numeric'})}</p><h1>${my&&my!=='You'?'Hey '+esc(my):esc(c?.name||'Tailgate')}</h1><span class="bbar"></span>${heroNums()}</div></div>
    ${jumpBar(jumps,cols.map((h,i)=>`<div class="col c${i+1}">${h}</div>`).join(''),custom&&` cust" style="--n:${wide}`)}</div>
    <p class="hcustp"><button type="button" class="hcustb" data-hcust="1">${ic('settings')}Customize Home</button></p>`}
// A layout someone arranged themselves: lay the cards out in their order, each into the shortest column so far.
function homeBalance(){const box=$('s-home').querySelector('.cols.cust');if(!box||!matchMedia('(min-width:900px)').matches)return;
  const blks=[...box.querySelectorAll('.blk')],h=blks.map(b=>b.offsetHeight),n=+getComputedStyle(box).getPropertyValue('--n')||2,tot=Array(n).fill(0);
  const cols=[...Array(n)].map((_,i)=>{const d=document.createElement('div');d.className='col c'+(i+1);return d});
  blks.forEach((b,i)=>{const k=tot.indexOf(Math.min(...tot));cols[k].append(b);tot[k]+=h[i]});box.replaceChildren(...cols)}
for(const q of['(min-width:900px)','(min-width:1500px)'])matchMedia(q).addEventListener('change',()=>{if(tab==='home'&&homeLay().order)render(true)});
// Customize Home: tick what shows, drag the handle (or use the arrows) to change the order.
function homeEdit(lay=homeLay()){const order=lay.order||CARD_IDS;
  const li=(id,on,b,s,extra='')=>`<li data-id="${id}"><span class="grip" aria-hidden="true">${ic('grip')}</span><label><input type="checkbox"${on?' checked':''}><span><b>${esc(b)}</b><small>${esc(s)}</small></span></label>${extra}<span class="mv"><button type="button" data-mv="-1" aria-label="Move ${esc(b)} up">↑</button><button type="button" data-mv="1" aria-label="Move ${esc(b)} down">↓</button></span></li>`;
  const qd=[...lay.qd,...Object.keys(QD).filter(k=>(k!=='out'||canOut)&&!lay.qd.includes(k))];
  open(`<form class="hcust"><h1>Customize Home</h1><p class="fine" style="margin-top:0">Pick what shows on your Home. Drag ${ic('grip')} or use the arrows to change the order.${DEMO?'':' Saved to your account, so it is the same on each phone and computer you sign in on.'}</p>
    <h2 class="sec">Cards</h2><ul class="sort" data-sort="cards">${order.map(id=>{const[,n,s,,o]=CARD[id];return li(id,!lay.hide.includes(id),n,o?s:s+'. Computer only')}).join('')}</ul>
    <h2 class="sec">Quick draw buttons</h2><p class="fine" style="margin-top:0">Pick up to ${QD_MAX}. They show in this order.</p><ul class="sort" data-sort="qd">${qd.map(k=>li(k,lay.qd.includes(k),QD[k][2],k==='spots'?'Opens the map with today\'s best spots':'Opens the form')).join('')}</ul>
    <p class="err"></p><div class="row"><button type="button" data-reset>Reset</button><button type="button" data-x>Cancel</button><button class="go">Save</button></div></form>`,f=>{
    const pick=k=>[...f.querySelectorAll(`[data-sort="${k}"] li`)].map(l=>[l.dataset.id,l.querySelector('input').checked]),cards=pick('cards'),ids=cards.map(x=>x[0]);
    homeSave({order:ids.join()===CARD_IDS.join()?null:ids,hide:cards.filter(x=>!x[1]).map(x=>x[0]),qd:pick('qd').filter(x=>x[1]).map(x=>x[0])});close()});
  const f=$('dlg').querySelector('form'),err=f.querySelector('.err');f.querySelectorAll('.sort').forEach(sortable);
  f.querySelector('[data-reset]').onclick=()=>homeEdit({order:null,hide:[],qd:QD_DEF});
  f.querySelector('[data-sort="qd"]').onchange=e=>{const n=f.querySelectorAll('[data-sort="qd"] input:checked').length;err.textContent='';
    if(e.target.checked&&n>QD_MAX){e.target.checked=false;err.textContent=`Quick draw fits ${QD_MAX} buttons. Untick one first.`}}}
// Reorder a list by dragging its handle, or with its up and down arrows.
function sortable(ul){
  ul.onpointerdown=e=>{const g=e.target.closest('.grip');if(!g)return;const li=g.closest('li');e.preventDefault();g.setPointerCapture(e.pointerId);li.classList.add('drag');
    const mid=x=>{const r=x.getBoundingClientRect();return r.top+r.height/2},mv=ev=>{for(let p,n;;){p=li.previousElementSibling;n=li.nextElementSibling;
      if(p&&ev.clientY<mid(p))ul.insertBefore(li,p);else if(n&&ev.clientY>mid(n))ul.insertBefore(n,li);else break}};
    const up=()=>{li.classList.remove('drag');g.removeEventListener('pointermove',mv);g.removeEventListener('pointerup',up);g.removeEventListener('pointercancel',up)};
    g.addEventListener('pointermove',mv);g.addEventListener('pointerup',up);g.addEventListener('pointercancel',up)};
  ul.onclick=e=>{const b=e.target.closest('[data-mv]');if(!b)return;const li=b.closest('li'),p=li.previousElementSibling,n=li.nextElementSibling;
    if(b.dataset.mv<0&&p)ul.insertBefore(li,p);else if(b.dataset.mv>0&&n)ul.insertBefore(n,li);b.focus()}}
// Saved here at once; sent to your account now, or the next time there is signal.
let homeNoTable=false,homeAt=0;
function homeSave(l){store.set('home',{...l,at:Date.now()});store.set('homeDirty',true);render(true);homeSync(true)}
async function homeSync(now){if(DEMO||!session||homeNoTable||!now&&!store.get('homeDirty')&&Date.now()-homeAt<3e5)return;homeAt=Date.now();
  try{const l=store.get('home'),r=(await api.homeGet())[0]?.home;
    if(r&&(r.at||0)>(l?.at||0)){store.set('home',r);store.set('homeDirty',null);if(tab==='home')render(true);return}
    if(store.get('homeDirty')&&l){await api.homeSet(l);store.set('homeDirty',null)}}
  catch(e){if(e.status===404){homeNoTable=true;if(now)toast('Saved on this device. To keep it on every device, run upgrades/2026-12-23-home-layout.sql in Supabase.')}}}
/* ---- settings ---- */
// Each setting is a list of choices, saved on this device. Add a setting by adding an entry here.
const SET={theme:{h:'Appearance',note:'Sun mode is a lighter look that is easier to read in bright sun. Match phone switches with your iPhone light or dark setting.',def:'system',o:[['system','Match phone'],['light','Sun mode'],['dark','Dark']],apply:v=>document.documentElement.dataset.theme=v},
  wtu:{h:'Weight',note:'Mix and match these three. Everything is saved exactly, so everyone sees it in their own choice.',def:store.get('units','imperial'),o:[['imperial','Pounds (lb)'],['metric','Kilograms (kg)']],apply:()=>{grouped=null}},
  lenu:{h:'Length',def:store.get('units','imperial'),o:[['imperial','Feet and inches'],['metric','Metres (m)']],apply:()=>{grouped=null}},
  distu:{h:'Map distances and areas',def:store.get('units','imperial'),o:[['imperial','Miles, feet and acres'],['metric','Kilometres, metres and hectares']],apply:()=>{grouped=null}}};
// Opened from the button at the top left of Home, so it is not in the bottom bar.
const settingsView=()=>{const m=mates().find(x=>x.user_id===me);
  return'<div class="hello"><button class="icon" data-go="home" aria-label="Back to Home">‹</button><h1>Settings</h1></div>'
  +(m?`<h2 class="sec">Profile</h2><div class="grp"><button data-me="1">${face(me)}<span class="t"><b>${esc(m.name)}</b><small>Change your picture and name</small></span><span class="chev" aria-hidden="true">›</span></button><button data-go="loadout"><span class="dot">${ic('hunt')}</span><span class="t"><b>My loadout</b><small>Guns, bows, ammo, broadheads, bait, rods, reels and lures</small></span><span class="chev" aria-hidden="true">›</span></button></div>`:'')
  +Object.entries(SET).map(([k,s])=>{const v=store.get(k,s.def);
  return`<h2 class="sec">${s.h}</h2><div class="seg" role="group" aria-label="${s.h}">${s.o.map(([a,b])=>`<button data-set="${k}" data-val="${a}" aria-pressed="${a===v}">${b}</button>`).join('')}</div>${s.note?`<p class="fine">${s.note}</p>`:''}`}).join('')
  +`<h2 class="sec">Home</h2><div class="grp"><button data-hcust="1"><span class="dot">${ic('home')}</span><span class="t"><b>Customize Home</b><small>Choose the cards, their order and the Quick draw buttons</small></span><span class="chev" aria-hidden="true">›</span></button></div>`
  +`<h2 class="sec">Reminders</h2><div class="grp"><button data-go="remind"><span class="dot">${ic('cal')}</span><span class="t"><b>Reminders and notifications</b><small>${store.get('push')?'Notifications on. ':''}Seasons, trips and licences, and how far ahead</small></span><span class="chev" aria-hidden="true">›</span></button></div>`
  +(canOut?`<h2 class="sec">Check-in contacts</h2><div class="grp"><button data-contacts="1"><span class="dot">${ic('out')}</span><span class="t"><b>People to text when you head out</b><small>${contacts().length?esc(contacts().map(c=>c.n).join(', ')):'None yet. Kept on this phone only'}</small></span><span class="chev" aria-hidden="true">›</span></button></div>`:'')
  +`<h2 class="sec">Your data</h2><div class="grp"><button data-csv="1"><span class="dot">${ic('task')}</span><span class="t"><b>Export game and catches</b><small>A spreadsheet file (CSV) of the crew's log</small></span><span class="chev" aria-hidden="true">›</span></button></div>`
  +(mobile?'':'<p class="fine">On a computer: H adds game, C a catch, '+(canOut?'O heading out, ':'')+'M opens the map, / searches it, 1 to 5 switch pages.</p>')};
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
/* ---- camp: trips, each trip's page, and the calendar ---- */
// The Camp tab: trips, the crew and the leaderboard side by side, plus the calendar opened from Trips.
const PANES=[['trips','Trips'],['crew','Crew'],['board','Leaderboard']],campSeg=()=>`<div class="seg" role="group" aria-label="View">${PANES.map(([v,x])=>`<button data-cpane="${v}" aria-pressed="${campPane===v}">${x}</button>`).join('')}</div>`;
let campPane='trips',tripId=null,tripPane='gear',calYm=today().slice(0,7),calSel=today();
const MEAL=['Breakfast','Lunch','Dinner','Snacks','Drinks',''];
const dd=(a,b)=>Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/864e5);
const nightsOf=d=>d.start&&d.end?Math.max(0,dd(d.start,d.end)):0;
const of=(k,id)=>recs(k).filter(x=>x.data.trip===id);
function openTrip(id){tripId=id;tripPane='gear';if($('dlg').open)close();show('trip');$('s-trip').scrollTop=0}
const tripBtn=r=>{const d=r.data,go=d.going||[],n=of('task',r.id).filter(t=>!t.data.done).length;
  return`<button data-trip="${r.id}"><span class="dot">${ic(tripIc(d))}</span><span class="t"><b>${esc(r.title)}</b><small>${join(d.type,d.start&&span(d.start,d.end||d.start),go.length&&go.length+' going',n&&n+(n===1?' open task':' open tasks'))||'No dates yet'}</small></span><span class="chev" aria-hidden="true">›</span></button>`};
function tripsView(){const t=today(),all=recs('trip'),past=r=>(r.data.end||r.data.start||'9')<t;
  const up=all.filter(r=>!past(r)).sort((a,b)=>(a.data.start||'9').localeCompare(b.data.start||'9')),old=all.filter(past).sort((a,b)=>(b.data.start||'').localeCompare(a.data.start||''));
  const loose=['gear','food','task'].flatMap(k=>recs(k).filter(r=>!all.some(x=>x.id===r.data.trip))).sort(open1);
  return campSeg()+`<div class="top"><h1>Trips</h1><div class="row tight"><button data-cpane="cal" aria-label="Calendar" title="Calendar">${ic('cal')}</button><button class="go" data-add="trip">Add trip</button></div></div>
    ${up.length?`<div class="grp">${up.map(tripBtn).join('')}</div>`:'<p class="empty">No trips planned yet. Add one, then build its packing list, meals and tasks.</p>'}
    ${old.length?`<h2 class="sec">Past trips</h2><div class="grp">${old.map(tripBtn).join('')}</div>`:''}
    ${loose.length?`<h2 class="sec">Not on a trip</h2>${loose.map(r=>item(r,`<p>${join(F[r.kind].n,r.data.who&&nameOf(r.data.who),r.data.due&&'Due '+day(r.data.due))}</p>`)).join('')}`:''}`}
// The last trip like this one (same name, or same type and place) that had a packing or food list.
function lastTime(r){const n=s=>(s||'').trim().toLowerCase(),d=r.data;
  return recs('trip').filter(x=>x.id!==r.id&&(n(x.title)===n(r.title)||(d.type&&x.data.type===d.type&&n(d.place)&&n(x.data.place)===n(d.place)))
    &&(x.data.start||'')<=(d.start||'9')&&(of('gear',x.id).length||of('food',x.id).length)).sort((a,b)=>(b.data.start||'').localeCompare(a.data.start||''))[0]}
// Adds a list's items to a trip, skipping what's already on it. l: {gear:[{t,cat,qty}], food:[{t,meal,qty,day}]}.
async function addItems(r,l){const have=new Set(['gear','food'].flatMap(k=>of(k,r.id).map(x=>k+x.title.trim().toLowerCase())));
  const rows=[...(l.gear||[]).map(x=>['gear',x]),...(l.food||[]).map(x=>['food',x])].filter(([k,x])=>!have.has(k+x.t.trim().toLowerCase())&&have.add(k+x.t.trim().toLowerCase()))
    .map(([k,x])=>({id:uuid(),crew_id:crew,kind:k,title:x.t,data:{trip:r.id,cat:x.cat||undefined,qty:x.qty||undefined,meal:x.meal||undefined,day:x.day||undefined}}));
  await api.addMany(rows);return rows.length}
function copyLists(p,t){const shift=x=>x&&p.data.start&&t.data.start?plus(t.data.start,dd(p.data.start,x)):'';
  return addItems(t,{gear:of('gear',p.id).map(x=>({t:x.title,cat:x.data.cat,qty:x.data.qty})),food:of('food',p.id).map(x=>({t:x.title,meal:x.data.meal,qty:x.data.qty,day:shift(x.data.day)}))})}
const tools=(r,k,prev)=>`<div class="tools"><button data-sugg="${k}">${k==='gear'?'Suggest a packing list':k==='food'?'Suggest a meal plan':'Suggest prep reminders'}</button>${k==='task'?'':
  `${prev?`<button data-copy="${prev.id}">Copy from ${esc(prev.title)}${prev.data.start?' ('+prev.data.start.slice(0,4)+')':''}</button>`:''}<button data-lists="1">Saved lists</button>${of('gear',r.id).length||of('food',r.id).length?'<button data-save="1">Save for next time</button>':''}`}</div>`;
const headFor=(h,k,b,id)=>`<div class="top"><h2>${h}</h2><button class="go" data-add="${k}" data-for="${id}">${b}</button></div>`;
const whoHas=x=>x.data.who?nameOf(x.data.who):'Nobody has it yet';
/* ---- trip costs: who paid for what, and who owes whom ---- */
const money=n=>'$'+(Math.round(n*100)/100).toFixed(2);
function settle(r){const d=r.data,cs=d.costs||[],ppl=[...new Set([...(d.going||[]),...cs.map(c=>c.who)])];if(!ppl.length)return{ppl,total:0,moves:[]};
  const total=cs.reduce((a,c)=>a+c.amt,0),share=total/ppl.length,bal=Object.fromEntries(ppl.map(u=>[u,-share]));for(const c of cs)bal[c.who]+=c.amt;
  const pos=ppl.filter(u=>bal[u]>.005).map(u=>[u,bal[u]]),neg=ppl.filter(u=>bal[u]<-.005).map(u=>[u,-bal[u]]),moves=[];
  while(pos.length&&neg.length){const a=neg[0],b=pos[0],x=Math.min(a[1],b[1]);moves.push([a[0],b[0],x]);a[1]-=x;b[1]-=x;if(a[1]<.005)neg.shift();if(b[1]<.005)pos.shift()}
  return{ppl,total,share,moves}}
function costsPane(r){const d=r.data,cs=d.costs||[],st=settle(r);
  return`<div class="top"><h2>Costs</h2></div><form data-cost class="licf"><div class="row"><input name="w" required maxlength="80" placeholder="What, e.g. Gas" aria-label="What"><input name="a" required type="number" inputmode="decimal" step="0.01" min="0" placeholder="$" aria-label="Amount" style="flex:0 0 110px"></div>
    <div class="row"><select name="u" aria-label="Who paid">${mates().map(m=>`<option value="${esc(m.user_id)}"${m.user_id===me?' selected':''}>${esc(m.name)} paid</option>`).join('')}</select><button class="go" style="flex:0 0 auto">Add</button></div></form>
    ${cs.map(c=>`<div class="item"><div><b>${esc(c.what)}</b><p>${money(c.amt)}, paid by ${esc(nameOf(c.who))}</p></div><button class="bad" data-costdel="${esc(c.id)}" aria-label="Remove ${esc(c.what)}">Remove</button></div>`).join('')||'<p class="empty">Nothing yet. Add gas, groceries, the cabin, so it\'s easy to square up after.</p>'}
    ${cs.length?`<h3>Total ${money(st.total)}, ${money(st.share)} each for ${st.ppl.length} ${st.ppl.length===1?'person':'people'}</h3>${st.moves.map(([a,b,x])=>`<p class="owe">${esc(nameOf(a))} ${a===me&&nameOf(me)==='You'?'pay':'pays'} ${esc(nameOf(b))} <b>${money(x)}</b></p>`).join('')||'<p class="fine">Everyone is square.</p>'}<p class="fine">Split evenly between who's in and whoever paid.</p>`:''}`}
$('s-trip').addEventListener('submit',e=>{if(!e.target.matches('[data-cost]'))return;e.preventDefault();const f=e.target,a=+f.a.value;if(!(a>0))return toast('Enter an amount.');
  change(tripId,d=>{d.costs=[...(d.costs||[]),{id:uuid().slice(0,8),what:f.w.value.trim(),amt:Math.round(a*100)/100,who:f.u.value}]})});
/* ---- a printable trip sheet ---- */
function printTrip(){const r=recs('trip').find(x=>x.id===tripId);if(!r)return;const d=r.data,li=(a,f)=>a.length?'<ul>'+a.map(x=>`<li>${x.data.done?'☑':'☐'} ${esc(x.title)}${f(x)?' <i>('+esc(f(x))+')</i>':''}</li>`).join('')+'</ul>':'<p>None</p>';
  const el=$('print')||document.body.appendChild(Object.assign(document.createElement('div'),{id:'print'}));
  el.innerHTML=`<h1>${esc(r.title)}</h1><p>${join(d.type,d.start&&span(d.start,d.end||d.start),d.place)}</p>${Number.isFinite(d.lat)?`<p>Spot: ${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}</p>`:''}<p>Going: ${(d.going||[]).map(u=>esc(nameOf(u))).join(', ')||'Nobody yet'}</p>
    ${d.hosp||d.ems?`<h2>Emergency</h2><p>Call 911 first.</p>${d.hosp?`<p>Hospital: ${esc(d.hosp)}</p>`:''}${d.ems?`<p style="white-space:pre-line">${esc(d.ems)}</p>`:''}`:''}
    <h2>Packing</h2>${li(of('gear',r.id),x=>join(x.data.qty,x.data.who&&nameOf(x.data.who)))}<h2>Food and drinks</h2>${li(of('food',r.id),x=>join(x.data.day&&day(x.data.day),x.data.meal,x.data.who&&nameOf(x.data.who)))}
    <h2>Tasks</h2>${li(of('task',r.id),x=>join(x.data.who&&nameOf(x.data.who),x.data.due&&'due '+day(x.data.due)))}${d.notes?`<h2>Notes</h2><p style="white-space:pre-line">${esc(d.notes)}</p>`:''}<p class="fine">Printed from Tailgate, ${day(today())}</p>`;
  print()}
/* ---- offline map: the tiles around a trip's spot, kept by public/sw.js ---- */
const tileUrl=(z,x,y)=>{const t=(TILES[store.get('layer')]||TILES.Topo)[0];return t.replace('{s}','a').replace('{z}',z).replace('{x}',x).replace('{y}',y)};
async function saveOffline(b){const r=recs('trip').find(x=>x.id===tripId);if(!r||!('caches'in window))return toast('This browser can\'t keep maps offline.');
  b.disabled=true;const {done,bad,all}=await cacheTiles(tilesAround(r.data.lat,r.data.lng),p=>b.textContent=`Saving map… ${p}%`);
  store.set('off.'+r.id,Date.now());b.disabled=false;toast(bad?`Saved ${done} of ${all} map pieces. Try again with better signal for the rest.`:`Map saved for offline: about 4 km around ${r.title}, in the ${store.get('layer')||'Topo'} view.`);render(true)}
function tripView(){const r=recs('trip').find(x=>x.id===tripId);
  if(!r)return'<div class="hello"><button class="icon" data-go="camp" aria-label="Back to Camp">‹</button><h1>Trip</h1></div><p class="empty">This trip was deleted.</p>';
  const d=r.data,go=d.going||[],past=(d.end||d.start||'9')<today(),left=k=>of(k,r.id).filter(x=>!x.data.done).length,prev=lastTime(r);
  let body='';
  if(tripPane==='gear'){const g=of('gear',r.id).sort(open1),gi=c=>{const i=GEAR_GROUPS.indexOf(c);return i<0?99:i},cats=[...new Set(g.map(x=>x.data.cat||''))].sort((a,b)=>gi(a)-gi(b));
    body=headFor('Packing list','gear','Add item',r.id)+tools(r,'gear',prev)+(g.length?cats.map(c=>`<h3>${esc(c||'Other')}</h3>`+g.filter(x=>(x.data.cat||'')===c).map(x=>item(x,`<p>${join(x.data.qty,whoHas(x))}</p>`)).join('')).join('')
      :'<p class="empty">Nothing on the list yet. Suggest a packing list starts you from Tailgate\'s list for this kind of trip.</p>')}
  else if(tripPane==='food'){const f=of('food',r.id),days=[...new Set(f.map(x=>x.data.day||''))].sort((a,b)=>(a||'9').localeCompare(b||'9')),names=tripDays(r.id);
    body=headFor('Food and drinks','food','Add item',r.id)+tools(r,'food',prev)+(f.length?days.map(x=>`<h3>${x?esc(names.find(y=>y[0]===x)?.[1]||day(x)):'Any day'}</h3>`
      +f.filter(y=>(y.data.day||'')===x).sort((a,b)=>!!a.data.done-!!b.data.done||MEAL.indexOf(a.data.meal||'')-MEAL.indexOf(b.data.meal||'')).map(y=>item(y,`<p>${join(y.data.meal,y.data.qty,whoHas(y))}</p>`)).join('')).join('')
      :'<p class="empty">No food or drinks yet. Suggest a meal plan builds one from the trip\'s days and who\'s going.</p>')}
  else if(tripPane==='cost')body=costsPane(r);
  else body=headFor('Tasks','task','Add task',r.id)+tools(r,'task')+list(of('task',r.id).sort(open1).map(x=>{const late=x.data.due&&!x.data.done&&x.data.due<today();
      return item(x,`<p>${join(nameOf(x.data.who))}</p>${x.data.due?`<p class="${late?'late':''}">${late?'Overdue, was due':'Due'} ${day(x.data.due)}</p>`:''}`)}),'No tasks yet. Suggest prep reminders adds the usual ones, with due dates before the trip.');
  return`<div class="hello"><button class="icon" data-go="camp" aria-label="Back to Camp">‹</button><div><p class="lead hi">${join(d.type,d.start&&span(d.start,d.end||d.start),past&&'Past')}</p><h1>${esc(r.title)}</h1></div></div>
    ${Number.isFinite(d.lat)?'<div data-tmap></div>':'<p class="fine">No spot on the map yet. Edit the trip to set one.</p>'}
    <div class="tinfo">${addr(d.place)}${Number.isFinite(d.lat)?`<p>${dir(d)} · <button class="linkb" data-onmap="${r.id}">Show on the crew map</button></p>`:''}<p>${go.length?'In: '+go.map(u=>esc(nameOf(u))).join(', '):'Nobody is in yet'}</p>${notes(d)}${pics(d.photos)}</div>
    <div class="row">${past?'':`<button class="${go.includes(me)?'':'go'}" data-going="${r.id}">${go.includes(me)?"I'm out":"I'm in"}</button>`}<button data-edit="${r.id}">Edit trip</button></div>
    ${d.hosp||d.ems?`<div class="emerg"><b>Emergency</b>${d.hosp?`<p>Hospital: <a target="_blank" rel="noopener" href="https://maps.apple.com/?q=${encodeURIComponent(d.hosp)}">${esc(d.hosp)}</a></p>`:''}${d.ems?`<p>${esc(d.ems)}</p>`:''}<p class="fine">Call 911 first in an emergency.</p></div>`:''}
    <div class="tools"><button data-print="1">Print trip sheet</button>${Number.isFinite(d.lat)?`<button data-offline="${r.id}">${store.get('off.'+r.id)?'Map saved for offline · update':'Save map for offline'}</button>`:''}</div>
    <div class="seg tseg" role="group" aria-label="Lists">${[['gear','Packing'],['food','Food'],['task','Tasks'],['cost','Costs']].map(([v,t])=>`<button data-tpane="${v}" aria-pressed="${tripPane===v}">${t}${left(v)?` <small>${left(v)}</small>`:''}</button>`).join('')}</div>${body}`}
// The trip page's map: the trip's spot and the crew's pins around it. Built once and moved back in on each redraw.
const tm={};
function placeTripMap(){const slot=$('s-trip').querySelector('[data-tmap]'),r=recs('trip').find(x=>x.id===tripId);if(!slot||!r)return;
  tm.el??=Object.assign(document.createElement('div'),{className:'tmap'});slot.replaceWith(tm.el);
  if(!L){tm.el.innerHTML='<p class="fine">The map did not load.</p>';return}
  if(!tm.map){tm.map=L.map(tm.el,{attributionControl:false});tiles().addTo(tm.map);tm.layer=L.layerGroup().addTo(tm.map)}
  const d=r.data,at=[d.lat,d.lng];tm.layer.clearLayers();
  for(const p of db.records)if(p.crew_id===crew&&p.kind==='pin'&&Number.isFinite(p.data.lat))
    L.marker([p.data.lat,p.data.lng],{title:p.title,icon:L.divIcon({className:'',iconSize:[0,0],html:`<div class="mk ic sm t-${iconOf(p)}">${ic(iconOf(p))}</div>`})}).bindPopup(`<b>${esc(p.title)}</b><br>${esc(p.data.type||'')}`).addTo(tm.layer);
  L.marker(at,{zIndexOffset:1000,icon:L.divIcon({className:'',iconSize:[0,0],html:tag(iconOf(r),r.title)})}).addTo(tm.layer);
  if(tm.at!==r.id+at){tm.at=r.id+at;tm.map.setView(at,13)}
  setTimeout(()=>tm.map.invalidateSize(),0)}
// Suggestions for this trip, to tick and add.
function suggestDlg(r,k){const d=r.data,people=Math.max(1,(d.going||[]).length),nights=nightsOf(d),month=+(d.start||today()).slice(5,7);
  const s=suggestTrip({type:d.type,nights,month,people,place:d.place||'',start:d.start||''}),have=new Set(of(k,r.id).map(x=>x.title.trim().toLowerCase()));
  const gi=c=>{const i=GEAR_GROUPS.indexOf(c);return i<0?99:i},names=tripDays(r.id);
  const list=(k==='gear'?s.gear.sort((a,b)=>gi(a.cat)-gi(b.cat)):k==='food'?s.food:s.prep).filter(x=>!have.has(x.t.toLowerCase()));
  const grp=x=>k==='gear'?x.cat:k==='food'?(x.day?names.find(y=>y[0]===x.day)?.[1]||day(x.day):'Any day'):'';
  let last=null;
  const rows=list.map((x,i)=>{const g=grp(x),h=g!==last?(last=g,g?`<h3>${esc(g)}</h3>`:''):'';
    return h+`<label class="remember"><input type="checkbox" name="s" value="${i}" checked><span>${esc(x.t)}${k==='food'&&(x.meal||x.qty)?` <small>${esc(join(x.meal,x.qty))}</small>`:''}${x.due?` <small>by ${day(x.due)}</small>`:''}</span></label>`}).join('');
  const what=join(d.type||'This trip',nights?nights+(nights===1?' night':' nights'):'a day trip',people+(people===1?' person':' people'),new Date(2000,month-1,1).toLocaleDateString('en-CA',{month:'long'}));
  open(`<form><h1>${k==='gear'?'Packing list':k==='food'?'Meal plan':'Prep reminders'}</h1><p class="fine" style="margin:0">Built from: ${what}. Untick what you don't need.${have.size?' Things already on the list are left out.':''}</p>
    <div class="sugg">${rows||'<p class="empty">Everything Tailgate would suggest is already on the list.</p>'}</div><p class="err"></p><div class="row"><button type="button" data-x>Cancel</button>${rows?'<button class="go">Add ticked</button>':''}</div></form>`,
  f=>busy(f,async()=>{const pick=[...f.querySelectorAll('[name=s]:checked')].map(c=>list[c.value]);
    await api.addMany(pick.map(x=>({id:uuid(),crew_id:crew,kind:k,title:x.t,data:k==='gear'?{trip:r.id,cat:x.cat}:k==='food'?{trip:r.id,meal:x.meal,day:x.day||undefined,qty:x.qty||undefined}:{trip:r.id,due:x.due||undefined}})));
    close();await load()}))}
// The crew's saved lists and Tailgate's starter lists, to add to a trip.
function listsDlg(r){const saved=recs('list');
  open(`<div class="pad"><h1>Saved lists</h1><p class="fine" style="margin:0">Adds a whole list to ${esc(r.title)}. Things already on it are skipped.</p>
    ${saved.length?`<h2 class="sec">Your crew's lists</h2>${saved.map(l=>`<div class="lrow"><button data-use="${l.id}"><b>${esc(l.title)}</b><small>${esc(join(l.data.type,(l.data.gear?.length||0)+' to pack',(l.data.food?.length||0)+' food and drinks'))}</small></button><button class="bad" data-dl="${l.id}">Delete</button></div>`).join('')}`:''}
    <h2 class="sec">Tailgate's starter lists</h2>${TRIP_TYPES.filter(t=>t!=='Other').map(t=>`<div class="lrow"><button data-built="${esc(t)}"><b>${esc(t)}</b><small>${starter(t).length} to pack</small></button></div>`).join('')}
    <button data-x>Close</button></div>`);
  const dl=$('dlg');
  dl.querySelectorAll('[data-use],[data-built]').forEach(b=>b.onclick=async()=>{b.disabled=true;const l=b.dataset.use?saved.find(x=>x.id===b.dataset.use).data:{gear:starter(b.dataset.built,nightsOf(r.data)>0||undefined)};
    try{const n=await addItems(r,l);close();toast(n?`Added ${n} item${n===1?'':'s'}.`:'Everything on that list is already on this trip.');await load()}catch(e){toast(e.message);b.disabled=false}});
  dl.querySelectorAll('[data-dl]').forEach(b=>b.onclick=async()=>{if(!b.dataset.s){b.dataset.s=1;b.textContent='Delete it?';return}try{await api.del(b.dataset.dl);await load();listsDlg(r)}catch(e){toast(e.message)}})}
function saveDlg(r){const g=of('gear',r.id),f0=of('food',r.id);
  open(`<form><h1>Save for next time</h1><p class="fine" style="margin:0">Saves this trip's packing list (${g.length}) and food and drinks (${f0.length}) as a list your crew can add to any trip.</p><label>List name<input name="n" maxlength="80" required value="${esc(r.data.type?r.data.type+' trip':r.title)}"></label><p class="err"></p><div class="row"><button type="button" data-x>Cancel</button><button class="go">Save list</button></div></form>`,
  f=>busy(f,async()=>{await api.add({id:uuid(),crew_id:crew,kind:'list',title:f.n.value.trim(),data:{type:r.data.type||'',gear:g.map(x=>({t:x.title,cat:x.data.cat||'',qty:x.data.qty||''})),food:f0.map(x=>({t:x.title,meal:x.data.meal||'',qty:x.data.qty||''}))}});
    close();toast('Saved. Find it under Saved lists on any trip.');await load()}))}
// The calendar: trips, crew reminders, tasks, and the seasons and licences each person watches.
function calItems(from,to){const out=remindFor(from,to).filter(x=>x.kind!=='trip');
  for(const r of recs('trip')){const d=r.data,e=d.end||d.start;if(!d.start)continue;
    for(let x=d.start<from?from:d.start;x<=e&&x<=to;x=plus(x,1))out.push({date:x,kind:'trip',title:r.title,sub:x===d.start?'Starts':x===e?'Ends':'',id:r.id})}
  return out.sort((a,b)=>a.date.localeCompare(b.date))}
function calView(){const[y,m]=calYm.split('-').map(Number),n=new Date(y,m,0).getDate(),lead=new Date(y,m-1,1).getDay(),from=calYm+'-01',to=calYm+'-'+String(n).padStart(2,'0'),t=today();
  const items=calItems(from,to);
  const cells='<span></span>'.repeat(lead)+Array.from({length:n},(_,i)=>{const x=calYm+'-'+String(i+1).padStart(2,'0'),its=items.filter(z=>z.date===x),ks=[...new Set(its.map(z=>z.kind))];
    return`<button data-day="${x}" class="${x===t?'now ':''}${x===calSel?'sel':''}" aria-label="${day(x)}${its.length?', '+its.length+(its.length===1?' thing':' things'):''}"><span>${i+1}</span><i>${ks.slice(0,3).map(k=>`<b class="k-${k}"></b>`).join('')}</i></button>`}).join('');
  const li=x=>`<div class="item ev"><b class="kdot k-${x.kind}"></b><div><b>${esc(x.title)}</b><p>${join(day(x.date),x.kind==='event'?x.sub&&hm(x.sub):x.sub)}</p></div>${x.id?`<button ${x.kind==='trip'?`data-trip="${x.id}">Open`:`data-edit="${x.id}">Edit`}</button>`:''}</div>`;
  const next=calItems(t,plus(t,60)).filter(x=>x.kind!=='trip'||x.sub==='Starts'||x.date===t);
  return`<div class="hello"><button class="icon" data-cpane="trips" aria-label="Back to trips">‹</button><h1>Calendar</h1></div>
    <div class="calnav"><button data-cal="-1" aria-label="Previous month">‹</button><b>${new Date(y,m-1,1).toLocaleDateString('en-CA',{month:'long',year:'numeric'})}</b><button data-cal="1" aria-label="Next month">›</button></div>
    <div class="cal">${['S','M','T','W','T','F','S'].map(x=>`<span class="dow">${x}</span>`).join('')}${cells}</div>
    <p class="fine legend"><b class="k-trip"></b>Trips <b class="k-event"></b>Reminders <b class="k-task"></b>Tasks <b class="k-season"></b>Seasons <b class="k-licence"></b>Licences</p>
    <div class="top"><h2>${day(calSel)}</h2><button class="go" data-add="event" data-date="${calSel}">Add reminder</button></div>
    ${items.filter(x=>x.date===calSel).map(li).join('')||(calSel.slice(0,7)===calYm?'<p class="empty">Nothing on this day.</p>':calItems(calSel,calSel).map(li).join('')||'<p class="empty">Nothing on this day.</p>')}
    <h2 class="sec">Next 60 days</h2>${next.map(li).join('')||'<p class="empty">Nothing coming up.</p>'}
    <p class="fine">Seasons shown are for ${join(zoneOf('hunt')&&'WMU '+zoneOf('hunt'),zoneOf('fish')&&'FMZ '+zoneOf('fish'))||'your zones, once you pick them under Hunt and Fish'}. Pick which seasons, your licences and how far ahead in Settings, Reminders.</p>`}

/* ---- the crew, in the Camp tab: who is out, members, what they're up to, the season, records, leaderboard ---- */
const yr=String(new Date().getFullYear());
const ofYear=(r,y=yr)=>(r.data.date||r.data.start||'').startsWith(y);
const harvested=r=>r.kind==='hunt'&&r.data.result==='Harvested',animals=r=>harvested(r)?parseInt(r.data.count)||1:0;
const myYear=(u,k)=>recs(k).filter(r=>r.created_by===u&&ofYear(r));
const attended=u=>recs('trip').filter(r=>(r.data.going||[]).includes(u)&&ofYear(r)&&(r.data.start||'9')<=today());
const species=u=>new Set([...myYear(u,'fish'),...myYear(u,'hunt').filter(harvested)].map(r=>r.title.trim().toLowerCase())).size;
// The biggest of some hunts or catches: by weight, then length, then antler points.
const big=a=>a.reduce((b,r)=>!b||(r.data.kg||0)-(b.data.kg||0)||(r.data.len_cm||0)-(b.data.len_cm||0)||(+r.data.points||0)-(+b.data.points||0)>0?r:b,null);
const sz=r=>r?(r.data.kg||0)*1e4+(r.data.len_cm||0)+(+r.data.points||0)/1e3+1e-9:0;
// Leaderboard, this year: [title, person => [score, what to show]]. Bigger is better.
const BOARD=[
  ['Biggest fish',u=>{const r=big(myYear(u,'fish'));return[sz(r),r&&join(r.title,size(r.data))]}],
  ['Most fish caught',u=>{const n=myYear(u,'fish').length;return[n,n]}],
  ['Biggest harvest',u=>{const r=big(myYear(u,'hunt').filter(harvested));return[sz(r),r&&join(r.title,size(r.data))]}],
  ['Most trips attended',u=>{const n=attended(u).length;return[n,n]}],
  ['Most camping nights',u=>{const n=attended(u).reduce((a,r)=>a+nightsOf(r.data),0);return[n,n]}],
  ['Most species caught',u=>{const n=species(u);return[n,n]}],
  ['Best overall season',u=>{const n=myYear(u,'fish').length+3*myYear(u,'hunt').reduce((a,r)=>a+animals(r),0)+2*attended(u).length+2*species(u);return[n,n+' pts']}]];
const board=()=>BOARD.map(([h,f])=>{const rows=mates().map(m=>[m.user_id,...f(m.user_id)]).sort((a,b)=>b[1]-a[1]);
  return`<h2 class="sec">${h} in ${yr}</h2>${rows.map(([u,v,t])=>`<div class="item rank"><span>${v>0?rows.filter(x=>x[1]>v).length+1:''}</span>${face(u)}<div><button class="who" data-prof="${esc(u)}">${esc(nameOf(u))}${u===me?' (you)':''}</button></div><b>${v>0?t:'–'}</b></div>`).join('')}`}).join('')
  +'<p class="fine">Best overall season: 1 point a fish, 3 an animal harvested, 2 a trip attended and 2 a species. Trips and nights count once a trip has started.</p>';
const VERB={hunt:'logged',fish:'caught',pin:'pinned',trip:'planned'};
const acts=()=>db.records.filter(x=>x.crew_id===crew&&VERB[x.kind]).sort((a,b)=>(b.updated_at||'').localeCompare(a.updated_at||''));
function crewRecords(){const H=recs('hunt').filter(harvested),Fi=recs('fish'),by=r=>`${esc(nameOf(r.created_by))}, ${day(r.data.date)}`;
  const buck=H.filter(r=>sp(r)==='white-tailed deer'&&+r.data.points>0).sort((a,b)=>(+b.data.points-+a.data.points)||((b.data.kg||0)-(a.data.kg||0)))[0];
  const first=H.filter(r=>ofYear(r)).sort((a,b)=>(a.data.date+(a.data.time||'')).localeCompare(b.data.date+(b.data.time||'')))[0];
  const yrs={};for(const r of[...H,...Fi]){const y=(r.data.date||'').slice(0,4);if(y)yrs[y]=(yrs[y]||0)+(r.kind==='hunt'?animals(r):1)}
  const best=Object.entries(yrs).sort((a,b)=>b[1]-a[1])[0],total=H.reduce((a,r)=>a+animals(r),0);
  const tiles=[['Biggest buck',buck?esc(size(buck.data)):'–',buck?by(buck):'No bucks with antler points yet'],[`First harvest of ${yr}`,first?esc(first.title):'–',first?by(first):'Nothing harvested yet this year'],
    ['Most successful season',best?best[0]:'–',best?`${best[1]} harvested and caught`:'Nothing logged yet'],['Animals harvested',total,'All time']];
  const all=[...H,...Fi],spc=[...new Set(all.map(r=>r.title.trim()))].map(n=>big(all.filter(x=>x.title.trim()===n))).filter(r=>r&&(r.data.kg||r.data.len_cm||+r.data.points)).sort((a,b)=>a.title.localeCompare(b.title));
  return`<h2 class="sec">Crew records</h2><div class="stats rec">${tiles.map(([h,v,s])=>`<div><small>${h}</small><b>${v}</b>${s}</div>`).join('')}</div>
    <h2 class="sec">Records by species</h2>${spc.map(r=>`<div class="item"><div><b>${esc(r.title)}</b><p>${esc(size(r.data))}, ${by(r)}</p></div></div>`).join('')||'<p class="empty">Add weights or lengths to game and catches to see records here.</p>'}`}
function crewView(){const c=db.crews.find(x=>x.id===crew);if(!c)return'';const own=c.owner===me,on=new Set(shown().map(l=>l.user_id)),t=today();
  const ms=mates().sort((a,b)=>(b.user_id===me)-(a.user_id===me)||a.name.localeCompare(b.name));
  const last=u=>{const r=acts().find(x=>x.created_by===u);return r&&`${VERB[r.kind][0].toUpperCase()+VERB[r.kind].slice(1)} ${r.title}, ${ago(r.updated_at)}`};
  const top=campSeg()+`<div class="hello"><div><p class="lead hi">${ms.length} ${ms.length===1?'person':'people'}</p><h1>${esc(c.name)}</h1></div></div>`;
  if(campPane==='board')return top+board();
  const trips=recs('trip').filter(r=>(r.data.end||r.data.start||'')>=t).sort((a,b)=>(a.data.start||'9').localeCompare(b.data.start||'9')).slice(0,3);
  return top+`${outNow()}<h2 class="sec">Members</h2><div class="grp">${ms.map(m=>`<button data-prof="${esc(m.user_id)}">${face(m.user_id)}<span class="t"><b>${esc(m.name)}${m.user_id===me&&m.name!=='You'?' (you)':''}</b><small>${join(m.user_id===c.owner&&'Runs this crew',on.has(m.user_id)&&'Sharing location now',last(m.user_id))||'Crew member'}</small></span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>
    <h2 class="sec">What the crew is up to</h2>${trips.length?`<div class="grp">${trips.map(tripBtn).join('')}</div>`:''}
    ${acts().slice(0,6).map(r=>`<div class="item act">${face(r.created_by)}<div><b>${esc(nameOf(r.created_by))} ${VERB[r.kind]} ${esc(r.title)}</b><p>${join(r.data.result,size(r.data),r.data.spot,ago(r.updated_at))}</p></div></div>`).join('')||(trips.length?'':'<p class="empty">Nothing yet. Log a hunt or catch, or plan a trip.</p>')}
    ${seasonSoFar()}
    ${crewRecords()}
    <h2 class="sec">Manage</h2>${db.crews.length>1?`<label>Switch crew<select id="sw">${db.crews.map(x=>`<option value="${esc(x.id)}"${x.id===crew?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`:''}
    <div class="manage"><b>Invite code: ${esc(c.code)}</b><p class="fine" style="margin:2px 0 8px">Anyone with this code can join and see everything shared with the crew, so send it only to people you trust.</p><button class="go" data-act="inv">Copy invite</button></div>
    ${own&&ms.length>1?`<h3>Remove someone</h3>${ms.filter(m=>m.user_id!==me).map(m=>`<div class="item"><div><b>${esc(m.name)}</b></div><button class="bad" data-kick="${esc(m.user_id)}">Remove</button></div>`).join('')}`:''}
    <div class="row"><button data-act="ed">${own?'Edit crew':'Edit my name in this crew'}</button><button data-act="more">Join or start another crew</button></div>
    <button class="bad" data-act="bye">${own?'Delete this crew':'Leave this crew'}</button>${DEMO?'':'<button data-act="out">Sign out</button>'}`}
async function crewAct(b){const c=db.crews.find(x=>x.id===crew),own=c?.owner===me,a=b.dataset.act,k=b.dataset.kick;if(!c)return;
  const sure=async(t,fn)=>{if(!b.dataset.s){b.dataset.s=1;b.textContent=t;return}b.disabled=true;try{await fn();await load()}catch(e){toast(e.message);b.disabled=false}};
  if(k)return sure('Remove them?',()=>api.kick(c.id,k));
  if(a==='inv'){const t=`Join ${c.name} on Tailgate: ${location.origin+location.pathname}\nAdd it to your Home Screen, sign up, then use code ${c.code}`;try{await navigator.clipboard.writeText(t);b.textContent='Copied'}catch{toast('Could not copy. The code is '+c.code)}return}
  if(a==='ed')return open(`<form><h1>${own?'Edit crew':'Edit my name'}</h1>${own?`<label>Crew name<input name="c" maxlength="60" required value="${esc(c.name)}"></label>`:''}<label>Your name in this crew<input name="n" maxlength="40" required value="${esc(mates().find(m=>m.user_id===me)?.name)}"></label><p class="err"></p><div class="row"><button type="button" data-x>Cancel</button><button class="go">Save</button></div></form>`,
    f=>busy(f,async()=>{await api.rename(c.id,f.c?.value??c.name,f.n.value);close();await load()}));
  if(a==='more')return DEMO?toast('Crews need the database connected. This is the demo.'):gate();
  if(a==='bye')return sure(own?'Delete everything in it for everyone?':'Sure you want to leave?',async()=>{if(share?.crew===c.id){share=null;store.set('share',null);release();if(sending)await sending}await(own?api.drop:api.leave)(c.id);tab='home';campPane='trips'});
  if(a==='out')return signOut()}
function profile(u){const mineK=k=>recs(k).filter(r=>r.created_by===u),recent=[...mineK('hunt'),...mineK('fish')].sort(byWhen).slice(0,5);
  const stats=[['Animals harvested',myYear(u,'hunt').reduce((a,r)=>a+animals(r),0)],['Fish caught',myYear(u,'fish').length],['Trips',attended(u).length],['Species',species(u)]];
  const all=[...mineK('hunt').filter(harvested),...mineK('fish')],prs=[...new Set(all.map(r=>r.title.trim()))].map(n=>big(all.filter(x=>x.title.trim()===n))).filter(r=>r&&(r.data.kg||r.data.len_cm||+r.data.points)).sort((a,b)=>a.title.localeCompare(b.title));
  open(`<div class="pad"><div class="hello"><button class="icon" data-x aria-label="Close">‹</button>${face(u,'dot mid')}<div><h1 class="hi">${esc(nameOf(u))}${u===me?' (you)':''}</h1><p class="fine" style="margin:0">${u===db.crews.find(x=>x.id===crew)?.owner?'Runs this crew':'Crew member'}</p></div></div>
    <div><h2 class="sec">${yr} so far</h2><div class="stats">${stats.map(([h,n])=>`<div><b>${n}</b>${h}</div>`).join('')}</div></div>
    <div><h2 class="sec">Personal records</h2>${prs.map(r=>`<div class="item"><div><b>${esc(r.title)}</b><p>${esc(size(r.data))}, ${day(r.data.date)}</p></div></div>`).join('')||'<p class="empty">Add weights or lengths to game and catches to see records here.</p>'}</div>
    <div><h2 class="sec">Latest</h2>${recent.map(r=>`<div class="item"><div><b>${esc(r.title)}</b><p>${join(day(r.data.date),r.data.result,size(r.data),r.data.spot)}</p>${pics(r.data.photos)}</div></div>`).join('')||'<p class="empty">Nothing logged yet.</p>'}</div>
    ${u===me?'<button class="go" id="myEdit">Edit profile</button>':''}<button data-x>Close</button></div>`);
  if($('myEdit'))$('myEdit').onclick=editProfile;fillPics($('dlg'))}

/* ---- reminders and phone notifications ---- */
const LEADS=[[0,'On the day'],[1,'1 day before'],[3,'3 days before'],[7,'1 week before'],[14,'2 weeks before'],[30,'1 month before']];
const LK=[['season','Seasons opening and closing'],['trip','Trips'],['event','Crew reminders'],['task','Tasks due'],['licence','Licence renewals']];
const LICS=['Outdoors Card','Fishing licence','Small game licence','Deer licence','Moose licence','Bear licence','Turkey licence','Pleasure Craft Operator Card','Other'];
const canPush=()=>!DEMO&&!!cfg.vapid&&'serviceWorker'in navigator&&'PushManager'in window&&location.protocol==='https:';
const prefsOut=()=>({...rprefs(),zones:{hunt:zoneOf('hunt'),fish:zoneOf('fish')}});
const b64=s=>{const r=atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0))};
async function pushOn(){
  if(phone&&!navigator.standalone)throw new Error('On iPhone, notifications only work in Tailgate opened from its Home Screen icon.');
  if(await Notification.requestPermission()!=='granted')throw new Error(phone?'Notifications are off for Tailgate. Turn them on in iPhone Settings > Notifications > Tailgate.':'Notifications are blocked for this site. Allow them in your browser settings.');
  const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(cfg.vapid)});
  await call('/rest/v1/push_subs?on_conflict=endpoint',{method:'POST',body:{endpoint:sub.endpoint,sub:sub.toJSON(),prefs:prefsOut()},prefer:'resolution=merge-duplicates'});store.set('push',sub.endpoint)}
async function pushOff(){const sub=await(await navigator.serviceWorker?.ready)?.pushManager.getSubscription().catch(()=>null),ep=sub?.endpoint||store.get('push');
  if(ep&&session)await call('/rest/v1/push_subs?endpoint=eq.'+encodeURIComponent(ep),{method:'DELETE'}).catch(()=>{});await sub?.unsubscribe().catch(()=>{});store.set('push',null)}
// Reminder choices go to the server with the notification sign-up, so the morning job knows what to send.
let syncT;const syncPush=()=>{clearTimeout(syncT);syncT=setTimeout(()=>{const ep=store.get('push');if(ep&&session)call('/rest/v1/push_subs?endpoint=eq.'+encodeURIComponent(ep),{method:'PATCH',body:{prefs:prefsOut(),updated_at:new Date().toISOString()}}).catch(()=>{})},800)};
async function pushToggle(b){b.disabled=true;try{if(store.get('push')){await pushOff();toast('Notifications are off on this phone.')}else{await pushOn();toast("Notifications are on. They come in the morning, when a reminder is due.")}}catch(e){toast(e.message)}render(true)}
// Your loadout: the gear you hunt and fish with. Kept on your own map (a crew of one), so only you see it and it follows you to every crew.
// Each item is a 'gear' record there with data.lo set to its kind. Hunt and catch forms suggest these.
const LO=[['gun','Guns','e.g. Remington 700','Calibre or gauge, scope'],['bow','Bows','e.g. Hoyt RX-7','Draw weight and length'],
  ['ammo','Ammunition','e.g. Federal Fusion .308 Win','Bullet weight, load'],['head','Broadheads and arrowheads','e.g. G5 Montec','Grain, fixed or mechanical'],
  ['bait','Bait','e.g. Emerald shiners','Live, cut, scent'],['rod','Rods','e.g. Ugly Stik GX2','Length, power, action'],
  ['reel','Reels','e.g. Shimano Stradic 2500','Line and test'],['lure','Lures','e.g. Williams Wabler spoon','Size, colour']];
const loItems=k=>db.solo?db.records.filter(r=>r.crew_id===db.solo&&r.kind==='gear'&&r.data.lo&&(!k||k.includes(r.data.lo))):[];
function loadoutView(){const all=loItems();
  return`<div class="hello"><button class="icon" data-go="settings" aria-label="Back to Settings">‹</button><div><p class="lead hi">Only you see this</p><h1>My loadout</h1></div></div>
    <p class="fine" style="margin:0 0 4px">Add the gear you use. When you log game or a catch, your ammo, broadheads, rods, reels, lures and bait come up as choices.</p>`
  +LO.map(([k,n])=>{const l=all.filter(r=>r.data.lo===k).sort((a,b)=>a.title.localeCompare(b.title));
    return`<div class="top lohead"><h2 class="sec">${n}</h2><button data-lo-add="${k}">Add</button></div>${l.map(r=>`<div class="item"><div><b>${esc(r.title)}</b>${r.data.det?`<p>${esc(r.data.det)}</p>`:''}${r.data.notes?`<p>${esc(r.data.notes)}</p>`:''}</div><button data-lo-ed="${r.id}">Edit</button></div>`).join('')||'<p class="empty" style="margin:0 0 4px">None yet.</p>'}`}).join('')}
// A loadout item: a box for each detail (type, make, model and so on), each with a list to pick from or room to type.
// Later boxes narrow to what was picked before them; the name is made from the make and model unless you give your own.
function editLo(k,id){const r=id&&db.records.find(x=>x.id===id),kind=r?r.data.lo:k,[,n]=LO.find(x=>x[0]===kind),G=GEAR[kind],f0=r?.data.f||{},one=n.replace(/s$/,'').replace(/^Broadheads and arrowheads$/,'broadhead or arrowhead').replace(/^Ammunition$/,'ammunition');
  const auto=r&&r.data.f&&G.title(r.data.f)===r.title,old=r&&!r.data.f&&r.data.det;
  open(`<form><h1>${r?'Edit':'Add'} ${esc(one.toLowerCase())}</h1>
    ${G.f.map(([key,lab])=>`<label>${esc(lab)}<input name="g_${key}" maxlength="80" autocomplete="off" placeholder="Pick or type" value="${esc(f0[key]||'')}"></label><div class="sug spk" hidden></div>`).join('')}
    <label>Name in your list<input name="title" maxlength="120" value="${esc(r&&!auto?r.title:'')}" placeholder="Made from the make and model"></label>
    ${old?`<p class="fine" style="margin:-6px 0 8px">Noted before: ${esc(r.data.det)}</p>`:''}
    <label>Notes<textarea name="notes" rows="3" maxlength="2000">${esc(r?.data.notes||'')}</textarea></label>
    <p class="err"></p><div class="row">${r?'<button type="button" class="bad" id="loDel">Delete</button>':''}<button type="button" data-x>Cancel</button><button class="go">Save</button></div></form>`,
  f=>busy(f,async()=>{const v=vals(),t=f.title.value.trim()||G.title(v)||'';if(!t)throw new Error('Pick or type at least one detail, or give it a name.');
    const filled=Object.values(v).some(Boolean),data={lo:kind,f:v,det:filled?G.det(v):(r?.data.det||''),notes:f.notes.value.trim()};
    if(r)await api.edit(r.id,{title:t,data:{...r.data,...data}});else{const c=db.solo||await api.myMap();await api.add({id:uuid(),crew_id:c,kind:'gear',title:t,data})}
    close();await load()}));
  const fm=$('dlg').querySelector('form'),vals=()=>Object.fromEntries(G.f.map(([key])=>[key,fm.elements['g_'+key].value.trim()]));
  // what you already own comes first: the calibres of your guns head the ammo list
  const own={cal:[...new Set(loItems(['gun']).map(x=>x.data.f?.cal).filter(Boolean))]};
  for(const[key,,opt]of G.f){const i=fm.elements['g_'+key];pickList(i,i.closest('label').nextElementSibling,()=>typeof opt==='function'?opt(vals(),own):opt)}
  const x=$('loDel');if(x)x.onclick=async()=>{if(!x.dataset.s){x.dataset.s=1;x.textContent='Tap again to delete';return}x.disabled=true;try{await api.del(r.id);close();await load()}catch(e){x.disabled=false;toast(e.message)}}}
function remindView(){const p=rprefs(),on=!!store.get('push'),zs=['hunt','fish'].filter(k=>zoneOf(k));
  const names=k=>[...new Set(S[k].species(zoneOf(k),+today().slice(0,4)).filter(x=>!x.split&&x.w.some(w=>!w.all)).map(x=>x.n))];
  return`<div class="hello"><button class="icon" data-go="settings" aria-label="Back to Settings">‹</button><h1>Reminders</h1></div>
    <h2 class="sec">Phone notifications</h2>${DEMO?'<p class="fine">Notifications need the database connected. This is the demo.</p>':!canPush()?'<p class="fine">This browser can\'t show notifications. On iPhone, open Tailgate from its Home Screen icon (iOS 16.4 or later).</p>'
      :`<button class="${on?'':'go'}" data-push="1">${on?'Turn off notifications on this phone':'Turn on notifications'}</button><p class="fine">${on?'On. Reminders arrive in the morning on the day you picked below.':'Reminders always show on Home and in the Camp calendar. Turn this on to get them on your lock screen too.'}</p>`}
    <h2 class="sec">How far ahead</h2>${LK.map(([k,t])=>`<label>${t}<select data-lead="${k}">${LEADS.map(([n,l])=>`<option value="${n}"${+p.lead[k]===n?' selected':''}>${l}</option>`).join('')}</select></label>`).join('')}
    <h2 class="sec">Seasons to watch</h2>${zs.length?zs.map(k=>`<h3>${S[k].short} ${zoneOf(k)}</h3><div class="chips">${names(k).map(n=>`<label class="chip"><input type="checkbox" data-watch="${esc(n)}"${watching(n,p.watch)?' checked':''}>${esc(n)}</label>`).join('')}</div>`).join('')
      :'<p class="fine">Pick your zones under Hunt and Fish, in Seasons, to get reminders when seasons open and close there.</p>'}
    <p class="fine">Season dates come from the Ontario summaries, copied December 17, 2026. They're a guide: the official summaries are what count.</p>
    <h2 class="sec">Licences</h2>${p.licences.map((l,i)=>`<div class="item"><div><b>${esc(l.name)}</b><p>Expires ${day(l.date)}</p></div><button class="bad" data-licdel="${i}">Remove</button></div>`).join('')||'<p class="empty">No licences added.</p>'}
    <form data-lic class="licf"><div class="row"><select name="n" aria-label="Licence">${LICS.map(x=>`<option>${x}</option>`).join('')}</select><input name="d" type="date" required aria-label="Expiry date"></div><button>Add licence</button></form>
    <p class="fine">Use the expiry date printed on yours. Outdoors Cards last 3 calendar years, and renewal opens in December of the year they run out. A 1-year fishing licence ends December 31 of the year on it; a 3-year one ends with the card.</p>`}
const savePrefs=p=>{store.set('remind',p);syncPush();render(true)};
$('s-remind').onchange=e=>{const t=e.target,p=store.get('remind',{});
  if(t.dataset.lead){p.lead={...p.lead,[t.dataset.lead]:+t.value};savePrefs(p)}
  else if(t.dataset.watch!=null){p.watch=[...$('s-remind').querySelectorAll('[data-watch]:checked')].map(c=>c.dataset.watch);savePrefs(p)}};
$('s-remind').onsubmit=e=>{e.preventDefault();const f=e.target,p=store.get('remind',{});p.licences=[...(p.licences||[]),{name:f.n.value,date:f.d.value}].sort((a,b)=>a.date.localeCompare(b.date));savePrefs(p)};
$('s-camp').onchange=e=>{if(e.target.id==='sw'){crew=e.target.value;store.set('crew',crew);render(true)}};

/* ---- the guide: today's read on the Hunt and Fish tabs, and the species notes ---- */
// Today's conditions where you are (or last looked), in the shape lib/guide.js reads.
function guideCond(){const w=wx;if(!w)return null;const p=spotNow(),now=new Date(),s=sun(p.lat,p.lng,now),so=solunar(p.lat,p.lng,now);if(!s)return null;
  return{now,month:now.getMonth()+1,day:now.getDate(),temp:w.temp,windkm:w.windkm,gust:w.gust,wind:w.wind,trend:w.trend,pres:w.pres,code:w.code,pop:w.pop,rise:s.rise,set:s.set,major:so.major,minor:so.minor,moon:moon(now)}}
const kindKeys=k=>Object.keys(SPECIES).filter(x=>SPECIES[x].kind===k);
// The species shown: your last pick, else the one you log most, else deer or walleye.
function gSpecies(k){const keys=kindKeys(k),saved=store.get('gsp.'+k);if(keys.includes(saved))return saved;
  const n={};for(const r of recs(k))if(r.created_by===me)for(const x of keys)if(SPECIES[x].match.test(r.title))n[x]=(n[x]||0)+1;
  return Object.entries(n).sort((a,b)=>b[1]-a[1])[0]?.[0]||(k==='hunt'?'deer':'walleye')}
const gSpan=([a,b])=>`${clock(a)} to ${clock(b)}`;
function todayRead(k){const key=gSpecies(k),S=SPECIES[key],c=guideCond();getWx();
  const chips=`<div class="gchips" role="group" aria-label="Species">${kindKeys(k).map(x=>`<button type="button" data-gsp="${x}" data-gk="${k}" aria-pressed="${x===key}">${esc(SPECIES[x].n)}</button>`).join('')}</div>`;
  if(!c)return`<h2 class="sec">Today's read</h2>${chips}<div class="gread"><p class="fine" style="margin:0">Getting today's weather…</p></div>`;
  const own=ownLogs(key),pat=patterns(own),r=read(key,c,todayFits(pat,c)),mine=likeToday(own,c);
  return`<h2 class="sec">Today's read</h2>${chips}<div class="gread"><div class="ghead"><span class="glevel g-${r.level.toLowerCase()}">${r.level}</span><span><b>${esc(S.n)}</b><small>${esc(S.sum)}</small></span></div>
    ${r.windows.length?`<p class="gwin">${ic('cal')}<span><b>Best times left today</b>${r.windows.map(gSpan).join(', ')}</span></p>`:''}
    <ul class="ghints">${r.hints.map(h=>`<li>${esc(h)}</li>`).join('')}</ul>
    ${mine.length?`<div class="gmine"><b>Like your past days</b>${mine.map(x=>{const d=x.data;return`<p>${esc(day(d.date))}${d.spot?' at '+esc(d.spot):''}: ${esc(join(d.result,d.wind&&d.wind+(d.windkm?' '+d.windkm+' km/h':''),d.temp!=null&&d.temp!==''?d.temp+'°':'',d.ptrend&&d.ptrend+' pressure'))}</p>`}).join('')}</div>`:''}
    ${patHtml(pat,S,false)}<button type="button" class="linkb" data-guide="${key}">Read the ${esc(lcName(S.n))} guide</button></div>`}
// Your own logs for a species (never the crew's), and what your good days had in common.
const ownLogs=key=>{const S=SPECIES[key];return recs(S.kind).filter(x=>x.created_by===me&&S.match.test(x.title))};
function patHtml(p,S,full){const fish=S.kind==='fish',unit=n=>fish?(n===1?'catch':'catches'):(n===1?'good day':'good days');
  if(p.need)return`<p class="gpatneed">${full?'':'<b>Your patterns</b> '}Log ${p.need} more ${esc(lcName(S.n))} ${fish?unit(p.need):p.need===1?'day with game seen':'days with game seen'} and this shows what your best days had in common: wind, pressure, time of day and more.</p>`;
  const rows=p.rows.length?`<dl class="gpat">${p.rows.map(x=>`<div><dt>${esc(x.label)}</dt><dd>${esc(x.v)}<small>${x.n} of ${x.of} ${unit(x.of)}${x.empty?`, and ${x.empty} day${x.empty>1?'s':''} with nothing seen`:''}</small></dd></div>`).join('')}</dl>`:`<p class="fine">No clear pattern yet: your ${p.good} ${unit(p.good)} are all different. Keep logging.</p>`;
  return full?rows:`<details class="gpatd"><summary>Your patterns from ${p.good} ${unit(p.good)}</summary>${rows}</details>`}
function openGuide(key){const S=SPECIES[key];
  open(`<form><div class="gchips" role="group" aria-label="Species">${kindKeys(S.kind).map(x=>`<button type="button" data-gopen="${x}" aria-pressed="${x===key}">${esc(SPECIES[x].n)}</button>`).join('')}</div>
    <h1>${esc(S.n)}</h1><p class="lead" style="margin:0 0 6px">${esc(S.sum)}</p><h2 class="sec">Your patterns</h2>${patHtml(patterns(ownLogs(key)),S,true)}<p class="fine" style="margin-top:6px">From your own logs only, not your crew's.</p>${S.guide.map(([h,t])=>`<h2 class="sec">${esc(h)}</h2><p class="gtext">${esc(t)}</p>`).join('')}
    <p class="fine">General notes for Ontario. Always check the regulations for your zone.</p><div class="row"><button type="button" data-x>Close</button></div></form>`,()=>{});
  {const g=$('dlg').querySelector('.gchips'),on=g.querySelector('[aria-pressed=true]');g.scrollLeft=on.offsetLeft-(g.clientWidth-on.offsetWidth)/2}
  $('dlg').querySelector('.gchips').onclick=e=>{const b=e.target.closest('[data-gopen]');if(b){openGuide(b.dataset.gopen);$('dlg').scrollTop=0}}}
const V={
  home:homeView,settings:settingsView,remind:remindView,loadout:loadoutView,trip:tripView,
  hunt:()=>todayRead('hunt')+tabs('hunt')+(sub.hunt==='log'?head('Game log','hunt','Add game')+list(log('hunt'),'No game logged yet. Add what you saw, where, and the wind.'):seasonPage('hunt')),
  fish:()=>todayRead('fish')+tabs('fish')+(sub.fish==='log'?head('Catches','fish','Add catch')+list(log('fish'),'No catches logged yet.'):seasonPage('fish')),
  camp:()=>campPane==='cal'?calView():campPane==='trips'?tripsView():crewView()};
for(const k in V)$('s-'+k).onclick=e=>{const b=e.target.closest('button');if(!b)return;const D=b.dataset,{add,edit:ed,done,going,sub:sv,zone,find,change:cz,go,set,val}=D;
  if(set){store.set(set,val);SET[set].apply(val);return render(true)}
  if(D.wxv){store.set('wxv',D.wxv);const f=b.closest('.wxf');if(f&&wx)f.outerHTML=forecast(wx);return}
  if(D.jump){const sec=$('s-home'),el=[...sec.querySelectorAll(`[data-j="${D.jump}"]`)].sort((a,c)=>getComputedStyle(a).order-getComputedStyle(c).order)[0],bar=sec.querySelector('.jump');if(el)sec.scrollTo({top:sec.scrollTop+el.getBoundingClientRect().top-sec.getBoundingClientRect().top-bar.offsetHeight-4,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return}
  if(D.here){const w=b.closest('.usehere');if(D.here==='ask'){w.classList.add('ask');w.innerHTML=`<small>Use my location?</small><button type="button" data-here="no">No</button><button type="button" class="go" data-here="yes">Yes</button>`;return}
    if(D.here==='no'){w.classList.remove('ask');w.innerHTML=`<button type="button" data-here="ask">${ic('me')}Use my location</button>`;return}
    w.innerHTML='<small>Finding you…</small>';return roughFix().then(()=>{wx=null;render(true)},e=>{toast(gpsErr(e));render(true)})}
  if(D.hcust)return homeEdit();if(D.qspots){show('map');return spotsOpen()}
  if(D.contacts)return editContacts();
  if(D.gsp){store.set('gsp.'+D.gk,D.gsp);return render(true)}
  if(D.guide)return openGuide(D.guide);
  if(D.csv)return exportCsv();
  if(D.loAdd)return editLo(D.loAdd);if(D.loEd)return editLo(null,D.loEd);
  if(D.prof)return profile(D.prof);if(D.me)return editProfile();
  if(D.trip)return openTrip(D.trip);
  if(add==='out')return canOut&&headOut();
  if(D.back){b.disabled=true;return change(D.back,d=>{d.back=new Date().toISOString()}).then(()=>toast('Welcome back. The crew can see you\'re in.'))}
  if(D.outmap||D.pinat){const x=db.records.find(y=>y.id===(D.outmap||D.pinat));show('map');if(x&&map)map.setView([x.data.lat,x.data.lng],15);return}
  if(D.costdel){const tr2=recs('trip').find(x=>x.id===tripId);return tr2&&change(tr2.id,d=>{d.costs=(d.costs||[]).filter(c=>c.id!==D.costdel)})}
  if(D.print)return printTrip();if(D.offline)return saveOffline(b);
  if(D.calgo){campPane='cal';calSel=D.calgo;calYm=D.calgo.slice(0,7);return show('camp')}
  if(go&&b.getAttribute('aria-label')?.startsWith('Back')&&hBackTo('#'+go))return;
  if(go){if(S[go]){sub[go]='all';picking[go]=!!D.pick;delete here[go]}if(go==='camp')campPane='trips';show(go);$('s-'+go).scrollTop=0;return}
  if(D.tpane){tripPane=D.tpane;return render(true)}
  if(D.cpane){if(b.getAttribute('aria-label')?.startsWith('Back')&&hBackTo('#camp'))return;campPane=D.cpane;tab='camp';render(true);$('s-camp').scrollTop=0;hPush();return}
  if(D.cal){const[y,m]=calYm.split('-').map(Number),x=new Date(y,m-1+ +D.cal,1);calYm=x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0');calSel=calYm+'-01';return render(true)}
  if(D.day){calSel=D.day;return render(true)}
  if(D.act||D.kick)return crewAct(b);
  if(D.onmap){const r=recs('trip').find(x=>x.id===D.onmap);show('map');if(r&&map)map.setView([r.data.lat,r.data.lng],15);return}
  if(D.push)return pushToggle(b);
  if(D.licdel!=null){const p=store.get('remind',{});p.licences=(p.licences||[]).filter((_,i)=>i!==+D.licdel);return savePrefs(p)}
  const tr=recs('trip').find(x=>x.id===tripId);
  if(D.sugg&&tr)return suggestDlg(tr,D.sugg);if(D.lists&&tr)return listsDlg(tr);if(D.save&&tr)return saveDlg(tr);
  if(D.copy&&tr){const p=recs('trip').find(x=>x.id===D.copy);if(!p)return;b.disabled=true;
    return copyLists(p,tr).then(n=>{toast(n?`Copied ${n} item${n===1?'':'s'} from ${p.title}.`:'Everything from last time is already here.');return load()}).catch(x=>{toast(x.message);b.disabled=false})}
  if(sv){sub[k]=sv;picking[k]=true;delete here[k];render(true);$('s-'+k).scrollTop=0;return}if(cz){picking[k]=true;delete here[k];render(true);$('s-'+k).scrollTop=0;return}if(zone){sub[k]='all';return choose(k,zone)}if(find)return findZone(k);
  if(add)edit(add,null,{...(D.for&&{trip:D.for}),...(D.date&&{date:D.date})});else if(ed){const r=db.records.find(x=>x.id===ed);if(r)edit(r.kind,r)}
  else if(done||going){b.disabled=true;const want=b.getAttribute('aria-pressed')!=='true',inn=b.textContent==="I'm in";
    change(done||going,d=>{if(done)d.done=want;else d.going=[...(d.going||[]).filter(u=>u!==me),...(inn?[me]:[])]})}};

for(const k of['hunt','fish'])$('s-'+k).onchange=e=>{if(e.target.id==='zsel-'+k&&e.target.value)choose(k,e.target.value)};

/* ---- shell ---- */
const I={home:'<path d="M4.800 20h-3L8 8.500l2 3.200L15 4l7.200 16h-3"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 13l5 8H7zM12 17l-1.700 4h3.400z"/>',map:'<path d="M12 21s7-6.5 7-12A7 7 0 0 0 5 9c0 5.500 7 12 7 12z"/><circle cx="12" cy="9" r="2.500"/>',hunt:'<path d="M9 21v-5c-4 0-6-2-6-6V4M3 9h4V5M15 21v-5c4 0 6-2 6-6V4M21 9h-4V5M9 16h6"/>',fish:'<path d="M2 12s4-6 10-6c4 0 7 4 7 6s-3 6-7 6C6 18 2 12 2 12zM18 12l4-4v8z"/><path d="M7 11h.01"/>',camp:'<path d="M12 4 2 20h20zM12 11l-5 9M12 11l5 9"/>',task:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.500 12 2.500 2.500 4.500-5"/>',
  crew:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.870M16 3.130a4 4 0 0 1 0 7.750"/><circle cx="9" cy="7" r="4"/>',
  me:'<path class="fill" d="M12 2.500 19 20.500 12 16.800 5 20.500z"/>',pin:'<path d="M12 21.500s-7-6.200-7-12a7 7 0 0 1 14 0c0 5.800-7 12-7 12z"/><circle cx="12" cy="9.500" r="2.500"/>',settings:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  stand:'<path d="M7 21 10 9M17 21l-3-12M8 15h8M9 12h6M6 9h12V5H6z"/>',
  cam:'<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.500" r="3.500"/><path d="M8 7l1.500-3h5L16 7"/>',
  boat:'<path d="M3 15h18l-3 5H6zM12 15V3l6 9h-6"/>',
  hike:'<path d="m3 20 6-11 4 7 2-3 6 7z"/><circle cx="17" cy="6" r="2"/>',
  atv:'<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6M4 13l3-5h7l3 5M10 8l1-3h3"/>',
  truck:'<path d="M2 16V7h11v9M13 10h5l3 3v3h-2M2 16h2M9 16h6"/><circle cx="6.500" cy="16.500" r="2"/><circle cx="17" cy="16.500" r="2"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500h.01"/>',
  hazard:'<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/>',
  moon:'<path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>',
  wind:'<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>',
  filter:'<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  grip:'<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3.500"/>',
  draw:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.500 6.500 4 4"/>',scope:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',hook:'<path d="M14 3v10a5 5 0 0 1-10 0v-2l3 3"/><circle cx="14" cy="3" r="1"/>',water:'<path d="M2 9c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M2 15c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/>',
  ruler:'<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
  area:'<path d="M4 7 10 3l10 5-2 11-12 2z"/>',line:'<path d="M3 19c4-1 4-7 8-8s5 2 10-6"/>',rec:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500" fill="currentColor"/>',file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 14l3 3 3-3M12 10v7"/>',undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  out:'<circle cx="13" cy="4" r="2"/><path d="m9 21 3-7 3 3v4M7 12l3-4 4 1 3 3M10 8l-2 6"/>'};
// The last three show only in the desktop side bar; on a phone they are reached from Home.
$('nav').innerHTML=Object.entries({home:'Home',map:'Map',hunt:'Hunt',fish:'Fish',camp:'Camp'}).map(([k,t])=>`<button data-t="${k}"${k==='home'?' title="Home"':''}>${ic(k)}${t}</button>`).join('')+[['remind','Reminders','cal'],['settings','Settings','settings']].map(([k,t,i],n)=>`<button data-t="${k}" class="dx${n?'':' first'}">${ic(i)}${t}</button>`).join('');
$('infoBtn').innerHTML=ic('info');$('locate').innerHTML=ic('me');$('addPin').innerHTML=ic('pin');$('pinFilter').innerHTML=ic('filter');$('pinFilter').onclick=filterDlg;$('drawBtn').innerHTML=ic('draw');$('drawBtn').onclick=()=>startDraw('area');
{const sb=Object.assign(document.createElement('button'),{id:'spotBtn',title:'Spots for today'});sb.setAttribute('aria-label','Spots for today');sb.innerHTML=ic('scope');sb.onclick=spotsOpen;$('drawBtn').after(sb)}
$('nav').onclick=e=>{const t=e.target.closest('[data-t]')?.dataset.t;if(t)show(t)};
function show(t){tab=t;render();if(t==='map')map?.invalidateSize();hPush()}
/* ---- browser history: each screen and each open form is a step, so the browser's back button walks back through the app ---- */
// The address names the screen: #map, #hunt, #settings, #trip/<id>, #camp/cal, #camp/crew. A form closed from inside it leaves a "dead" step the back button skips.
let hIdx=0,hQuiet=false;const hStack=[];
const hKey=()=>'#'+tab+(tab==='trip'&&tripId?'/'+tripId:'')+(tab==='camp'&&campPane!=='trips'?'/'+campPane:'');
function hPush(dlg){if(hQuiet)return;const key=hKey(),st=history.state;if(!dlg&&st&&st.key===key&&!st.dlg&&!st.dead)return;
  const v={key,i:++hIdx,...(dlg&&{dlg:1})};hStack.length=hIdx;hStack[hIdx]=v;history.pushState(v,'',key)}
function hApply(key){let[t,x]=key.slice(1).split('/');if(t==='crew'){t='camp';x='crew'}if(!(t in V||t==='map'))return false;
  if(t==='trip'){if(!x)return false;tripId=x;tripPane='gear'}if(t==='camp')campPane=['cal','crew','board'].includes(x)?x:'trips';tab=t;return true}
// The app's own ‹ back buttons go back in the browser too, when the step before is where they lead.
function hBackTo(key){const here=hKey();for(let j=hIdx-1;j>=0;j--){const v=hStack[j];if(!v)return false;if(v.dead||v.dlg||v.key===here)continue;if(v.key!==key)return false;history.go(j-hIdx);return true}return false}
function hInit(){const st=history.state;
  if(st&&st.key&&st.i!=null){hIdx=st.i;hStack[hIdx]=st;hApply(st.key)}
  else{if(location.hash.length>1)hApply(decodeURIComponent(location.hash));const v={key:hKey(),i:0};hIdx=0;hStack[0]=v;history.replaceState(v,'',v.key)}
  render();if(tab==='map')map?.invalidateSize()}
addEventListener('popstate',e=>{const st=e.state;if(!st||!st.key)return;const dir=st.i<hIdx?-1:1;hIdx=st.i;hStack[hIdx]=st;
  if(st.dead||st.dlg&&!$('dlg').open)return history.go(dir);
  hQuiet=true;try{if($('dlg').open&&!st.dlg)close();const was=hKey();hApply(st.key);if(hKey()!==was){render();if(tab==='map')map?.invalidateSize();$('s-'+tab)&&($('s-'+tab).scrollTop=0)}}finally{hQuiet=false}});
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||$('dlg').open||!$('gate').hidden||e.target.closest('input,textarea,select'))return;
  const k=e.key.toLowerCase(),T=['home','map','hunt','fish','camp'];
  if(k==='h')edit('hunt',null);else if(k==='c')edit('fish',null);else if(k==='o'&&canOut)headOut();else if(k==='m')show('map');
  else if(k==='/'){show('map');$('mq').focus()}else if(T[+k-1])show(T[+k-1]);else return;e.preventDefault()});
let drawn='',shownTab='';
function render(force){
  $('crewName').textContent=db.crews.find(c=>c.id===crew)?.name||'Tailgate';
  document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!=='s-'+tab);const cur=matchMedia('(min-width:900px)').matches&&{settings:1,remind:1}[tab]?tab:({settings:'home',remind:'home',loadout:'home',trip:'camp'}[tab]||tab);document.querySelectorAll('nav button').forEach(b=>b.dataset.t===cur?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  if(V[tab]){const s=$('s-'+tab);if(force||!s.querySelector('input:focus,.zmap')){s.innerHTML=V[tab]();if(S[tab])placeZoneMap(tab);if(tab==='trip')placeTripMap();if(tab==='home'){homeBalance();placeHomeMap();jumpWatch();s.jmark?.()}if(tab==='hunt'||tab==='fish'){const g=s.querySelector('.gchips'),on=g?.querySelector('[aria-pressed=true]');if(on)g.scrollLeft=on.offsetLeft-16}}else if(shownTab!==tab)zmaps[tab]?.map?.invalidateSize()}
  mapChip();const sig=mapCrew()+JSON.stringify(db.records.map(r=>[r.id,r.updated_at,r.title,r.data.lat,r.pending]));if(sig!==drawn){drawn=sig;renderPins()}
  if(tab==='map'&&shownTab!==tab&&map?.hasLayer(parcelLayer))loadParcelsSoon();
  shownTab=tab;renderPeople();followMe();fillPics()}
const ok=()=>(DEMO||session)&&!document.hidden;
// Every 12 s: send this device's spot and fetch everyone else's. A computer keeps doing it with the tab in the background.
setInterval(async()=>{if(!(DEMO||session)||document.hidden&&mobile)return;if(!share&&store.get('unshare'))try{await api.unshare();if(!share)store.set('unshare',null)}catch{}
  await send();if(tab==='map'||share)await locs()},12000);
setInterval(()=>{if(ok()&&!$('dlg').open)load()},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(DEMO||session)){awake();load();send()}});
withQueue();(async()=>{for(const q of myQueue())for(const p of q.data.photos||[]){const b=await kvGet('ph:'+p).catch(()=>null);if(b)seen[p]={u:URL.createObjectURL(b),t:Infinity}}fillPics()})();initMap();$('demo').hidden=!DEMO;render();
// Signed out (or not remembered): don't leave the last crew's data on this phone.
function startUp(){hInit();if(DEMO||session){load();awake();send();}else{if(store.get('cache'))clearLocal();gate()}}
if(!DEMO&&/(^#|&)(type|error)=/.test(location.hash))fromResetLink().then(r=>{if(!r)startUp()});else startUp();
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(async()=>{
  // Keep this version's scripts and styles so the app opens without signal after the very first visit.
  const u=performance.getEntriesByType('resource').map(e=>e.name).filter(n=>n.startsWith(location.origin+'/_next/static/'));
  (await caches.open('tailgate-next-4')).addAll([...new Set(u)])}).catch(()=>{});
}
