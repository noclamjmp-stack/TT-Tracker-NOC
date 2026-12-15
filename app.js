'use strict';
const $ = id => document.getElementById(id);
const CFG = window.CONFIG || {};

/* ---------- Bikram Sambat helpers ----------
   Month lengths for 2080-2083 are the official published ones (checked against Hamro Patro).
   2084 and later are provisional: they can be off by one day.            */
const MN = ['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'];
const BSL = {
  2080:[31,32,31,32,31,30,30,30,29,29,30,30],
  2081:[31,32,31,32,31,30,30,30,29,30,29,31],
  2082:[31,31,32,31,31,31,30,29,30,29,30,30],
  2083:[31,31,32,31,31,31,30,29,30,29,30,30],
  2084:[31,31,32,31,31,31,30,29,30,29,30,31]   // provisional
};
const DAY = 864e5, BS_BASE = Date.UTC(2023,3,14);   // 1 Baisakh 2080 = 14 Apr 2023
const lens = y => BSL[y] || (y > 2084 ? BSL[2084] : BSL[2080]);
const ysum = y => lens(y).reduce((a,b) => a + b, 0);
function ystart(y){
  let s = BS_BASE;
  if (y >= 2080) for (let k = 2080; k < y; k++) s += ysum(k) * DAY;
  else for (let k = 2079; k >= y; k--) s -= ysum(k) * DAY;
  return s;
}
const isProv = y => y >= 2084 || y < 2080;
function bs2ms(y,m,d){ let n = 0; const L = lens(y); for (let i = 0; i < m-1; i++) n += L[i]; return ystart(y) + (n + d - 1) * DAY; }
function ms2bs(ms){
  let y = 2083; while (ms < ystart(y)) y--; while (ms >= ystart(y+1)) y++;
  let r = Math.round((ms - ystart(y)) / DAY), m = 0; const L = lens(y);
  while (r >= L[m]) { r -= L[m]; m++; }
  return {y, m: m+1, d: r+1};
}
const fmt = o => o ? o.d + ' ' + MN[o.m-1] + ' ' + o.y : '—';
const NP_MONTHS = ['बैशाख','जेठ','असार','साउन','भदौ','असोज','कात्तिक','मंसिर','पुष','माघ','फागुन','चैत'];
const nepDigits = v => String(v).replace(/[0-9]/g, d => '०१२३४५६७८९'[Number(d)]);
const fmtNP = o => o ? `${nepDigits(o.y)}/${nepDigits(String(o.m).padStart(2,'0'))}/${nepDigits(String(o.d).padStart(2,'0'))} (${NP_MONTHS[o.m-1]})` : '—';
const dayMsNow = () => { const n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); };
let todayMs = dayMsNow(), tb = ms2bs(todayMs);
const adKey = () => new Date(todayMs).toISOString().slice(0, 10);          // today's date, e.g. 2026-12-08
$('today').textContent = 'आज: ' + fmtNP(tb);

/* ---------- IndexedDB ---------- */
let dbp;
function idb(){
  return dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('tanker-tracker', 1);
    r.onupgradeneeded = () => { const d = r.result;
      d.createObjectStore('trucks', {keyPath:'id'});
      d.createObjectStore('photos', {keyPath:'id'});
      d.createObjectStore('meta', {keyPath:'k'}); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
}
function tx(store, mode, fn){
  return idb().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode); let q;
    try { q = fn(t.objectStore(store)); } catch(e){ rej(e); return; }
    t.oncomplete = () => res(q && q.result);
    t.onerror = t.onabort = () => rej(t.error);
  }));
}
const dbAll = s => tx(s,'readonly',o => o.getAll());
const dbGet = (s,k) => tx(s,'readonly',o => o.get(k));
const dbPut = (s,v) => tx(s,'readwrite',o => o.put(v));
const dbDel = (s,k) => tx(s,'readwrite',o => o.delete(k));
const getMeta = async k => { const r = await dbGet('meta', k); return r ? r.v : null; };
const setMeta = (k,v) => dbPut('meta', {k, v});
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

/* ---------- state ---------- */
const ROUTES = ['अमलेखगंज - भलवारी', 'अमलेखगंज - बिराटनगर', 'अमलेखगंज - थानकोट', 'अमलेखगंज - बिरगञ्ज', 'अमलेखगंज - जनकपुर', 'अमलेखगंज अन्तर्गत', 'अमलेखगंज - पोखरा'];
const OTHER = '__other';
let routeF = null;      // route filter chosen from the route summary (null = all routes)
// Match any way a route was written before (Nepali / English, different spellings) to one of the fixed routes
function canonRoute(r){
  r = String(r || '').trim(); if (!r) return null;
  if (ROUTES.includes(r)) return r;
  const s = r.toLowerCase().replace(/[\s\-–—._,\/()]+/g, '');
  if (/[भब]ल[वब]ा?र|bhal[wb]ar|bal[wb]ar/.test(s)) return ROUTES[0];                          // भलवारी
  if (/[बव]ी?िराट|[बव][िी]राट|birat/.test(s)) return ROUTES[1];                                 // बिराटनगर
  if (/थानकोट|थनकोट|thankot|thanko/.test(s)) return ROUTES[2];                                    // थानकोट
  if (/[बव][िी]र[गग]|birgunj|birganj|birgan|virgunj/.test(s)) return ROUTES[3];                  // बिरगञ्ज
  if (/जनकपुर|janakpur|janakpu/.test(s)) return ROUTES[4];                                        // जनकपुर
  if (/अन्तर्गत|अन्तरगत|अन्तर्गत|antargat|antarg/.test(s)) return ROUTES[5];                    // अन्तर्गत
  if (/पोखरा|pokhara|pokhra/.test(s)) return ROUTES[6];                                          // पोखरा
  return null;
}
const routeOf = t => canonRoute(t.route) || OTHER;
$('routeSel').innerHTML = '<option value="">— Select route —</option>' + ROUTES.map(r => `<option>${r}</option>`).join('') + `<option value="${OTHER}">अन्य (आफैं लेख्ने)</option>`;
$('routeSel').onchange = () => { $('route').hidden = $('routeSel').value !== OTHER; if (!$('route').hidden) $('route').focus(); };
const getRoute = () => $('routeSel').value === OTHER ? $('route').value.trim() : $('routeSel').value;
let trucks = [], limit = 7, view = 'all', editing = null, newBlob = null, newSrc = null, urls = [];

