// ==UserScript==
// @name         Form Doldur
// @namespace    local.atv.form
// @version      3.4.7
// @description  Hasta kayıt ekranında pencere kapatma kodunu GitHub'dan yükler.
// @match        *://hbys.aydinism.gov.tr/hbys-web/desktop/desktop.html*
// @updateURL    none
// @downloadURL  none
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      api.github.com
// @connect      127.0.0.1
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  if (!['http:', 'https:'].includes(location.protocol)) return;

  // Bu izin yalnızca bu tarayıcıda saklanır; adres GitHub isteğine eklenmez.
  const permissionKey = 'form-doldur:enabled:' + location.origin + location.pathname;
  const defaultEnabled = location.hostname === 'hbys.aydinism.gov.tr' &&
    location.pathname === '/hbys-web/desktop/desktop.html';
  if (!defaultEnabled) return;
  const enabled = GM_getValue(permissionKey, defaultEnabled) === true;

  GM_registerMenuCommand(
    enabled ? 'Bu sayfada Form Doldur’u kapat' : 'Bu sayfada Form Doldur’u etkinleştir',
    () => {
      GM_setValue(permissionKey, !enabled);
      alert(enabled
        ? 'Bu sayfada Form Doldur kapatıldı. Açık düğmeleri kaldırmak için sayfayı yenile.'
        : 'Bu sayfada Form Doldur etkinleştirildi. Sayfayı yenile. Bu formun doldurma kodu ayrıca hazırlanmalıdır.');
    }
  );
  const doctorSettingKey = 'form-doldur:duty-doctor';
  const doctorSettings = {
    getLinkTestConfig: () => ({
      role: GM_getValue('form-doldur:link-test-role', ''),
      keyConfigured: /^[a-f0-9]{64}$/u.test(GM_getValue('form-doldur:link-test-key', ''))
    }),
    compareLinkFields: data => new Promise((resolve, reject) => {
      const key = GM_getValue('form-doldur:link-test-key', '');
      const role = GM_getValue('form-doldur:link-test-role', '');
      if (!/^[a-f0-9]{64}$/u.test(key) || !['registration', 'outpatient'].includes(role)) {
        reject(new Error('Bağlantı testi için profil görevi ve yerel anahtar ayarlanmalı.'));
        return;
      }
      GM_xmlhttpRequest({
        method: 'POST', url: 'http://127.0.0.1:8876/compare',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        data: JSON.stringify({ role, client: data.client, tc: data.tc, encounter: data.encounter }),
        timeout: 4000, anonymous: true,
        onload: response => {
          try {
            if (response.status !== 200) throw new Error(response.status === 401 ?
              'Yerel bağlantı anahtarı uyuşmuyor.' : 'Yerel program isteği kabul etmedi.');
            const value = JSON.parse(response.responseText);
            if (value.mode !== 'snapshot_only') throw new Error('Beklenen test programı yanıtı alınamadı.');
            resolve(value);
          } catch (error) { reject(error); }
        },
        onerror: () => reject(new Error('Yerel programla bağlantı kurulamadı. BASLAT dosyası açık mı?')),
        ontimeout: () => reject(new Error('Yerel program yanıt vermedi.'))
      });
    }),
    getDutyDoctor: () => {
      const stored = GM_getValue(doctorSettingKey, 'Sevgi Sever');
      if (typeof stored !== 'string' || /[\r\n]/u.test(stored)) {
        throw new Error('Nöbetçi doktor ayarını menüden yeniden gir.');
      }
      const name = stored.replace(/\s+/g, ' ').trim();
      if (!name || name.length > 120) throw new Error('Geçerli bir nöbetçi doktor adı gir.');
      return name;
    }
  };
  GM_registerMenuCommand('Nöbetçi doktoru değiştir', () => {
    let current = '';
    try { current = doctorSettings.getDutyDoctor(); } catch (_) {}
    const input = prompt('Doktorun listede görünen tam adını yaz. Bu ayar yalnızca bu Chrome profilinde saklanır.', current);
    if (input === null) return;
    const name = input.replace(/\s+/g, ' ').trim();
    if (!name || name.length > 120 || /[\r\n]/u.test(input)) {
      alert('Ad boş bırakılamaz ve tek satır olmalıdır. Önceki ayar korundu.');
      return;
    }
    GM_setValue(doctorSettingKey, name);
    alert('Nöbetçi doktor: ' + name + '. Alt+1, Alt+2 ve Alt+3 bu doktoru kullanacak. Sayfayı yenilemene gerek yok.');
  });

  GM_registerMenuCommand('Bağlantı testi: yerel anahtarı gir', () => {
    const value = prompt('BASLAT penceresindeki 64 karakterlik yerel anahtarı yapıştır. Buraya hasta bilgisi girme.');
    if (value === null) return;
    const key = value.trim();
    if (!/^[a-f0-9]{64}$/u.test(key)) { alert('Yerel anahtar geçersiz. Eski ayar korundu.'); return; }
    GM_setValue('form-doldur:link-test-key', key);
    alert('Yerel test anahtarı kaydedildi. Sayfayı yenilemene gerek yok.');
  });
  for (const [role, label] of [['registration', 'Hasta Kabul'], ['outpatient', 'Poliklinik']]) {
    GM_registerMenuCommand('Bağlantı testi: bu profil ' + label, () => {
      GM_setValue('form-doldur:link-test-role', role);
      alert('Bu profil ' + label + ' olarak ayarlandı. Ctrl+Alt+1 yalnızca eşleştirme testi yapacak.');
    });
  }

  if (!enabled) return;
  if (document.getElementById('a101-form-doldur') ||
      document.getElementById('a101-form-loader')) return;

  (()=>{
  'use strict';
  // Anahtar yalnızca kişisel Windows paketinde gömülür.
  const packageKey = '';
  function call(path,data='',serial=0){
   const localKey = packageKey || GM_getValue('form-doldur:link-test-key', '');
   if(!/^[0-9a-f]{64}$/.test(localKey)) return Promise.reject('Yerel test anahtarı eksik');
   return new Promise((resolve,reject)=>GM_xmlhttpRequest({
   method:'POST',url:'http://127.0.0.1:18477/'+path,redirect:'error',anonymous:true,timeout:3000,
   headers:{Authorization:'Bearer ' + localKey,'X-Serial':String(serial)},data,
   onload:r=>{if(r.status!==200)return reject(r.status===409?'Önceki test bekliyor':'EXE ve betik paketini kontrol et');
   try{resolve(JSON.parse(r.responseText))}catch{reject('Yanıt geçersiz')}},
   onerror:()=>reject('EXE bağlantısı yok'),ontimeout:()=>reject('EXE yanıt vermedi')
   }));
  }
  const visible=e=>e.getClientRects().length&&e.ownerDocument.defaultView.getComputedStyle(e).visibility==='visible';
  const all=(d,q)=>Array.from(d.querySelectorAll(q)).filter(visible);
  function docs(d){
   return [d,...all(d,'iframe,frame').flatMap(f=>f.contentDocument?docs(f.contentDocument):[])];
  }
  function field(right) {
    const found = new Set();
    const selector = 'input[name="kodu"]';
    const add = e => {
      if (e?.matches(selector) && e.readOnly && visible(e)) found.add(e);
    };
    for (const d of docs(document)) {
      const pol = all(d, 'input[name="pol.triaj"]').length;
      if (right) {
        if (pol === 1) all(d, selector).forEach(add);
        continue;
      }
      // Kayıt sonrası kilitlenen alanlar da görünebilir.
      if (pol) continue;
      const registration = all(d, 'input[name="acilGelisSekli"],input[name="triaj"]').length ||
        all(d, '.x-tab, [role="tab"], span').some(e => /^Sevk Listesi$/iu.test(e.textContent.trim()));
      if (!registration) continue;
      for (const label of all(d, 'label,.x-form-item-label,td,th,span')) {
        const name = label.textContent.toLocaleLowerCase('tr-TR').replace(/[\s.:*]/gu, '');
        if (!['işlemno','işlemnumarası'].includes(name)) continue;
        const id = label.getAttribute('for');
        if (id) add(d.getElementById(id));
        label.closest('.x-form-item,.x-field')?.querySelectorAll(selector).forEach(add);
      }
    }
    if (!found.size) throw right ? 'Poliklinik · İşlem No bulunamadı' : 'Hasta Kayıt · İşlem No etiketi veya alanı bulunamadı';
    if (found.size > 1) throw 'Birden fazla İşlem No alanı bulundu · Test durdu';
    return [...found][0];
  }
  function number(e){
   const n=e.value.trim();
   if(!/^[0-9]{1,20}$/.test(n))throw 'İşlem No bekleniyor';
   return n;
  }
  const panel=document.createElement('div');
  panel.style.cssText='position:fixed;right:12px;bottom:80px;background:#133044;color:white;padding:10px;border-radius:8px;font:14px Arial;z-index:2147483647';
  const msg=document.createElement('span'),close=document.createElement('button');
  close.textContent='×';close.style.marginLeft='10px';
  panel.append(msg,close);
  let token=0;
  close.onclick=()=>{token++;panel.remove()};
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  async function start(right){
   const t=++token;
   const show=s=>{if(t===token)msg.textContent='TEST · '+s};
   document.body.append(panel);
   show('Bağlanıyor');
   try{
   const f=field(right);
   if(!right){
   const n=number(f);
   if(!confirm('HBYS kaydı tamamlandı mı? Yalnızca İşlem No bu bilgisayardaki eşleme testine gönderilecek.'))return close.click();
   if(field(false)!==f||number(f)!==n)throw 'Başvuru değişti';
   await call('send',n);show('Gönderildi · 90 saniye geçerli');return;
   }
   show('Bildirim bekleniyor');
   let id=0,last='';
   const deadline=Date.now()+180000;
   while(t===token){
   if(Date.now()>deadline)throw "Test süresi doldu";
   const state=await call('status');
   if(t!==token)return;
   if(!state.live&&id)throw 'Test sona erdi';
   if(state.live&&state.serial!==id){
   id=state.serial;
   const d=f.ownerDocument;
   if(field(true)!==f)throw 'Ekran değişti';
   const buttons=all(d,'.x-btn,button,[role="button"]').filter(e=>/^sorgula$/i.test(e.textContent.trim()))
   .map(e=>e.closest('.x-btn')||e);
   const unique=[...new Set(buttons)];
   if(!document.hidden&&unique.length===1&&!unique[0].matches(':disabled,.x-item-disabled,[aria-disabled=true]')&&!all(d,'.x-window,[role=dialog],.x-mask').length&&!d.activeElement?.matches('input,textarea,[contenteditable=true]')){
   unique[0].click();show('Sorgula tıklandı · Başvuruyu seç');
   }else show('Sorgula’ya bas ve başvuruyu seç');
   await delay(900);
   }
   if(id&&t===token){
   if(field(true)!==f)throw 'Ekran değişti';
   const n=f.value.trim();
   if(n!==last&&/^[0-9]{1,20}$/.test(n)){
   await delay(450);
   if(t!==token)return;
   if(field(true)===f&&f.value.trim()===n){
   const result=await call('check',n,id);
   if(result.match&&field(true)===f&&f.value.trim()===n){
   show('İşlem No eşleşti · Test bitti');return;
   }
   last=n;show('Eşleşmedi · Doğru başvuruyu seç');
   }
   }else if(!n)last='';
   }
   await delay(800);
   }
   }catch(e){show(typeof e==='string'?e:'Test durdu')}
  }
  // Otomatik karşılaştırma yalnızca bu profilde yerel anahtar varsa çalışır.
  const enabledHere = () => GM_getValue('form-doldur:auto-match', true) &&
    /^[a-f0-9]{64}$/.test(GM_getValue('form-doldur:link-test-key', ''));
  let manual = false;
  let generation = 0;
  let hide;
  function notice(text) {
    if (manual) return;
    clearTimeout(hide);
    document.body.append(panel);
    msg.textContent = 'Eşleme · ' + text;
    hide = setTimeout(() => panel.remove(), 12000);
  }
  GM_registerMenuCommand('Otomatik eşlemeyi aç / kapat', () => {
    const on = !GM_getValue('form-doldur:auto-match', true);
    GM_setValue('form-doldur:auto-match', on);
    generation++;
    if (!on) waiting.length = 0;
    notice(on ? 'Açık' : 'Kapalı');
  });

  const normalize = text => text.toLocaleLowerCase('tr-TR').replace(/[\s.:*]/gu, '');
  function referral(doc, unit) {
    const grids = all(doc, '.x-grid,.x-grid-panel').filter(grid => {
      const headers = all(grid, '.x-column-header-text,[role=columnheader]').map(h => normalize(h.textContent));
      return ['sevk tarihi','birim','sıra'].every(k => headers.includes(normalize(k)));
    });
    if (grids.length !== 1) return false;
    return all(grids[0], '.x-grid-row,.x-grid-item,.x-grid3-row,[role=row]').some(row => {
      const cells = all(row, '.x-grid-cell-inner,.x-grid3-cell-inner,[role=gridcell]').map(c =>
        c.textContent.trim().toLocaleLowerCase('tr-TR').replace(/\s+/gu, ''));
      return cells.some(c => c.startsWith(normalize(unit))) && cells.some(c => /^[1-9]\d*$/.test(c));
    });
  }
  const blocked = doc => all(doc, '.x-message-box,[role=alertdialog],[aria-modal=true],.x-mask,.x-mask-msg').length > 0;
  // EXE tek başvuru tutar. Bekleyen numaralar sadece bu sekmenin belleğindedir.
  const waiting = [];
  let sending = false;
  async function flush() {
    if (sending || manual || !waiting.length) return;
    if (!enabledHere()) { waiting.length = 0; return; }
    sending = true;
    const entry = waiting[0];
    try {
      if (Date.now() >= entry.until) {
        waiting.shift();
        notice('Sıradaki bildirimin süresi doldu · Elle kontrol et');
        return;
      }
      const state = await call('status');
      if (waiting[0] !== entry || manual || !enabledHere() || state.live || Date.now() >= entry.until) return;
      await call('send', entry.number);
      if (waiting[0] !== entry) return;
      waiting.shift();
      notice('İşlem No gönderildi' + (waiting.length ? ' · Bekleyen ' + waiting.length : ''));
    } catch (e) {
      if (!entry.warned) notice('Gönderim bekliyor · ' + (typeof e === 'string' ? e : 'EXE bağlantısı'));
      entry.warned = true;
    } finally {
      sending = false;
    }
  }
  function enqueue(number) {
    if (waiting.some(x => x.number === number)) return;
    if (waiting.length >= 10) return notice('Sıra dolu · Bu başvuruyu elle kontrol et');
    waiting.push({number, until: Date.now() + 180000});
    notice('Gönderim sırasında · ' + waiting.length);
    void flush();
  }
  setInterval(flush, 1400);

  // Seçimden önceki ekran değişiklikleri, yenileme sırasında geçici olarak
  // görüntülenen eski İşlem No ile doğru satırın karıştırılmasına yol açabilir.
  function selected(doc) {
    const rows = all(doc, '.x-grid-row-selected,.x-grid3-row-selected,.x-grid-item-selected')
      .filter(row => {
        const grid = row.closest('.x-grid,.x-grid-panel');
        if (!grid) return false;
        const columns = all(grid, '.x-column-header-text,[role=columnheader]').map(h => normalize(h.textContent));
        return columns.includes('kabul') && columns.includes('sevktarihi');
      });
    return rows.length === 1 ? rows[0] : null;
  }
  function selectionStamp(row) {
    return row ? [row, row.textContent] : [null, ''];
  }
  function sameRow(doc, stamp) {
    const row = selected(doc);
    return row === stamp[0] && (row?.textContent || '') === stamp[1];
  }
  doctorSettings.beforeRegistrationSave = (doc, unit) => {
    const session = ++generation;
    if (!enabledHere() || manual) return;
    try {
      const encounter = field(false);
      const patients = all(doc, 'input[name="tcKimlikNo"]');
      if (!patients.length) {
        for (const label of all(doc, 'label,.x-form-item-label')) {
          if (!['kimlikno','tckimlikno','kimliknumarası'].includes(normalize(label.textContent))) continue;
          const id = label.getAttribute('for');
          const input = id ? doc.getElementById(id) :
            label.closest('.x-form-item,.x-field')?.querySelector('input:not([type=hidden])');
          if (input?.matches('input') && visible(input) && !patients.includes(input)) patients.push(input);
        }
      }
      const patient = patients[0];
      // Kimlik değeri sadece aynı formu doğrulamak için bellekte kalır.
      const initial = patient?.value.trim();
      if (encounter.ownerDocument !== doc || encounter.value.trim() || patients.length !== 1 ||
          !initial || referral(doc, unit)) return () => notice('Yeni başvuru doğrulanamadı · Gönderilmedi');
      return async () => {
        const until = Date.now() + 15000;
        let candidate = '';
        let stable = 0;
        try {
          while (Date.now() < until) {
            await delay(250);
            if (session !== generation || manual || !enabledHere()) return;
            if (!patient.isConnected || !visible(patient) || patient.value.trim() !== initial ||
                !encounter.isConnected || !visible(encounter)) throw 'Form değişti · Gönderilmedi';
            const n = encounter.value.trim();
            if (!/^[1-9]\d{0,19}$/.test(n) || blocked(doc) || !referral(doc, unit)) {
              stable = 0;
              continue;
            }
            stable = n === candidate ? stable + 1 : 1;
            candidate = n;
            if (stable < 3) continue;
            if (field(false) !== encounter) throw 'Alan değişti · Gönderilmedi';
            enqueue(n);
            return;
          }
          notice('Kayıt doğrulanamadı · Gönderilmedi');
        } catch (error) {
          notice(typeof error === 'string' ? error : 'Gönderim durdu');
        }
      };
    } catch {
      return () => notice('İşlem No alanı doğrulanamadı');
    }
  };

  // Yalnızca yerel EXE dinlenir. Her bildirim için en fazla bir HBYS sorgusu.
  let incoming;
  let running = false;
  let offline = false;
  let lastInteraction = 0;
  const observed = new WeakSet();
  function observe(doc) {
    if (observed.has(doc)) return;
    observed.add(doc);
    const mark = event => { if (event.isTrusted) lastInteraction = Date.now(); };
    for (const type of ['keydown','pointerdown','input']) doc.addEventListener(type, mark, true);
  }
  function idle(doc) {
    return !blocked(doc) && doctorSettings.matchScreenIdle(doc) &&
      Date.now() - lastInteraction > 1400;
  }
  async function listen() {
    if (running || manual || !enabledHere() || !doctorSettings.matchScreenIdle) return;
    let f;
    try { f = field(true); } catch { return; }
    const d = f.ownerDocument;
    observe(d);
    const session = generation;
    const current = () => session === generation && !manual && enabledHere() && field(true) === f;
    running = true;
    try {
      const state = await call('status');
      offline = false;
      if (!current()) return;
      if (!state.live) {
        if (incoming && !incoming.done) notice('Süre doldu · Eşleşme doğrulanamadı');
        incoming = null;
        return;
      }
      if (incoming?.id !== state.serial) incoming = {id: state.serial};
      const item = incoming;
      if (item.done) return;
      if (!idle(d)) {
        if (!item.busy) notice('Bildirim var · Poliklinik ekranı bekleniyor');
        item.busy = true;
        return;
      }
      item.busy = false;
      if (!item.queried) {
        const buttons = all(d, '.x-btn,button,[role=button]').filter(e =>
          /^sorgula(\s*[[(]f\d+[)\]])?$/i.test(e.textContent.trim())).map(e => e.closest('.x-btn') || e);
        const unique = [...new Set(buttons)];
        item.queried = true;
        item.before = selectionStamp(selected(d));
        item.previous = f.value.trim();
        if (unique.length === 1 && !unique[0].closest('[disabled],.x-item-disabled,[aria-disabled=true]')) {
          unique[0].click();
          item.clicked = true;
          notice('Sorgula tıklandı');
        } else notice('Sorgula’ya bas ve başvuruyu seç');
        return;
      }
      const n = f.value.trim();
      if (!/^[1-9]\d{0,19}$/.test(n)) {
        item.last = '';
        if (!item.prompted) notice('Başvuruyu seç');
        item.prompted = true;
        return;
      }
      const row = selected(d);
      if (!row || (!sameRow(d, item.before) && item.previous === n && item.before[1] !== row.textContent)) {
        if (!item.prompted) notice('Listeden ilgili başvuruyu seç');
        item.prompted = true;
        return;
      }
      if (n === item.last) return;
      const stamp = selectionStamp(row);
      await delay(600);
      const ready = () => current() && f.value.trim() === n && sameRow(d, stamp) && idle(d);
      if (!ready()) return;
      const result = await call('check', n, item.id);
      if (result.serial !== item.id || !result.live) return;
      if (!ready()) {
        if (result.match) {
          item.done = true;
          notice('Seçim değişti · Eşleşme geçersiz');
        }
        return;
      }
      item.last = n;
      item.done = result.match === true;
      const prefix = item.clicked ? 'Sorgula tıklandı · ' : '';
      notice(prefix + (item.done ? '🟢 Başvuru eşleşti' : 'Eşleşmedi · İlgili başvuruyu seç'));
      if (item.done) {
        const expires = Date.now() + 12000;
        const check = setInterval(() => {
          if (!panel.isConnected || Date.now() > expires || manual || session !== generation ||
              !msg.textContent.includes('Başvuru eşleşti')) return clearInterval(check);
          if (!f.isConnected || f.value.trim() !== n || !sameRow(d, stamp)) {
            clearInterval(check);
            panel.remove();
          }
        }, 200);
      }
    } catch (error) {
      if (!offline) notice(typeof error === 'string' ? error : 'Bağlantıyı kontrol et');
      offline = true;
    } finally {
      running = false;
    }
  }
  setInterval(listen, 1200);
  setTimeout(() => {
    if (!GM_getValue('form-doldur:auto-match', true)) notice('Otomatik eşleme kapalı');
    else if (!enabledHere()) notice('Yerel anahtar eksik · Otomatik eşleme kapalı');
  }, 2500);
  async function manualTest(right) {
    if (manual) return;
    clearTimeout(hide);
    generation++;
    manual = true;
    try { await start(right); } finally { manual = false; }
  }
  GM_registerMenuCommand('Sağ ekran · Bir bildirim bekle ve Sorgula',()=>manualTest(true));
  GM_registerMenuCommand('Sol ekran · Kayıtlı başvuruyu karşılaştır',()=>manualTest(false));
  })();

  const status = document.createElement('button');
  status.id = 'a101-form-loader';
  status.type = 'button';
  status.textContent = 'Form Doldur yükleniyor…';
  status.disabled = true;
  status.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:2147483647;background:#000;color:#fff;border:0;border-radius:10px;padding:14px 20px;font:bold 16px Arial,sans-serif';
  document.body.appendChild(status);

  const fail = (message, label = 'Yüklenemedi · Sayfayı yenile') => {
    status.textContent = label;
    status.title = message;
    console.error('[Form Doldur]', message);
  };

  const start = Date.now();
  let finished = false;
  let request;
  // anonymous isteklerde tarayıcının timeout seçeneğine ek olarak süreyi kendimiz sınırla.
  const timer = setTimeout(() => {
    if (finished) return;
    finished = true;
    request?.abort();
    fail('GitHub bağlantısı 15 saniyede tamamlanamadı.');
  }, 15000);
  const finish = (callback) => (...args) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    callback(...args);
  };

  try {
    request = GM_xmlhttpRequest({
      method: 'GET',
      // Raw dosya adresi yerine Contents API: önbelleksiz güncel içerik iste.
      url: 'https://api.github.com/repos/oneraltintop/tampermonkey-formlar/contents/form-doldur.app.js?ref=main&t=' + start,
      headers: {
        Accept: 'application/vnd.github.raw+json',
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache'
      },
      nocache: true,
      revalidate: true,
      timeout: 15000,
      anonymous: true,
      onload: finish((response) => {
        if (response.status === 403 || response.status === 429) {
          fail('GitHub erişimi veya istek sınırı. HTTP ' + response.status,
            'GitHub erişimi sınırlı · Biraz bekle');
          return;
        }
        if (response.status !== 200) {
          fail('GitHub kodu alınamadı. HTTP ' + response.status);
          return;
        }
        try {
          const source = response.responseText;
          const version = typeof source === 'string' &&
            source.match(/^\/\/ Form Doldur uygulaması — sürüm ([0-9.]+)\r?\n/);
          if (!version) throw new Error('GitHub beklenen uygulama kodunu döndürmedi.');
          new Function('formDoldurSettings', source + '\n//# sourceURL=form-doldur.app.js')(doctorSettings);
          const button = document.getElementById('a101-form-doldur');
          if (!button) {
            fail('Bu sayfa için uygulama koduna henüz form desteği eklenmedi.',
              'Bu sayfa için form henüz hazırlanmadı');
            return;
          }
          button.title = 'Yükleyici 3.4.7 · Uygulama ' + version[1] +
            ' · ' + ((Date.now() - start) / 1000).toFixed(1) + ' sn';
          status.remove();
        } catch (error) {
          fail(error.message);
        }
      }),
      onerror: finish(() => fail('GitHub bağlantısı kurulamadı.')),
      ontimeout: finish(() => fail('GitHub bağlantısı zaman aşımına uğradı.'))
    });
  } catch (error) {
    finish(() => fail(error.message))();
  }
})();