/* ---------- helpers ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const tel = p => p ? `<a href="tel:${esc(p)}">${esc(p)}</a>` : '';
function status(t){
  if (!t.next) return {t:'No date', c:'warn', n:9999};
  const n = Math.round((bs2ms(t.next.y, t.next.m, t.next.d) - todayMs) / DAY);
  if (n < 0) return {t:'Expired ' + (-n) + ' day' + (n === -1 ? '' : 's') + ' ago', c:'bad', n};
  if (n === 0) return {t:'Expires today', c:'bad', n};
  if (n <= 30) return {t:n + ' days left', c:'warn', n};
  return {t:n + ' days left', c:'ok', n};
}
function ask(h, t, ok, danger){
  return new Promise(res => {
    $('cfh').textContent = h; $('cft').textContent = t; $('cfy').textContent = ok;
    $('cfy').className = danger ? 'bad' : '';
    const done = v => { $('cf').onclose = null; $('cf').close(); res(v); };
    $('cfy').onclick = () => done(true); $('cfn').onclick = () => done(false);
    $('cf').onclose = () => res(false);
    $('cf').showModal();
  });
}

/* ---------- list ---------- */
const isChecked = t => !!(t.checkLog && t.checkLog[adKey()]);
const checkTime = t => { const v = t.checkLog && t.checkLog[adKey()]; return v ? ' · ' + new Date(v).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : ''; };
const VIEW_NAME = {due:'Due in 30 Days', exp:'Expired', yday:'Expired Yesterday', chk:"Today's Checked TT", hist:'Checked history (last 15 days)'};
const histKeys = () => Array.from({length:15}, (_, i) => new Date(todayMs - i * 864e5).toISOString().slice(0, 10));   // today + 14 days back
const inView = x => view === 'all' || (view === 'due' && x.s.n >= 0 && x.s.n <= 30) || (view === 'exp' && x.s.n < 0) ||
                    (view === 'yday' && x.s.n === -1) || (view === 'chk' && isChecked(x.t)) ||
                    (view === 'hist' && histKeys().some(k => x.t.checkLog && x.t.checkLog[k]));
async function render(){
  urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  const q = $('q').value.trim().toLowerCase();
  const all = trucks.map(t => ({t, s: status(t)}));
  $('s1').textContent = all.length;
  $('s2').textContent = all.filter(x => x.s.n >= 0 && x.s.n <= 30).length;
  $('s3').textContent = all.filter(x => x.s.n < 0).length;          // Expired count never changes with check marks
  $('s4').textContent = all.filter(x => x.s.n === -1).length;
  $('s5').textContent = all.filter(x => isChecked(x.t)).length;
  document.querySelectorAll('[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === view));
  const f = all.filter(x => inView(x) && (!routeF || routeOf(x.t) === routeF) && (!q || [x.t.no, x.t.route, x.t.dn, x.t.on].join(' ').toLowerCase().includes(q)))
               .sort((a,b) => {
                 if (view === 'chk') return (b.t.checkLog[adKey()] || 0) - (a.t.checkLog[adKey()] || 0);
                 // Expired tankers first: 1 day expired, then 2 days, 3 days, etc.
                 if (a.s.n < 0 && b.s.n < 0) return a.s.n - b.s.n;
                 if (a.s.n < 0) return -1;
                 if (b.s.n < 0) return 1;
                 // Upcoming expiry: fewer days remaining first, most days remaining last.
                 return a.s.n - b.s.n;
               });
  const vb = $('viewbar');
  vb.hidden = view === 'all' && !routeF;
  if (!vb.hidden) vb.innerHTML = `<span>${[view !== 'all' ? VIEW_NAME[view] : '', routeF ? (routeF === OTHER ? 'अन्य रुट' : routeF) : ''].filter(Boolean).join(' · ')}: ${f.length}</span><button type="button" class="g" id="viewAll">✕ Show all</button>`;
  renderRoutes(all);
  if (view === 'hist' && f.length){ renderHistory(f); return; }
  if (!f.length){
    $('list').innerHTML = '<div class="empty">' + (view !== 'all' ? 'No tankers in this list.' : trucks.length ? 'No match found' : 'No tankers yet.<br>Tap “+ Add” to add the first one.') + '</div>';
    return;
  }
  $('list').innerHTML = f.slice(0, limit).map(({t,s}) => `<div class="card">
    <div class="info">
      <div class="head">${t.driverPhotoId ? `<img class="avatar" data-dp="${t.driverPhotoId}" alt="Driver">` : '<div class="avatar ph">👤</div>'}<div class="no">${esc(t.no)}</div></div>
      <div class="row rt"><span class="rt-l">Route:</span> <b class="rt-v">${esc(t.route) || '—'}</b></div>
      <div class="row date-row">जाँच गरेको मिति: <b class="date-value">${fmtNP(t.last)}</b></div>
      <div class="row date-row">आगामी जाँच मिति: <b class="date-value">${fmtNP(t.next)}</b></div>
      <span class="tag ${s.c}">${s.t}</span>
      ${(s.n <= 30 || isChecked(t)) ? `<label class="chkrow${isChecked(t) ? ' on' : ''}"><input type="checkbox" data-chk="${t.id}" ${isChecked(t) ? 'checked' : ''}><span>${isChecked(t) ? '✔ Checked today' + checkTime(t) : 'Mark as checked today'}</span></label>` : ''}
      <div class="row contact owner-contact"><strong>Owner: ${esc(t.on) || '—'}</strong> ${tel(t.op)}</div>
      <div class="row contact driver-contact"><strong>Driver: ${esc(t.dn) || '—'}</strong> ${tel(t.dp)}</div>
      ${t.photoId ? `<div class="docrow"><button type="button" class="g" data-pdf="${t.id}">📄 View calibration PDF</button> <button type="button" class="g" data-share-pdf="${t.id}">📤 Share PDF</button></div>` : '<div class="row docmissing">Calibration PDF: Not uploaded</div>'}
      <div class="acts"><button data-r="${t.id}">Renew</button>${s.n >= 0 && s.n <= 7 ? `<button class="g" data-sms="${t.id}">📩 SMS Reminder</button>` : ''}<button class="g" data-e="${t.id}">Edit</button><button class="d" data-x="${t.id}">Delete</button></div>
    </div></div>`).join('') +
    (f.length > limit ? `<button class="g wide" id="more">See more (${f.length - limit} remaining)</button>` : '');
  document.querySelectorAll('img[data-dp]').forEach(async img => {
    try { const p = await dbGet('photos', img.dataset.ph || img.dataset.dp);
      if (p) { const u = URL.createObjectURL(p.blob); urls.push(u); img.src = u; } } catch(e){}
  });
}
$('q').oninput = () => { limit = 7; render(); $('sbtn').classList.toggle('on', !!$('q').value.trim()); };
$('sbtn').onclick = () => {
  const r = $('srow'), open = r.hidden;
  r.hidden = !open; $('sbtn').setAttribute('aria-expanded', String(open));
  if (open) $('q').focus(); else { $('q').value = ''; $('q').oninput(); }
};


/* ---------- SMS reminders ---------- */
let smsTruck = null, smsQueue = [];
function reminderText(t){
  return `आदरणीय ट्याङ्क ट्रक चालक/धनीज्यू,\n\nतपाईंले सञ्चालन गर्दै आउनुभएको ट्याङ्क ट्रक नं. ${t.no} को क्यालिब्रेसनको म्याद मिति ${fmtNP(t.next)} मा समाप्त हुँदैछ।\n\nत्यसैले आफ्नो ट्याङ्क ट्रक समयमै नवीकरण गर्नुहुन अनुरोध छ। तत्पश्चात् ट्याङ्क ट्रकसँग सम्बन्धित आवश्यक कागजातसहितको फाइल तयार गरी सुरक्षा संयन्त्रहरूको समयमै चेकजाँच गराई आवश्यक क्यालिब्रेसन सम्पन्न गर्नुहुन अनुरोध गरिन्छ।\n\nधन्यवाद।\nनेपाल आयल निगम लिमिटेड`;
}
function cleanPhone(v){ return String(v || '').trim().replace(/[^+0-9]/g, ''); }
function openSmsReminder(t){
  smsTruck = t;
  $('smsTruck').textContent = `ट्याङ्क ट्रक नं. ${t.no} · म्याद समाप्त हुने मिति: ${fmtNP(t.next)}`;
  $('smsPreview').value = reminderText(t);
  const driver = cleanPhone(t.dp), owner = cleanPhone(t.op);
  $('smsDriver').disabled = !driver; $('smsOwner').disabled = !owner;
  $('smsBoth').disabled = !(driver && owner);
  $('smsHint').textContent = (!driver ? 'Driver नम्बर उपलब्ध छैन। ' : '') + (!owner ? 'Owner नम्बर उपलब्ध छैन।' : '');
  if (!$('smsd').open) $('smsd').showModal();
}
function smsDayKey(){ return `${tb.y}-${tb.m}-${tb.d}`; }
function markSmsHandled(t){ if (t) localStorage.setItem('sms7_' + t.id, smsDayKey()); }
function launchSms(which){
  if (!smsTruck) return;
  const t = smsTruck;
  const nums = which === 'driver' ? [cleanPhone(t.dp)] : which === 'owner' ? [cleanPhone(t.op)] : [cleanPhone(t.dp), cleanPhone(t.op)];
  const valid = nums.filter(Boolean);
  if (!valid.length) { $('smsHint').textContent = 'सम्बन्धित मोबाइल नम्बर उपलब्ध छैन।'; return; }
  // Android commonly accepts comma-separated recipients; iOS uses the same SMS URL form.
  const recipients = valid.join(',');
  const body = encodeURIComponent(reminderText(t));
  const sep = /iPad|iPhone|iPod/.test(navigator.userAgent) ? '&' : '?';
  const url = `sms:${recipients}${sep}body=${body}`;
  markSmsHandled(t);
  $('smsd').close();
  window.location.href = url;
  // When the user returns from the SMS app, continue with the next due tanker if any.
  setTimeout(() => { if (document.visibilityState === 'visible') showNextSms(); }, 1500);
}
$('smsDriver').onclick = () => launchSms('driver');
$('smsOwner').onclick = () => launchSms('owner');
$('smsBoth').onclick = () => launchSms('both');
$('smsClose').onclick = () => { markSmsHandled(smsTruck); $('smsd').close(); showNextSms(); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(showNextSms, 250); });
function showNextSms(){ if (smsQueue.length && !$('smsd').open) openSmsReminder(smsQueue.shift()); }

$('list').onclick = async e => {
  const b = e.target.closest('button,img'); if (!b) return;
  if (b.id === 'more') { limit += (view === 'all' ? 7 : 30); render(); return; }
  if (b.dataset.pdf) { const t = trucks.find(x => x.id === b.dataset.pdf); if (t) await openCertificate(t); return; }
  if (b.dataset.sharePdf) { const t = trucks.find(x => x.id === b.dataset.sharePdf); if (t) await shareCertificate(t); return; }
  if (b.dataset.sms) { const t = trucks.find(x => x.id === b.dataset.sms); if (t) openSmsReminder(t); return; }
  if (b.dataset.dp) { const p = await dbGet('photos', b.dataset.dp);
    if (p) { const u = URL.createObjectURL(p.blob); $('bigimg').onload = () => URL.revokeObjectURL(u); $('bigimg').src = u; $('bigd').showModal(); } return; }
  const id = b.dataset.r || b.dataset.e || b.dataset.x; const t = trucks.find(x => x.id === id); if (!t) return;
  if (b.dataset.e) openForm(t, 'Edit tanker');
  else if (b.dataset.r) openForm({...t, last:{y:tb.y,m:tb.m,d:tb.d}, next:{y:tb.y+1,m:tb.m,d:Math.min(tb.d, lens(tb.y+1)[tb.m-1])}}, 'Renew calibration',
      'Take a photo of the NEW certificate and check the dates. The old photo is kept until you take a new one.');
  else if (b.dataset.x) {
    if (await ask('Delete tanker?', 'Delete ' + t.no + '? This cannot be undone. (A copy already in Google Drive stays there.)', 'Yes, delete', true)) {
      await dbDel('trucks', t.id); if (t.photoId) await dbDel('photos', t.photoId); if (t.driverPhotoId) await dbDel('photos', t.driverPhotoId);
      { const d = {...((await getMeta('deleted')) || {})}; d[t.id] = Date.now(); await setMeta('deleted', d); }
      trucks = trucks.filter(x => x.id !== t.id); render(); autoSync();
    }
  }
};
$('bigx').onclick = () => $('bigd').close();

/* ---------- route-wise count (whole fleet) ---------- */
function renderRoutes(all){
  const cnt = {}; all.forEach(x => { const k = routeOf(x.t); cnt[k] = (cnt[k] || 0) + 1; });
  const chip = (k, label, n) => `<button type="button" class="rchip${routeF === k ? ' on' : ''}" data-rt="${k}"><span>${label}</span><b>${n}</b></button>`;
  $('routes').innerHTML = `<div class="rtitle">Route-wise tankers <b>कुल ${all.length}</b></div><div class="rgrid">` +
    ROUTES.map(r => chip(r, r, cnt[r] || 0)).join('') + chip(OTHER, 'अन्य रुट', cnt[OTHER] || 0) + '</div>';
}
document.addEventListener('click', e => {
  const c = e.target.closest && e.target.closest('[data-rt]'); if (!c) return;
  routeF = routeF === c.dataset.rt ? null : c.dataset.rt; limit = 7; render();
});

/* ---------- checked history: date-wise record of the last 15 days ---------- */
function renderHistory(f){
  const days = histKeys().map(k => {
    const rows = f.filter(x => x.t.checkLog && x.t.checkLog[k]).sort((a, b) => b.t.checkLog[k] - a.t.checkLog[k]);
    return {k, rows};
  }).filter(d => d.rows.length);
  $('list').innerHTML = days.map(d => {
    const [y, m, dd] = d.k.split('-').map(Number), bs = ms2bs(Date.UTC(y, m - 1, dd));
    return `<div class="hday"><div class="hhead"><span>${fmtNP(bs)}</span><small>${d.k}${d.k === adKey() ? ' · आज' : ''}</small><b>${d.rows.length}</b></div>` +
      d.rows.map(({t, s}) => `<div class="hrow"><span class="hno">${esc(t.no)}</span><span class="hmid">${esc(t.route || '')}</span>` +
        `<span class="hmeta">${new Date(t.checkLog[d.k]).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}<br>${s.n < 0 ? 'Expired' : s.n + ' days left'}</span></div>`).join('') + '</div>';
  }).join('');
}

/* ---------- daily check mark + list views ---------- */
$('list').addEventListener('change', async e => {
  const el = e.target.closest('input[data-chk]'); if (!el) return;
  const t = trucks.find(x => x.id === el.dataset.chk); if (!t) return;
  t.checkLog = {...(t.checkLog || {})};
  if (el.checked) t.checkLog[adKey()] = Date.now(); else delete t.checkLog[adKey()];
  const ks = Object.keys(t.checkLog).sort(); while (ks.length > 90) delete t.checkLog[ks.shift()];   // keep 90 days
  t.updated = Date.now();
  try { await dbPut('trucks', t); } catch(err){ setBk('⚠ Could not save the check mark on this phone.', true); }
  render(); autoSync();
});
function setView(v){ view = (v === view && v !== 'all') ? 'all' : v; limit = view === 'all' ? 7 : 30; render(); window.scrollTo({top: 0}); }
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
document.addEventListener('click', e => { if (e.target.id === 'viewAll') { routeF = null; setView('all'); } });
function refreshDay(){                         // a new day starts: tomorrow's check marks start empty
  const m = dayMsNow(); if (m === todayMs) return;
  todayMs = m; tb = ms2bs(m); $('today').textContent = 'आज: ' + fmtNP(tb); render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay(); });
setInterval(refreshDay, 60000);

/* ---------- form ---------- */
function mkDate(box, v){
  const ys = []; for (let y = tb.y - 6; y <= tb.y + 6; y++) ys.push(y);
  if (v && !ys.includes(v.y)) ys.push(v.y); ys.sort();
  box.innerHTML = '<select aria-label="Year">' + ys.map(y => `<option>${y}</option>`).join('') + '</select>' +
    '<select aria-label="Month">' + MN.map((m,i) => `<option value="${i+1}">${m}</option>`).join('') + '</select>' +
    '<select aria-label="Day">' + Array.from({length:32}, (_,i) => `<option>${i+1}</option>`).join('') + '</select>';
  const s = box.querySelectorAll('select'); const o = v || tb;
  s[0].value = o.y; s[1].value = o.m; s[2].value = o.d;
}
const rd = box => { const s = box.querySelectorAll('select'); return {y:+s[0].value, m:+s[1].value, d:+s[2].value}; };

let renewing = false;
function openForm(t, title, hint){
  renewing = title === 'Renew calibration';
  editing = t || null; newBlob = null; newSrc = null; stopCam();
  $('ft').textContent = title || 'Add tanker';
  $('no').value = t ? t.no : ''; { const r = t ? (canonRoute(t.route) || t.route || '') : '';
    $('routeSel').value = !r ? '' : ROUTES.includes(r) ? r : OTHER;
    $('route').value = ROUTES.includes(r) ? '' : r; $('route').hidden = $('routeSel').value !== OTHER; }
  $('on').value = t ? t.on || '' : ''; $('op').value = t ? t.op || '' : '';
  $('dn').value = t ? t.dn || '' : ''; $('dp').value = t ? t.dp || '' : '';
  mkDate($('d1'), t && t.last); mkDate($('d2'), t && t.next);
  $('fmsg').textContent = hint || ''; $('fmsg').style.color = 'var(--mut)';
  newDriver = null; delDriver = false; showDriver(null);
  if (t && t.driverPhotoId) dbGet('photos', t.driverPhotoId).then(p => { if (p && !newDriver && !delDriver) showDriver(p.blob); });
  $('pv').hidden = true; $('file').value = ''; $('file2').value = '';
  if (t && t.photoId) dbGet('photos', t.photoId).then(p => {
    if (!p || newBlob) return;
    if (p.blob.type === 'application/pdf') {
      $('fmsg').textContent = 'Existing calibration PDF is attached. Take a new photo only if you want to replace it.';
    } else showPv(p.blob);
  });
  $('dlg').showModal();
}
function showPv(blob){ const u = URL.createObjectURL(blob); $('pv').onload = () => URL.revokeObjectURL(u); $('pv').src = u; $('pv').hidden = false; }
$('add').onclick = () => { openForm(null); $('cam').click(); };
$('cancel').onclick = () => $('dlg').close();
$('dlg').addEventListener('close', stopCam);

function shrink(file){
  return new Promise((res, rej) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => {
      const k = Math.min(1, 1400 / Math.max(im.width, im.height));
      const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => b ? res(b) : rej(new Error('Could not read photo')), 'image/jpeg', .8);
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Could not read photo')); };
    im.src = u;
  });
}

// Convert the captured calibration-chart JPEG into a single-page PDF.
// This uses the JPEG bytes directly, so no third-party library or internet is required.
async function hdJpeg(file){
  let im;
  try { im = await createImageBitmap(file, {imageOrientation:'from-image'}); }
  catch(e){ im = await createImageBitmap(file); }
  const k = Math.min(1, 2200 / Math.max(im.width, im.height));
  const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
  if (im.close) im.close();
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
  if (!b) throw new Error('Could not process the photo');
  return b;
}
async function imageToPdf(imageBlob){
  const bitmap = await createImageBitmap(imageBlob);
  const iw = bitmap.width, ih = bitmap.height;
  bitmap.close();
  const jpg = new Uint8Array(await imageBlob.arrayBuffer());
  const enc = new TextEncoder();
  const pageW = 595.28, pageH = 841.89; // A4 points
  const scale = Math.min((pageW - 36) / iw, (pageH - 36) / ih);
  const w = iw * scale, h = ih * scale;
  const x = (pageW - w) / 2, y = (pageH - h) / 2;
  const content = `q\n${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const objects = [
    enc.encode('<< /Type /Catalog /Pages 2 0 R >>'),
    enc.encode('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),
    null,
    enc.encode(`<< /Length ${enc.encode(content).length} >>\nstream\n${content}endstream`)
  ];
  const imageHead = enc.encode(`<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
  const imageTail = enc.encode('\nendstream');
  const chunks = [enc.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
  const offsets = [0]; let total = chunks[0].length;
  for (let i=0; i<5; i++){
    offsets.push(total);
    const head = enc.encode(`${i+1} 0 obj\n`);
    const body = i === 3 ? [imageHead, jpg, imageTail] : [objects[i]];
    const tail = enc.encode('\nendobj\n');
    chunks.push(head, ...body, tail);
    total += head.length + body.reduce((n,b)=>n+b.length,0) + tail.length;
  }
  const xref = total;
  let table = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i=1;i<=5;i++) table += String(offsets[i]).padStart(10,'0') + ' 00000 n \n';
  table += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  chunks.push(enc.encode(table));
  return new Blob(chunks, {type:'application/pdf'});
}
function openPdfBlob(blob, name){
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) {
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function getCertificatePdf(t){
  const p = t.photoId ? await dbGet('photos', t.photoId) : null;
  if (!p) throw new Error('Calibration document is not available on this phone. Restore from Google Drive if backed up.');
  // Older app versions stored JPEG images. Convert them on first open.
  let pdf = p.blob;
  if (pdf.type !== 'application/pdf') {
    pdf = await imageToPdf(p.blob);
    await dbPut('photos', {id:t.photoId, blob:pdf});
    // Force the next Google Drive backup to replace an older JPEG certificate with PDF.
    t.photoDrive = null;
    await dbPut('trucks', t);
  }
  return pdf;
}
async function openCertificate(t){
  try {
    const pdf = await getCertificatePdf(t);
    openPdfBlob(pdf, pdfName(t));
  } catch(e) { setBk('Could not open calibration PDF: ' + e.message, true); }
}
// PDF file name = truck number exactly as typed (Nepali or English) + " CB Chart.pdf", e.g. "बा १ ख ४५६७ CB Chart.pdf"
function pdfName(t){
  const n = String(t.no || '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').slice(0, 60).trim();
  return (n || 'Tanker') + ' CB Chart.pdf';
}
async function shareCertificate(t){
  try {
    const pdf = await getCertificatePdf(t);
    const name = pdfName(t);
    const file = new File([pdf], name, {type:'application/pdf'});
    if (navigator.share && navigator.canShare && navigator.canShare({files:[file]})) {
      await navigator.share({files:[file]});
    } else {
      const url = URL.createObjectURL(pdf);
      const a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setBk('PDF downloaded. Open WhatsApp, choose the chat, attach this PDF from Downloads, and send it.');
    }
  } catch(e) {
    if (e.name !== 'AbortError') setBk('Could not share PDF: ' + e.message, true);
  }
}

async function gotFile(f){
  if (!f) return;
  try { newBlob = await shrink(f); newSrc = f; showPv(newBlob); $('fmsg').textContent = ''; }
  catch(e){ $('fmsg').style.color = 'var(--bad)'; $('fmsg').textContent = e.message; }
}
$('file').onchange = e => gotFile(e.target.files[0]);
$('file2').onchange = e => gotFile(e.target.files[0]);
$('gal').onclick = () => $('file').click();

let stream = null;
function stopCam(){ if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } $('camBox').hidden = true; $('cam').hidden = false; }
$('cam').onclick = async () => {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw 0;
    stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}, width:{ideal:4096}, height:{ideal:3072}}, audio:false});
    $('vid').srcObject = stream; $('camBox').hidden = false; $('cam').hidden = true;
    setupZoom(stream.getVideoTracks()[0]);
  } catch(e){
    $('fmsg').style.color = 'var(--mut)';
    $('fmsg').textContent = 'Camera did not open inside the app — using the phone camera instead.';
    try { $('file2').click(); } catch(_){}
  }
};
function setupZoom(track){
  $('zoomRow').hidden = true;
  try {
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    if (caps.focusMode && caps.focusMode.includes('continuous')) track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(() => {});
    if (!caps.zoom) return;
    const z = $('zoom'); z.min = caps.zoom.min; z.max = caps.zoom.max; z.step = caps.zoom.step || 0.1; z.value = caps.zoom.min;
    track.applyConstraints({advanced:[{zoom: caps.zoom.min}]}).catch(() => {});
    z.oninput = () => track.applyConstraints({advanced:[{zoom: +z.value}]}).catch(() => {});
    $('zoomRow').hidden = false;
  } catch(e){}
}
$('nat').onclick = () => $('file2').click();
$('snap').onclick = async () => {
  const track = stream && stream.getVideoTracks()[0]; let blob = null;
  if (track && window.ImageCapture) {              // full-resolution still photo, where the phone allows it
    try {
      const ic = new ImageCapture(track), pc = await ic.getPhotoCapabilities(), o = {};
      if (pc.imageWidth && pc.imageHeight) { o.imageWidth = pc.imageWidth.max; o.imageHeight = pc.imageHeight.max; }
      blob = await ic.takePhoto(o);
    } catch(e){ blob = null; }
  }
  if (!blob) {
    const v = $('vid'); if (!v.videoWidth) return;
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .95));
  }
  stopCam(); gotFile(new File([blob], 'cert.jpg', {type: blob.type || 'image/jpeg'}));
};
$('camX').onclick = stopCam;


/* ---------- driver face photo ---------- */
let newDriver = null, delDriver = false, dstream = null, dfacing = 'environment';
function showDriver(blob){
  if (!blob) { $('dpv').hidden = true; $('dph').hidden = false; return; }
  const u = URL.createObjectURL(blob); $('dpv').onload = () => URL.revokeObjectURL(u);
  $('dpv').src = u; $('dpv').hidden = false; $('dph').hidden = true;
}
function faceCrop(file){          // centre square crop, 480 px
  return new Promise((res, rej) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => {
      const side = Math.min(im.width, im.height), S = Math.min(480, side);
      const c = document.createElement('canvas'); c.width = c.height = S;
      c.getContext('2d').drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, S, S);
      URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(new Error('Could not read photo')), 'image/jpeg', .82);
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Could not read photo')); };
    im.src = u;
  });
}
async function gotDriver(f){
  if (!f) return;
  try {
    const crop = await faceCrop(f); delDriver = false;
    newDriver = crop; showDriver(crop);                         // show the photo at once
    $('fmsg').style.color = 'var(--mut)'; $('fmsg').textContent = 'Making the background white…';
    try {
      const w = await whiteBackground(crop);
      if (newDriver === crop) { newDriver = w; showDriver(w); }
      $('fmsg').textContent = '';
    } catch(e){
      $('fmsg').textContent = 'Background could not be made white (internet is needed the first time). Original photo kept.';
    }
  }
  catch(e){ $('fmsg').style.color = 'var(--bad)'; $('fmsg').textContent = e.message; }
}
/* Replace everything behind the person with plain white (MediaPipe selfie segmenter, runs on the phone; model downloads once). */
let segP = null;
function getSegmenter(){
  if (!segP) segP = (async () => {
    const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
    const M = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
    const mod = await import(V + '/vision_bundle.mjs');
    const fs = await mod.FilesetResolver.forVisionTasks(V + '/wasm');
    const mk = d => mod.ImageSegmenter.createFromOptions(fs, {baseOptions:{modelAssetPath:M, delegate:d}, runningMode:'IMAGE', outputCategoryMask:true, outputConfidenceMasks:false});
    try { return await mk('GPU'); } catch(e){ return await mk('CPU'); }
  })().catch(e => { segP = null; throw e; });
  return segP;
}
async function whiteBackground(blob){
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 30000));
  return Promise.race([timeout, (async () => {
    const seg = await getSegmenter();
    const bmp = await createImageBitmap(blob), W = bmp.width, H = bmp.height;
    const src = document.createElement('canvas'); src.width = W; src.height = H; src.getContext('2d').drawImage(bmp, 0, 0);
    const res = seg.segment(src), cm = res.categoryMask, mw = cm.width, mh = cm.height, m = cm.getAsUint8Array();
    // the face is in the middle of the picture: whichever label is there is "person"
    const cnt = {}; for (let y = Math.floor(mh * .4); y < mh * .6; y++) for (let x = Math.floor(mw * .4); x < mw * .6; x++) { const v = m[y * mw + x]; cnt[v] = (cnt[v] || 0) + 1; }
    let person = 0, best = -1; for (const k in cnt) if (cnt[k] > best) { best = cnt[k]; person = +k; }
    const mc = document.createElement('canvas'); mc.width = mw; mc.height = mh;
    const mx = mc.getContext('2d'), id = mx.createImageData(mw, mh);
    for (let i = 0; i < m.length; i++) { id.data[i * 4 + 3] = m[i] === person ? 255 : 0; }
    mx.putImageData(id, 0, 0); cm.close && cm.close(); res.close && res.close();
    const soft = document.createElement('canvas'); soft.width = W; soft.height = H;
    const sx = soft.getContext('2d'); sx.filter = 'blur(2px)'; sx.drawImage(mc, 0, 0, W, H);
    const pc = document.createElement('canvas'); pc.width = W; pc.height = H;
    const px = pc.getContext('2d'); px.drawImage(src, 0, 0); px.globalCompositeOperation = 'destination-in'; px.drawImage(soft, 0, 0);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const ox = out.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, W, H); ox.drawImage(pc, 0, 0);
    return await new Promise((r, j) => out.toBlob(b => b ? r(b) : j(new Error('encode')), 'image/jpeg', .85));
  })()]);
}
function stopD(){ if (dstream) { dstream.getTracks().forEach(t => t.stop()); dstream = null; } }
function layoutGuide(){                         // circle = the part of the picture that is saved
  const v = $('dvid'), g = $('fguide'); if (!v.videoWidth) { g.hidden = true; return; }
  const W = v.clientWidth, H = v.clientHeight, k = Math.min(W / v.videoWidth, H / v.videoHeight);
  const side = Math.min(v.videoWidth, v.videoHeight) * k;
  g.style.width = g.style.height = side + 'px'; g.style.left = (W - side) / 2 + 'px'; g.style.top = (H - side) / 2 + 'px'; g.hidden = false;
}
$('dvid').addEventListener('loadedmetadata', layoutGuide); addEventListener('resize', layoutGuide);
function setupDZoom(track){                     // start fully zoomed out, slider to zoom in
  $('dzoomRow').hidden = true;
  try {
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    if (caps.focusMode && caps.focusMode.includes('continuous')) track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(() => {});
    if (!caps.zoom) return;
    const z = $('dzoom'); z.min = caps.zoom.min; z.max = caps.zoom.max; z.step = caps.zoom.step || 0.1; z.value = caps.zoom.min;
    track.applyConstraints({advanced:[{zoom: caps.zoom.min}]}).catch(() => {});
    z.oninput = () => track.applyConstraints({advanced:[{zoom: +z.value}]}).catch(() => {});
    $('dzoomRow').hidden = false;
  } catch(e){}
}
$('dnat').onclick = () => { $('dfile2').setAttribute('capture', dfacing); $('dfile2').click(); };
async function startD(){
  stopD();
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw 0;
    try { dstream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:dfacing}, width:{ideal:1280}, height:{ideal:960}}, audio:false}); }
    catch(e1){ dstream = await navigator.mediaDevices.getUserMedia({video:true, audio:false}); }   // simpler request if the first one is refused
    $('dvid').srcObject = dstream; $('dmsg').style.color = 'var(--mut)'; $('dmsg').textContent = 'Keep the face inside the circle.';
    setupDZoom(dstream.getVideoTracks()[0]);
  } catch(e){
    $('dmsg').style.color = 'var(--bad)'; $('dmsg').textContent = 'Camera did not open inside the app. Allow camera permission for this site and press Flip, or use “Use phone camera app”.';
  }
}
$('dcam').onclick = () => { $('camd').showModal(); startD(); };
$('dflip').onclick = () => { dfacing = dfacing === 'user' ? 'environment' : 'user'; startD(); };
$('dclose').onclick = () => $('camd').close();
$('camd').addEventListener('close', stopD);
$('dsnap').onclick = () => {
  const v = $('dvid'); if (!v.videoWidth) return;
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext('2d').drawImage(v, 0, 0);
  c.toBlob(b => { $('camd').close(); gotDriver(new File([b], 'driver.jpg', {type:'image/jpeg'})); }, 'image/jpeg', .92);
};
$('dgal').onclick = () => $('dfile').click();
$('dfile').onchange = e => gotDriver(e.target.files[0]);
$('dfile2').onchange = e => { if ($('camd').open) $('camd').close(); gotDriver(e.target.files[0]); };
$('dclr').onclick = () => { newDriver = null; delDriver = true; showDriver(null); };

$('save').onclick = async () => {
  const no = $('no').value.trim();
  if (!no) { $('fmsg').style.color = 'var(--bad)'; $('fmsg').textContent = 'Enter the truck number.'; $('no').focus(); return; }
  if (!getRoute()) { $('fmsg').style.color = 'var(--bad)'; $('fmsg').textContent = 'Select the route.'; $('routeSel').focus(); return; }
  const o = {id: editing ? editing.id : uid(), no, last: rd($('d1')), next: rd($('d2')),
    route: getRoute(), on: $('on').value.trim(), op: $('op').value.trim(),
    dn: $('dn').value.trim(), dp: $('dp').value.trim(),
    photoId: editing ? editing.photoId || null : null, photoDrive: editing ? editing.photoDrive || null : null,
    driverPhotoId: editing ? editing.driverPhotoId || null : null, driverPhotoDrive: editing ? editing.driverPhotoDrive || null : null,
    // a renewed tanker leaves the checked lists; editing keeps its check marks
    checkLog: renewing ? {} : {...(editing && editing.checkLog || {})},
    updated: Date.now()};
  try {
    if (newBlob) {
      const old = o.photoId; o.photoId = uid(); o.photoDrive = null;
      const pdfBlob = await imageToPdf(await hdJpeg(newSrc || newBlob));   // PDF from the full-quality photo
      await dbPut('photos', {id: o.photoId, blob: pdfBlob});
      if (old) await dbDel('photos', old);
    }
    if (newDriver) {
      const old = o.driverPhotoId; o.driverPhotoId = uid(); o.driverPhotoDrive = null;
      await dbPut('photos', {id: o.driverPhotoId, blob: newDriver});
      if (old) await dbDel('photos', old);
    } else if (delDriver && o.driverPhotoId) {
      await dbDel('photos', o.driverPhotoId); o.driverPhotoId = null; o.driverPhotoDrive = null;
    }
    await dbPut('trucks', o);
  } catch(e){ $('fmsg').style.color = 'var(--bad)'; $('fmsg').textContent = 'Could not save on this phone (storage full?).'; return; }
  const i = trucks.findIndex(x => x.id === o.id); if (i >= 0) trucks[i] = o; else trucks.push(o);
  $('dlg').close(); render(); autoSync();
};

/* ---------- CSV export / import ---------- */
$('exp').onclick = () => {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['Truck no','Last calibration (BS)','Next calibration (BS)','Status','Route','Owner','Owner phone','Driver','Driver phone']];
  trucks.map(t => ({t, s: status(t)})).sort((a,b) => a.s.n - b.s.n)
    .forEach(({t,s}) => rows.push([t.no, fmt(t.last), fmt(t.next), s.t, t.route, t.on, t.op, t.dn, t.dp]));
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], {type:'text/csv'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `tankers-${tb.y}-${tb.m}-${tb.d}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
function parseCSV(t){
  t = t.replace(/^\ufeff/, ''); const rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++){ const ch = t[i];
    if (q){ if (ch === '"'){ if (t[i+1] === '"'){ c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { r.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i+1] === '\n') i++; r.push(c); c = ''; rows.push(r); r = []; }
    else c += ch; }
  if (c !== '' || r.length) { r.push(c); rows.push(r); }
  return rows.filter(x => x.some(v => v.trim()));
}
function parseFmt(t){
  const m = String(t || '').trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/); if (!m) return null;
  const i = MN.findIndex(n => n.toLowerCase() === m[2].toLowerCase()); return i < 0 ? null : {y:+m[3], m:i+1, d:+m[1]};
}
$('imp').onclick = () => $('impf').click();
$('impf').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const rows = parseCSV(await f.text());
  if (!rows.length || !/truck/i.test(rows[0][0] || '')) { setBk('⚠ This does not look like a CSV exported from this app.', true); return; }
  const list = rows.slice(1).filter(r => (r[0] || '').trim()).map(r => ({no:r[0].trim(), last:parseFmt(r[1]), next:parseFmt(r[2]),
    route:canonRoute(r[4]) || (r[4]||'').trim(), on:(r[5]||'').trim(), op:(r[6]||'').trim(), dn:(r[7]||'').trim(), dp:(r[8]||'').trim()}));
  if (!list.length) { setBk('⚠ No tankers found in the file.', true); return; }
  const have = list.filter(x => trucks.some(t => t.no === x.no)).length;
  if (!await ask('Import ' + list.length + ' tankers?', have + ' already exist and will be updated (photos are kept). ' + (list.length - have) + ' will be added. Photos are not part of a CSV file.', 'Yes, import')) return;
  let n = 0;
  for (const x of list){
    const ex = trucks.find(t => t.no === x.no);
    const o = {...(ex || {}), ...x, id: ex ? ex.id : uid(), updated: Date.now()};
    if (ex){ if (!x.last) o.last = ex.last; if (!x.next) o.next = ex.next; }
    await dbPut('trucks', o);
    const i = trucks.findIndex(t => t.id === o.id); if (i >= 0) trucks[i] = o; else trucks.push(o);
    if (++n % 25 === 0) setBk('Importing ' + n + ' / ' + list.length + ' …');
  }
  render(); setBk('✅ Imported ' + n + ' tankers from CSV.');
};

/* ---------- Google Drive backup ---------- */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
let token = null, tokExp = 0, tc = null, busy = false;
const cfgOK = () => CFG.GOOGLE_CLIENT_ID && !/PASTE/.test(CFG.GOOGLE_CLIENT_ID);
function setBk(t, err){ const b = $('bk'); b.textContent = t; b.className = 'bk' + (err ? ' err' : ''); }
async function showBk(){
  if (!cfgOK()) { setBk('Google Drive backup is not set up yet (add your Client ID in config.js — see README).'); return; }
  const t = await getMeta('lastBackup'), n = await getMeta('lastBackupCount');
  if (!t) { setBk('No backup yet. Tap “Backup now” to copy your data to Google Drive.', true); return; }
  const hrs = (Date.now() - t) / 36e5, d = new Date(t);
  setBk('Last backup: ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) + ' · ' + n + ' tankers' +
    (hrs > 24 ? ' — backup is due, tap “Backup now”.' : ' ✓'), hrs > 24);
}
function getToken(interactive){
  return new Promise((res, rej) => {
    if (token && Date.now() < tokExp - 60000) return res(token);
    if (!cfgOK()) return rej(new Error('Set GOOGLE_CLIENT_ID in config.js first (see README).'));
    if (!window.google || !google.accounts) return rej(new Error('Google sign-in did not load. Check the internet connection.'));
    if (!tc) tc = google.accounts.oauth2.initTokenClient({client_id: CFG.GOOGLE_CLIENT_ID, scope: SCOPE, callback: () => {}});
    tc.callback = r => { if (r.error) return rej(new Error('Google sign-in: ' + r.error));
      token = r.access_token; tokExp = Date.now() + (r.expires_in || 3600) * 1000; localStorage.setItem('gd_connected', '1'); res(token); };
    tc.error_callback = e => rej(new Error('Google sign-in was not completed (' + (e.type || 'closed') + ').'));
    tc.requestAccessToken({prompt: interactive ? (localStorage.getItem('gd_connected') ? '' : 'consent') : 'none'});
  });
}
async function gfetch(url, opt = {}){
  const {interactive, ...o} = opt;
  const t = await getToken(interactive);
  const r = await fetch(url, {...o, headers: {...(o.headers || {}), Authorization: 'Bearer ' + t}});
  if (r.status === 401) { token = null; throw new Error('Google sign-in expired. Tap “Backup now” again.'); }
  if (!r.ok) throw new Error('Drive error ' + r.status + ' ' + (await r.text()).slice(0, 140));
  return r;
}
const J = {'Content-Type':'application/json'};
async function ensureFolder(it){
  let id = await getMeta('folderId');
  if (id) { try { const j = await (await gfetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=id,trashed`, {interactive: it})).json();
      if (!j.trashed) return id; } catch(e){ if (!/ 404 /.test(e.message)) throw e; } }
  const q = encodeURIComponent("name='Tanker Backup' and mimeType='application/vnd.google-apps.folder' and trashed=false");
  const j = await (await gfetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`, {interactive: it})).json();
  if (j.files && j.files[0]) id = j.files[0].id;
  else id = (await (await gfetch('https://www.googleapis.com/drive/v3/files?fields=id', {method:'POST', interactive: it, headers: J,
    body: JSON.stringify({name:'Tanker Backup', mimeType:'application/vnd.google-apps.folder'})})).json()).id;
  await setMeta('folderId', id); return id;
}
async function upload(name, mime, blob, parent, existingId){
  const meta = existingId ? {name} : {name, parents: [parent]}, b = 'tt' + Math.random().toString(36).slice(2);
  const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${mime}\r\n\r\n`, blob, `\r\n--${b}--`]);
  const url = existingId ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&fields=id`
                         : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
  const r = await gfetch(url, {method: existingId ? 'PATCH' : 'POST', headers: {'Content-Type': 'multipart/related; boundary=' + b}, body});
  return (await r.json()).id;
}
const safe = s => String(s).replace(/[^\w\u0900-\u097F-]+/g, '_').slice(0, 40);

/* ---------- shared sync (all phones use the same Google account / "Tanker Backup" folder) ---------- */
async function findData(folder, it){          // newest data.json in the folder, or null
  const q = encodeURIComponent(`name='data.json' and '${folder}' in parents and trashed=false`);
  const j = await (await gfetch(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&fields=files(id)`, {interactive: it})).json();
  return j.files && j.files[0] ? j.files[0].id : null;
}
async function pullPhotos(t, it){             // download certificate / driver photos this phone does not have yet
  let miss = 0;
  for (const [pid, did] of [['photoId', 'photoDrive'], ['driverPhotoId', 'driverPhotoDrive']]){
    if (t[pid] && t[did] && !(await dbGet('photos', t[pid]))){
      try { const blob = await (await gfetch(`https://www.googleapis.com/drive/v3/files/${t[did]}?alt=media`, {interactive: it})).blob();
        await dbPut('photos', {id: t[pid], blob}); } catch(e){ miss++; }
    }
  }
  return miss;
}
// Merge what another phone saved: per tanker the newer edit wins; earlier days' check marks from both are kept; deletions are remembered.
async function mergeRemote(remote, it){
  const del = {...((await getMeta('deleted')) || {})}, rdel = remote.deleted || {};
  for (const k in rdel) del[k] = Math.max(del[k] || 0, rdel[k]);
  await setMeta('deleted', del);
  let changed = 0, miss = 0; const today = adKey();
  for (const l of [...trucks]) if (del[l.id] && del[l.id] > (l.updated || 0)) {
    await dbDel('trucks', l.id); if (l.photoId) await dbDel('photos', l.photoId); if (l.driverPhotoId) await dbDel('photos', l.driverPhotoId);
    trucks = trucks.filter(x => x.id !== l.id); changed++;
  }
  for (const r of remote.trucks || []){
    if (del[r.id] && del[r.id] > (r.updated || 0)) continue;
    const i = trucks.findIndex(x => x.id === r.id), l = trucks[i];
    if (!l){ miss += await pullPhotos(r, it); await dbPut('trucks', r); trucks.push(r); changed++; continue; }
    const rNewer = (r.updated || 0) > (l.updated || 0), win = rNewer ? r : l, lose = rNewer ? l : r;
    const old = {...(lose.checkLog || {})}; delete old[today];
    const merged = {...win, checkLog: {...old, ...(win.checkLog || {})}};
    if (!rNewer && JSON.stringify(merged.checkLog) === JSON.stringify(l.checkLog || {})) continue;
    if (rNewer) miss += await pullPhotos(merged, it);
    await dbPut('trucks', merged); trucks[i] = merged; changed++;
  }
  return {changed, miss};
}
let syncTimer = null;       // quiet sync a few seconds after any change, when Google sign-in is still valid
function autoSync(){
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { if (!busy && cfgOK() && localStorage.getItem('gd_connected') && token && Date.now() < tokExp - 60000) backupNow(false); }, 4000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) autoSync(); });

async function backupNow(it){
  if (busy) return; busy = true; $('bkNow').disabled = true;
  try {
    setBk('Signing in to Google…'); await getToken(it);
    const folder = await ensureFolder(it);
    const rid = await findData(folder, it);                       // shared data file (same Google account on every phone)
    if (rid){ setBk('Checking Drive for changes from other phones…'); const m = await mergeRemote(await (await gfetch(`https://www.googleapis.com/drive/v3/files/${rid}?alt=media`, {interactive: it})).json()); if (m.changed) render(); }
    if (!rid && !trucks.length) { setBk('Nothing to back up yet.'); return; }
    const todo = trucks.filter(t => t.photoId && !t.photoDrive); let n = 0;
    for (const t of todo){
      const p = await dbGet('photos', t.photoId); if (!p) continue;
      let pdf = p.blob;
      if (pdf.type !== 'application/pdf') { pdf = await imageToPdf(pdf); await dbPut('photos', {id:t.photoId, blob:pdf}); }
      t.photoDrive = await upload(safe(t.no) + '_' + t.photoId + '.pdf', 'application/pdf', pdf, folder);
      await dbPut('trucks', t); setBk('Uploading photos ' + (++n) + ' / ' + todo.length + ' …');
    }
    const todo2 = trucks.filter(t => t.driverPhotoId && !t.driverPhotoDrive); let n2 = 0;
    for (const t of todo2){
      const p = await dbGet('photos', t.driverPhotoId); if (!p) continue;
      t.driverPhotoDrive = await upload('driver_' + safe(t.no) + '_' + t.driverPhotoId + '.jpg', 'image/jpeg', p.blob, folder);
      await dbPut('trucks', t); setBk('Uploading driver photos ' + (++n2) + ' / ' + todo2.length + ' …');
    }
    setBk('Saving data file…');
    const blob = new Blob([JSON.stringify({app:'tanker-tracker', version:2, exportedAt:new Date().toISOString(), trucks, deleted: (await getMeta('deleted')) || {}})], {type:'application/json'});
    let fid = rid;
    try { fid = await upload('data.json', 'application/json', blob, folder, fid); }
    catch(e){ if (fid && / 404 /.test(e.message)) fid = await upload('data.json', 'application/json', blob, folder, null); else throw e; }
    await setMeta('dataFileId', fid); await setMeta('lastBackup', Date.now()); await setMeta('lastBackupCount', trucks.length);
    await showBk();
  } catch(e){ setBk('⚠ ' + (it ? e.message : 'Daily backup could not run on its own — tap “Backup now”. (' + e.message + ')'), true); }
  finally { busy = false; $('bkNow').disabled = false; }
}
$('bkNow').onclick = () => backupNow(true);

$('rest').onclick = async () => {
  if (busy) return;
  if (!await ask('Get changes from Google Drive?', 'This brings in tankers and photos saved from the other phone. For each tanker the newer edit wins, and nothing newer on this phone is overwritten.', 'Yes, get changes')) return;
  busy = true;
  try {
    setBk('Signing in to Google…'); await getToken(true);
    const folder = await ensureFolder(true), rid = await findData(folder, true);
    if (!rid) throw new Error('No backup found in the “Tanker Backup” folder.');
    const data = await (await gfetch(`https://www.googleapis.com/drive/v3/files/${rid}?alt=media`, {interactive: true})).json();
    const m = await mergeRemote(data, true);
    await setMeta('dataFileId', rid); render();
    setBk('✅ Done. ' + m.changed + ' tanker(s) updated from Drive.' + (m.miss ? ' ' + m.miss + ' photo(s) could not be downloaded.' : ''));
  } catch(e){ setBk('⚠ ' + e.message, true); }
  finally { busy = false; }
};

/* ---------- install button ---------- */
let dip = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); dip = e; $('inst').hidden = false; });
$('inst').onclick = async () => { if (!dip) return; dip.prompt(); await dip.userChoice; dip = null; $('inst').hidden = true; };
addEventListener('appinstalled', () => { $('inst').hidden = true; });

/* ---------- start ---------- */
(async function init(){
  try { trucks = await dbAll('trucks'); }
  catch(e){ setBk('⚠ This browser blocked local storage, so data cannot be saved. Try Chrome or Safari (not private mode).', true); }
  // one-time tidy: write the fixed route name on every tanker whose route was typed differently
  for (const t of trucks){ const c = canonRoute(t.route); if (c && c !== t.route){ t.route = c; t.updated = Date.now(); try { await dbPut('trucks', t); } catch(e){} } }
  render(); showBk();
  // Show a reminder popup on the day a truck reaches exactly 7 days before expiry.
  // The daily marker prevents the same popup reappearing on every app refresh.
  const dayKey = `${tb.y}-${tb.m}-${tb.d}`;
  smsQueue = trucks.filter(t => status(t).n === 7 && localStorage.getItem('sms7_' + t.id) !== dayKey);
  if (smsQueue.length) setTimeout(showNextSms, 450);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Automatic sync: every time the app opens it quietly merges with the shared Drive copy (if Google needs a tap, a reminder shows).
  if (cfgOK() && localStorage.getItem('gd_connected')){
    let tries = 0; const t = setInterval(() => { if (window.google && google.accounts) { clearInterval(t); backupNow(false); } else if (++tries > 20) clearInterval(t); }, 500);
  }
})();
