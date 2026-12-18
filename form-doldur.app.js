// Form Doldur uygulaması — sürüm 3.6.66
(() => {
  'use strict';
  if (!['http:', 'https:'].includes(location.protocol)) return;
  if (document.getElementById('a101-form-doldur')) return;

  // Yalnızca yerel menüden etkinleştirilmiş sayfalarda yükleyici bu kodu çalıştırır.
  // Başka pencere başlıkları ayrıca tanımlanmadan otomatik kapatılmaz.
  const normalize = text => text.replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
  const allowedTitles = new Set(['hasta geçmiş listesi']);
  // Yükleyicinin başlatmayı doğrulaması için görünmez işaret.
  const marker = document.createElement('span');
  marker.id = 'a101-form-doldur';
  marker.hidden = true;
  document.body.appendChild(marker);
  // Eski yükleyicinin mevcut dinleyicilerini ikinci kez başlatma.
  const setupPairing = doctorSettings => {
    const bridge = doctorSettings.matchBridge;
    if (!bridge) {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;right:14px;bottom:56px;z-index:2147483646;background:#153247;color:white;padding:12px;border-radius:8px;font:14px Arial;max-width:300px';
      const link = document.createElement('a');
      link.textContent = 'Form Doldur 3.4.8’e güncelle';
      link.href = 'https://raw.githubusercontent.com/oneraltintop/tampermonkey-formlar/main/form-doldur.user.js';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.style.cssText = 'color:white;text-decoration:underline;font-weight:bold';
      const close = document.createElement('button');
      close.textContent = '×';
      close.style.marginLeft = '12px';
      close.onclick = () => box.remove();
      box.append(link, close);
      if (!doctorSettings.getLinkTestConfig?.().keyConfigured) {
        const hint = document.createElement('div');
        hint.style.marginTop = '8px';
        hint.textContent = 'EXE kullanıyorsan güncellemeden önce yerel anahtarı bu profilde kaydet.';
        box.append(hint);
      }
      document.body.append(box);
      return;
    }
    const call = bridge.call;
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
    const enabledHere = () => bridge.enabled() &&
      doctorSettings.getLinkTestConfig().keyConfigured;
    let manual = false;
    let generation = 0;
    let hide;
    function notice(text) {
      if (manual) return;
      clearTimeout(hide);
      document.body.append(panel);
      panel.querySelector('[data-reload-review]')?.remove();
      msg.textContent = 'Eşleme · ' + text;
      hide = setTimeout(() => panel.remove(), 12000);
    }
    bridge.menu('Otomatik eşlemeyi aç / kapat', () => {
      const on = !bridge.enabled();
      bridge.setEnabled(on);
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
        await call('send', '0'); // Selection signal only, no encounter identifier.
        if (waiting[0] !== entry) return;
        waiting.shift();
        notice('Seçim bildirimi gönderildi' + (waiting.length ? ' · Bekleyen ' + waiting.length : ''));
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
    const reloadKey = 'form-doldur:pol-reload';
    const edited = new Set();
    // Keep the pre-edit value only in memory, for the lifetime of the control.
    const original = new WeakMap();
    const textControl = e => e.matches?.('textarea,input:not([type]),input[type=text],input[type=search]');
    const filterControl = e => e.matches?.('input[type=search]') ||
      e.closest?.('[role=search],.x-grid-filters-filtered,.x-grid-filter,.x-grid-header-ct,.x-form-search-trigger-wrap');
    const remember = event => {
      const e = event.target;
      if (event.isTrusted && textControl(e) && !edited.has(e)) original.set(e, e.value);
    };
    const trackEdit = event => {
      const e = event.target;
      if (!event.isTrusted || !e.matches?.('input,textarea,select,[contenteditable=true]') || filterControl(e)) return;
      if (original.has(e) && original.get(e) === e.value) edited.delete(e);
      else edited.add(e);
    };
    function editReason(doc) {
      for (const e of edited) {
        if (!e.isConnected || (original.has(e) && original.get(e) === e.value)) edited.delete(e);
        else if (e.ownerDocument === doc) return 'Düzenleme var · Form alanı değişti';
      }
      for (const el of doc.querySelectorAll('.x-form-dirty,.x-grid-dirty-cell')) {
        if (filterControl(el)) continue;
        if (el.matches('.x-grid-dirty-cell')) return 'Düzenleme var · Tablo satırı değişti';
        const fields = el.matches('input,textarea,select') ? [el] : [...el.querySelectorAll('input,textarea,select')];
        // Ext JS marks display values dirty when binding an encounter.
        // Keep editable widgets (including readonly combo inputs) protected.
        const interactive = '[contenteditable=true],[role=combobox],.x-form-trigger:not(.x-form-trigger-hidden),[role=checkbox]';
        if (!el.matches(interactive) && !el.querySelector(interactive)) {
          if (!fields.length && el.matches('.x-form-display-field,.x-displayfield')) continue;
          if (fields.length && fields.every(e => filterControl(e) ||
              e.matches('input[readonly]:not([type=checkbox]):not([type=radio]):not([type=hidden]),input:disabled:not([type=hidden])'))) continue;
        }
        return 'Düzenleme var · HBYS formu değişti';
      }
      return '';
    }
    const observed = new WeakSet();
    function observe(doc) {
      if (observed.has(doc)) return;
      observed.add(doc);
      doc.addEventListener('focusin', remember, true);
      doc.addEventListener('beforeinput', remember, true);
      doc.addEventListener('input', trackEdit, true);
      doc.addEventListener('change', trackEdit, true);
      const mark = event => {
        if (!event.isTrusted) return;
        if (event.type === 'keydown' && ['Alt','Control','Shift','Meta','F5'].includes(event.key)) return;
        lastInteraction = Date.now();
      };
      for (const type of ['keydown','pointerdown','input']) doc.addEventListener(type, mark, true);
    }
    observe(document);
    function idle(doc) {
      return !doctorSettings.matchWaitReason(doc, true) &&
        Date.now() - lastInteraction > 1400;
    }
    // Only the admission column can identify a pending row. Never infer it
    // from triage, list position, the name colour or an arbitrary red icon.
    function admission(row) {
      const grid = row.closest('.x-grid,.x-grid-panel');
      if (!grid || !isOutpatientPatientGrid(grid)) return 'unknown';
      const headers = all(grid, '.x-column-header-text,[role=columnheader]')
        .filter(h => normalize(h.textContent) === 'kabul')
        .map(h => h.closest('.x-column-header,[role=columnheader]') || h);
      const unique = [...new Set(headers)];
      if (unique.length !== 1) return 'unknown';
      const bounds = unique[0].getBoundingClientRect();
      const center = bounds.left + bounds.width / 2;
      const cells = all(row, 'td,.x-grid-cell,.x-grid3-cell,[role=gridcell]').filter(cell => {
        const rect = cell.getBoundingClientRect();
        return rect.left <= center && rect.right > center && !cell.querySelector('td,[role=gridcell]');
      });
      if (cells.length !== 1) return 'unknown';
      const cell = cells[0];
      const flags = new Set();
      for (const e of [cell, ...all(cell, '*')]) {
        const labels = ['title','aria-label','data-qtip','alt'].map(k => e.getAttribute(k) || '');
        if (e === cell) labels.push(e.textContent);
        for (const label of labels.map(normalize)) {
          if (/^(kabulbekliyor|kabuledilmedi|kabulyapılmadı|kabulbekleyen|hayır)$/.test(label)) flags.add('pending');
          if (/^(kabuledildi|kabulyapıldı|evet)$/.test(label)) flags.add('accepted');
        }
        const icon = [e.getAttribute('class'), e.getAttribute('src'),
          docStyle(e).backgroundImage].join(' ').toLowerCase();
        if (/(^|[^a-z])(red|kirmizi|kırmızı|bulletred)([^a-z]|$)/.test(icon)) flags.add('pending');
        if (/(^|[^a-z])(green|yesil|yeşil|bulletgreen)([^a-z]|$)/.test(icon)) flags.add('accepted');
      }
      return flags.size === 1 ? [...flags][0] : 'unknown';
    }
    const docStyle = e => e.ownerDocument.defaultView.getComputedStyle(e);
    const firstVisit = grid => shiftRows(grid)[0] || null;
    async function selectFirst(doc, grid, item, current) {
      const valid = () => current() && item.interaction === lastInteraction && grid.isConnected;
      try {
        await refreshShiftList(doc, grid, () => false, true, valid);
      } catch (error) {
        item.prompted = true;
        notice('Çift Shift · ' + error.message);
        return;
      }
      const until = Date.now() + 6500;
      let stable = null;
      while (Date.now() < until) {
        if (!current() || item.interaction !== lastInteraction || !grid.isConnected) return;
        if (grid.getAttribute('aria-busy') === 'true' ||
            patientListCovered(grid)) {
          stable = null;
        } else {
          const row = firstVisit(grid);
          if (row) {
            if (!stable || stable.row !== row || stable.text !== row.textContent) {
              stable = {row, text:row.textContent, since:Date.now()};
            } else if (Date.now() - stable.since >= 350 && idle(doc)) {
              const state = await call('status');
              if (!state.live || state.serial !== item.id || !current() || !idle(doc) ||
                  item.interaction !== lastInteraction || firstVisit(grid) !== row ||
                  row.textContent !== stable.text || pairingGrids(doc)[0] !== grid) return;
              item.target = selectionStamp(row);
              item.before = selectionStamp(selected(doc));
              item.previous = field(true).value.trim();
              clickVisitRow(doc, row);
              notice('Çift Shift · İlk satıra tıklandı');
              return;
            }
          } else stable = null;
        }
        await delay(100);
      }
      item.prompted = true;
      notice('F5 sonrası ilk satır bulunamadı · Başvuruyu elle seç');
    }

    let review = null;
    function offerReview(doc, stamp, encounterField, encounter, session, auto = false) {
      const row = stamp[0];
      const status = admission(row);
      if (status !== 'pending') {
        msg.textContent += status === 'accepted' ? ' · Kabul edilmiş, atlandı' : ' · Kabul durumu belirsiz, işlem yapılmadı';
        return;
      }
      const button = document.createElement('button');
      button.textContent = 'Alt+4 işlemini incele';
      button.style.cssText = 'margin-left:10px;padding:6px 10px;cursor:pointer';
      const until = Date.now() + 45000;
      const valid = () => {
        try {
          return session === generation && !manual && enabledHere() && Date.now() < until &&
            panel.isConnected && field(true) === encounterField && encounterField.value.trim() === encounter &&
            sameRow(doc, stamp) && admission(row) === 'pending' &&
            !maskOver(encounterField) && !doctorSettings.matchWaitReason(doc, true);
        } catch { return false; }
      };
      const cancel = () => {
        clearInterval(timer);
        button.remove();
        panel.remove();
        review = null;
      };
      const updateReview = () => {
        if (!valid()) return cancel();
        button.disabled = !doctorSettings.matchScreenIdle(doc);
        if (auto && !button.disabled && !document.hidden && document.hasFocus()) return launch();
        button.textContent = button.disabled ? 'Alt+4 bekliyor · Panel yükleniyor' : 'Alt+4 işlemini incele';
      };
      const timer = setInterval(updateReview, 250);
      clearTimeout(hide);
      panel.insertBefore(button, close);
      const launch = () => {
        const approved = valid() && doctorSettings.matchScreenIdle(doc);
        cancel();
        if (!approved) return notice('Seçim değişti · İşlem yapılmadı');
        void runOutpatient({doc, row, encounterField, encounter, paired:true, unverified:auto,
            sent: () => notice('Kaydet tıklandı · Sonucu HBYS’de kontrol et'),
          pending: () => sameRow(doc, stamp) && admission(row) === 'pending' &&
            enabledHere() && session === generation && Date.now() < until && !doctorSettings.matchPopup(doc)});
      };
      review = {launch, cancel};
      button.onclick = event => { if (event.isTrusted) launch(); };
      updateReview();
    }
    doctorSettings.reviewPair = event => {
      if (!review) return false;
      if (event.isTrusted) review.launch();
      return true;
    };
    const versionLabel = '3.6.66 · ';
    let readyShown = false;
    let fieldWarning = '';
    const startup = Date.now();
    bridge.menu('Eşleme durumunu göster', async () => {
      const report = text => alert('Eşleme · ' + versionLabel + text);
      if (!bridge.enabled()) return report('Otomatik eşleme kapalı');
      if (!enabledHere()) return report('Yerel anahtar eksik');
      if (manual) return report('Elle test sürüyor');
      try {
        const state = await call('status');
        const connection = state.live ? 'EXE bağlı · Bildirim var' : 'EXE bağlı · Bildirim bekleniyor';
        let f;
        try { f = field(true); } catch (e) {
          return report(connection + ' · ' + (typeof e === 'string' ? e : 'Poliklinik ekranı okunamadı'));
        }
        const reason = doctorSettings.matchWaitReason?.(f.ownerDocument, true);
        report(connection + ' · ' + (reason || 'Poliklinik tanındı'));
      } catch (e) { report(typeof e === 'string' ? e : 'Bağlantıyı kontrol et'); }
    });
    async function listen() {
      if (review || running || manual || !enabledHere() || !doctorSettings.matchScreenIdle) return;
      let f;
      try { f = field(true); } catch (error) {
        readyShown = false;
        if (Date.now() - startup > 6000 && !fieldWarning &&
            docs(document).some(doc => all(doc, 'input[name="pol.triaj"]').length || pairingGrids(doc).length)) {
          fieldWarning = typeof error === 'string' ? error : 'Poliklinik ekranı okunamadı';
          notice(versionLabel + fieldWarning);
        }
        return;
      }
      fieldWarning = '';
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
          sessionStorage.removeItem(reloadKey);
          if (incoming && !incoming.done) notice('Süre doldu · Eşleşme doğrulanamadı');
          else if (!incoming && !readyShown) notice(versionLabel + 'Poliklinik · EXE bağlı · Bildirim bekleniyor');
          readyShown = true;
          incoming = null;
          return;
        }
        if (!Number.isSafeInteger(state.serial) || state.serial < 1) {
          notice('EXE bildirim numarası geçersiz');
          return;
        }
        if (incoming?.id !== state.serial) {
          // Remember the notification before any wait, including a manual F5 during that wait.
          const token = String(state.serial);
          const resumed = sessionStorage.getItem(reloadKey) === token;
          sessionStorage.setItem(reloadKey, token);
          incoming = {id: state.serial, resumed};
        }
        const item = incoming;
        if (item.done) return;
        if (item.awaitReload) {
          if (!item.warned && Date.now() - item.awaitReload > 5000) {
            notice('Yenileme tamamlanmadı · İşini bitirince F5 yap');
            item.warned = true;
          }
          return;
        }
        const reason = doctorSettings.matchWaitReason(d, true) ||
          (Date.now() - lastInteraction <= 1400 ? 'Kullanıcı işlemi bekleniyor' : '');
        if (reason) {
          if (item.busy !== reason) notice((item.resumed ? 'F5 algılandı · ' : 'Bildirim var · ') + reason);
          item.busy = reason;
          return;
        }
        item.busy = '';
        if (!item.queried) {
          if (!item.resumed) {
            const edit = editReason(d) || (d !== document && editReason(document));
            if (edit) {
              if (item.edit !== edit || !panel.isConnected || !panel.querySelector('[data-reload-review]')) {
                notice(edit);
                clearTimeout(hide);
                const resume = document.createElement('button');
                resume.type = 'button';
                resume.dataset.reloadReview = '1';
                resume.style.marginLeft = '10px';
                resume.textContent = 'Yenilemeyi incele';
                panel.insertBefore(resume, close);
                resume.onclick = async event => {
                  if (!event.isTrusted || item !== incoming || item.awaitReload || !current()) return;
                  if (!confirm('F5 kaydedilmemiş değişiklikleri silebilir. Kaydedilecek iş kalmadığını kontrol ettin mi? Tamam ile sayfa yenilenir.')) return;
                  try {
                    const check = await call('status');
                    if (item !== incoming || !current() || !check.live || check.serial !== item.id ||
                        item.awaitReload || doctorSettings.matchWaitReason(d, true)) {
                      return notice('Ekran veya bildirim değişti · Yenilenmedi');
                    }
                    item.awaitReload = Date.now();
                    window.location.reload();
                  } catch { notice('Bildirim doğrulanamadı · Yenilenmedi'); }
                };
              }
              item.edit = edit;
              return;
            }
            item.awaitReload = Date.now();
            notice('Poliklinik yenileniyor');
            window.location.reload();
            return;
          }
          const grid = pairingGrids(d)[0];
          item.interaction = lastInteraction;
          item.queried = true;
          item.before = selectionStamp(selected(d));
          item.previous = f.value.trim();
          item.clicked = true;
          item.queryLabel = 'F5';
          notice('F5 · Çift Shift · Liste yenileniyor');
          await selectFirst(d, grid, item, current);
          // Acknowledge only a selection signal. Older senders still require matching.
          const ack = await call('check', '0', item.id);
          if (ack.match && ack.serial === item.id) {
            item.done = true;
            if (!item.target || !current()) return;
            const stable = () => current() && sameRow(d, item.target) &&
              firstVisit(grid) === item.target[0] && item.interaction === lastInteraction;
            const until = Date.now() + 6500;
            while (Date.now() < until) {
              await delay(250);
              if (!current() || item.interaction !== lastInteraction) return;
              if (!stable()) continue;
              const n = f.value.trim();
              if (!/^[1-9]\d{0,19}$/.test(n) || maskOver(f) ||
                  (item.previous === n && item.before[0] !== item.target[0])) continue;
              await delay(600);
              if (!stable() || f.value.trim() !== n || !idle(d)) continue;
              notice('İlk satır seçildi · Hastayı doğrula');
              offerReview(d, item.target, f, n, session, true);
              return;
            }
            notice(stable() ? 'İlk satır seçildi · Hasta bilgileri hazır değil' :
              'Seçim doğrulanamadı · Hastayı elle seç');
          }
          return;
        }
        // Yenileme veya seçim başarısızsa yalnızca bilinçli elle seçimden sonra karşılaştır.
        if (item.clicked && item.interaction === lastInteraction &&
            (!item.target || !sameRow(d, item.target))) {
          if (!item.prompted) notice('İlk satır doğrulanamadı · Başvuruyu elle seç');
          item.prompted = true;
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
        if (!row || (item.previous === n && item.before[1] !== row.textContent)) {
          if (!item.prompted) notice('Listeden ilgili başvuruyu seç');
          item.prompted = true;
          return;
        }
        if (maskOver(f)) {
          notice('İşlem No alanı örtülü');
          return;
        }
        if (n === item.last) return;
        const stamp = selectionStamp(row);
        await delay(600);
        const ready = () => current() && !maskOver(f) && f.value.trim() === n && sameRow(d, stamp) && idle(d);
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

        const prefix = item.clicked ? item.queryLabel + ' · ' : '';
        notice(prefix + (item.done ? '🟢 Başvuru eşleşti' : 'Eşleşmedi · İlgili başvuruyu seç'));
        if (item.done) {
          offerReview(d, stamp, f, n, session);
          if (review) return;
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
        readyShown = false;
      } finally {
        running = false;
      }
    }
    setInterval(listen, 1200);
    setTimeout(() => {
      if (!bridge.enabled()) notice('Otomatik eşleme kapalı');
      else if (!enabledHere()) notice('Yerel anahtar eksik · Otomatik eşleme kapalı');
    }, 2500);
    async function manualTest(right) {
      review?.cancel();
      if (manual) return;
      clearTimeout(hide);
      generation++;
      manual = true;
      try { await start(right); } finally { manual = false; }
    }
    bridge.menu('Sağ ekran · Bir bildirim bekle ve Sorgula',()=>manualTest(true));
    bridge.menu('Sol ekran · Kayıtlı başvuruyu karşılaştır',()=>manualTest(false));
  };
  if (typeof formDoldurSettings === 'object' && formDoldurSettings) setupPairing(formDoldurSettings);

  const attempted = new WeakSet();
  const visible = element => element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility !== 'hidden';

  const scan = () => {
    document.querySelectorAll('.x-window, [role="dialog"], .ui-dialog').forEach(dialog => {
      if (!visible(dialog)) { attempted.delete(dialog); return; }
      if (attempted.has(dialog)) return;
      const heading = dialog.querySelector('.x-window-header-text, .x-title-text, .ui-dialog-title');
      const labelled = (dialog.getAttribute('aria-labelledby') || '').split(/\s+/)
        .filter(Boolean).map(id => document.getElementById(id)?.textContent || '').join(' ');
      const title = heading?.textContent || labelled || dialog.getAttribute('aria-label') || '';
      if (!allowedTitles.has(normalize(title))) return;
      const close = dialog.querySelector(
        '.x-window-header .x-tool-close, .x-window-header .x-tool img.x-tool-close, ' +
        '.ui-dialog-titlebar-close, button[aria-label="Kapat"], button[aria-label="Close"]'
      );
      if (!close || !visible(close) || close.closest('[aria-disabled="true"], [disabled]')) return;
      attempted.add(dialog);
      close.click();
    });
  };
  // Dinamik açılan ve yeniden gösterilen pencereleri de kontrol et.
  setInterval(scan, 750);
  scan();

  // Alt+Shift+T: yalnızca istenen alanların teknik yapısını yerel olarak göster.
  const diagnosticTargets = [
    ['acil-gelis', /^(acil )?geliş şekli$/u],
    ['triaj', /^triaj( kodu)?$/u],
    ['birim', /^birim$/u],
    ['doktor', /^doktor$/u],
    ['doktor-notlari', /^doktor notları$/u],
    ['tani-arama', /^arama$/u],
    ['makro-kodu', /^makro\s*kodu$/u],
    ['tedavi', /^tedavi$/u],
    ['cikis-sekli', /^çıkış şekli$/u],
    ['cikis-tarihi', /^çıkış tarihi?$/u],
    ['sarf-depo', /^depo( adı)?$/u],
    ['sarf-malzeme', /^(malzeme|ilaç)( adı| kodu)?$/u],
    ['sarf-miktar', /^miktar$/u]
  ];
  const cleanLabel = text => normalize(text).replace(/[:*]+$/g, '').trim();
  const technical = text => (text || '').slice(0, 160)
    .replace(/\d{6,}/g, '[uzun-numara]');
  const describe = element => ({
    tag: element.tagName.toLowerCase(),
    id: technical(element.id),
    name: technical(element.getAttribute('name')),
    role: technical(element.getAttribute('role')),
    type: technical(element.getAttribute('type')),
    classes: technical(typeof element.className === 'string' ? element.className : ''),
    controls: technical(element.getAttribute('aria-controls')),
    disabled: element.disabled === true
  });
  const technicalAncestors = element => {
    const path = [];
    let current = element;
    for (let depth = 0; current && depth < 14; depth++, current = current.parentElement) {
      path.push(describe(current));
    }
    return path;
  };
  const frameDocuments = () => {
    const found = [];
    const seen = new Set();
    const visit = (doc, path) => {
      if (seen.has(doc)) return;
      seen.add(doc);
      found.push({ doc, path });
      [...doc.querySelectorAll('iframe, frame')].forEach((frame, index) => {
        try {
          if (frame.contentDocument) visit(frame.contentDocument, path + '/' + index);
        } catch (_) { /* Farklı kaynaklı çerçevelere erişme. */ }
      });
    };
    visit(document, 'ana');
    return found;
  };
  // Açılır menü klavye kısayoluyla kapanırsa teknik yapıyı kısa süre bellekte tut.
  // Yalnızca sabit çıkış seçeneği/Bugün etiketleri; alan değerleri toplanmaz.
  const dischargePopupCache = new Map();
  const captureDischargePopups = () => {
    const now = Date.now();
    for (const [key, snapshot] of dischargePopupCache) {
      if (now - snapshot.capturedAt > 60000) dischargePopupCache.delete(key);
    }
    for (const { doc, path } of frameDocuments()) {
      const visible = element => element.getClientRects().length > 0 &&
        doc.defaultView.getComputedStyle(element).visibility !== 'hidden';
      const candidates = doc.querySelectorAll(
        '.x-boundlist-item, .x-combo-list-item, [role="option"], .x-menu-item-text, ' +
        '.x-datepicker .x-btn, .x-datepicker [role="button"], .x-datepicker button, .x-datepicker-today'
      );
      for (const element of candidates) {
        if (!visible(element)) continue;
        const text = cleanLabel(element.textContent || '');
        let target = null;
        if (/^haliyle çıkış(?:\s*\/\s*taburcu)?$/u.test(text)) target = 'haliyle-çıkış';
        if (/^(bugün|today)(?:\s|\(|$)/u.test(text)) target = 'bugün';
        if (!target) continue;
        const snapshot = {
          capturedAt: now, frame: path, target,
          element: describe(element), ancestors: technicalAncestors(element)
        };
        const key = path + ':' + target;
        dischargePopupCache.set(key, snapshot);
      }
    }
  };
  setInterval(captureDischargePopups, 400);

  const collectLinkBindings = (doc, path) => {
    const bindings = [];
    const seen = new Map();
    const aliases = new Map([
      ['kimlikno', 'kimlik-no'], ['tckimlikno', 'kimlik-no'],
      ['kimliknumarası', 'kimlik-no'], ['işlemno', 'islem-no'],
      ['işlemnumarası', 'islem-no'], ['başvuruno', 'basvuru-no'],
      ['başvurunumarası', 'basvuru-no'], ['protokolno', 'protokol-no'],
      ['protokolnumarası', 'protokol-no']
    ]);
    const visible = element => element?.isConnected && element.getClientRects().length > 0 &&
      doc.defaultView.getComputedStyle(element).visibility !== 'hidden';
    const add = (label, element, relation) => {
      if (!visible(element)) return;
      if (!seen.has(label)) seen.set(label, new Set());
      if (seen.get(label).has(element)) return;
      seen.get(label).add(element);
      bindings.push({
        frame: path, label, relation, ...describe(element),
        readonly: element.readOnly === true,
        ancestors: technicalAncestors(element)
      });
    };
    for (const label of doc.querySelectorAll('label, .x-form-item-label, td, th, span')) {
      if (!visible(label)) continue;
      const normalized = cleanLabel(label.textContent || '').replace(/[\s.:*]/gu, '');
      const target = aliases.get(normalized);
      if (!target) continue;
      const linked = label.getAttribute('for');
      if (linked) add(target, doc.getElementById(linked), 'label-for');
      const item = label.closest('.x-form-item, .x-field');
      item?.querySelectorAll('input:not([type="hidden"]), .x-form-display-field')
        .forEach(element => add(target, element, 'form-item'));
      const cell = label.matches('td, th') ? label : label.closest('td, th');
      const sibling = cell?.nextElementSibling || label.nextElementSibling;
      if (sibling) {
        const elements = [...sibling.querySelectorAll('input:not([type="hidden"]), .x-form-display-field')];
        if (elements.length) elements.forEach(element => add(target, element, 'adjacent-cell'));
        else add(target, sibling, 'adjacent-text');
      }
    }
    return bindings;
  };
  const isLinkProbeKey = event => event.ctrlKey && event.altKey &&
    !event.shiftKey && !event.metaKey && !event.getModifierState?.('AltGraph') &&
    (['Digit1', 'Numpad1'].includes(event.code) || event.key === '1' ||
      event.keyCode === 49 || event.keyCode === 97);

  const collectDiagnosisEditorStructure = (doc, path) => {
    const result = [];
    const visible = element => element?.getClientRects().length > 0 &&
      doc.defaultView.getComputedStyle(element).visibility !== 'hidden';
    const compact = text => normalize(text || '').replace(/[\s.:*]/gu, '');
    const seen = new Set();
    for (const grid of doc.querySelectorAll('.x-grid, .x-grid-panel')) {
      if (!visible(grid)) continue;
      const headers = [...grid.querySelectorAll('.x-column-header-text, [role="columnheader"]')];
      const labels = headers.map(header => compact(header.textContent));
      if (!labels.some(label => ['kodu', 'kod'].includes(label)) ||
          !labels.some(label => ['tanıadı', 'tanı'].includes(label))) continue;
      const controls = new Set();
      let parent = grid;
      for (let depth = 0; parent && depth < 5; depth++, parent = parent.parentElement) {
        for (const control of parent.querySelectorAll('a[role="button"], button, .x-btn, .x-tool, img')) {
          if (visible(control)) controls.add(control);
        }
        if (parent.matches('.x-window')) break;
      }
      const candidates = [...controls].slice(0, 50).map(control => {
        const tooltip = compact(control.getAttribute('aria-label') || control.getAttribute('data-qtip') ||
          control.getAttribute('title') || '');
        const known = ['sil', 'tanısil', 'kaldır', 'delete', 'remove'].includes(tooltip) ? tooltip : null;
        return {
          ...describe(control), knownAction: known,
          icons: [...control.querySelectorAll('.x-btn-icon-el, .x-tool-img, img')].map(describe).slice(0, 4),
          ancestors: technicalAncestors(control)
        };
      });
      if (seen.has(grid)) continue;
      seen.add(grid);
      result.push({
        frame: path, grid: describe(grid), ancestors: technicalAncestors(grid),
        headers: headers.map((header, index) => ({
          label: ['kodu', 'kod', 'tanıadı', 'tanı', 'adet', 'miktar', 'tanıtipi'].includes(labels[index])
            ? labels[index] : 'diğer-sütun',
          ...describe(header)
        })),
        selectedRows: [...grid.querySelectorAll('.x-grid-row-selected, .x-grid-item-selected')]
          .filter(visible).map(row => ({ ...describe(row), ancestors: technicalAncestors(row) })),
        controls: candidates
      });
    }
    return result;
  };
  const inspectFields = (linkOnly = false) => {
    document.getElementById('form-teknik-panel')?.remove();
    const report = { version: '3.6.66', fields: [], saveButtons: [], choices: [], actions: [], tabs: [], editors: [], diagnosisStructure: [], dischargeStructure: [], supplyStructure: [], supplyChoices: [], headerBindings: [], diagnosisEditorStructure: [], linkProbe: linkOnly };
    for (const { doc, path } of frameDocuments()) {
      report.headerBindings.push(...collectLinkBindings(doc, path));
      report.diagnosisEditorStructure.push(...collectDiagnosisEditorStructure(doc, path));
      const isVisible = element => element.getClientRects().length > 0 &&
        doc.defaultView.getComputedStyle(element).visibility !== 'hidden';
      const recorded = new Set();
      const addField = (label, element) => {
        if (!element || recorded.has(element) || !isVisible(element)) return;
        recorded.add(element);
        report.fields.push({ frame: path, label, ...describe(element) });
        if (label.startsWith('sarf-')) report.supplyStructure.push({ frame: path, target: label, ancestors: technicalAncestors(element) });
        if (label.startsWith('cikis-')) report.dischargeStructure.push({ frame: path, target: label, ancestors: technicalAncestors(element) });
      };
      for (const label of doc.querySelectorAll('label, .x-form-item-label, .x-form-cb-label')) {
        const target = diagnosticTargets.find(([, pattern]) =>
          pattern.test(cleanLabel(label.textContent || '')));
        if (!target || !isVisible(label)) continue;
        const linked = label.getAttribute('for');
        if (linked) addField(target[0], doc.getElementById(linked));
        const container = label.closest('.x-form-item, .x-field, .form-group') || label.parentElement;
        container?.querySelectorAll('input, textarea, select, button, [role="combobox"], .x-form-trigger')
          .forEach(element => addField(target[0], element));
      }
      for (const field of doc.querySelectorAll('input, textarea, select, [role="combobox"]')) {
        const target = diagnosticTargets.find(([, pattern]) =>
          pattern.test(cleanLabel(field.getAttribute('aria-label') || '')));
        if (target) addField(target[0], field);
      }
      for (const button of doc.querySelectorAll('button, [role="button"], .x-btn, input[type="submit"], input[type="button"]')) {
        // input.value dahil hiçbir alan değeri okunmaz.
        if (isVisible(button) && /^(kaydet|kaydet \[f\d+\]|kaydet \(f\d+\))$/u
          .test(cleanLabel(button.textContent || button.getAttribute('aria-label') || ''))) {
          report.saveButtons.push({ frame: path, label: 'kaydet', ...describe(button) });
        }
      }
      for (const action of doc.querySelectorAll('button, a[role="button"], .x-btn')) {
        if (!isVisible(action)) continue;
        const label = cleanLabel(action.textContent || action.getAttribute('aria-label') || '');
        if (/^(kabul|hasta kabul|ekle|tanı ekle|tamam|kaydet|ilaç ekle|sarf ekle|malzeme ekle|toplu ekle|ekle ve kapat|sil|tanı sil|kaldır)(\s*[[(]f\d+[)\]])?$/u.test(label)) {
          report.actions.push({ frame: path, label, ...describe(action) });
          if (label.startsWith('tamam')) {
            report.diagnosisStructure.push({
              frame: path, target: 'tamam', ancestors: technicalAncestors(action)
            });
          }
        }
      }
      for (const tab of doc.querySelectorAll('[role="tab"], .x-tab')) {
        if (!isVisible(tab)) continue;
        const label = cleanLabel(tab.textContent || '');
        if (['doktor notları', 'muayene bilgileri', 'tanılar', 'sık kullanılan tanılar', 'çıkış bilgileri', 'hizmet listesi', 'ilaç sarf', 'ilaç/sarf'].includes(label)) {
          report.tabs.push({ frame: path, label, ...describe(tab) });
        }
      }
      for (const today of doc.querySelectorAll(
        '.x-datepicker .x-btn, .x-datepicker [role="button"], .x-datepicker button, .x-datepicker-today'
      )) {
        const text = cleanLabel(today.textContent || '');
        if (isVisible(today) && /^(bugün|today)(?:\s|\(|$)/u.test(text)) {
          report.actions.push({ frame: path, label: 'bugün', ...describe(today) });
          report.dischargeStructure.push({
            frame: path, target: 'bugün', ancestors: technicalAncestors(today)
          });
        }
      }
      // Sadece istenen ürün türlerinin katalog etiketleri; hasta satırı veya alan değeri alınmaz.
      for (const cell of doc.querySelectorAll(
        '.x-grid-cell-inner, .x-grid3-cell-inner, [role="gridcell"], .x-boundlist-item, [role="option"]'
      )) {
        const text = (cell.textContent || '').replace(/\s+/g, ' ').trim();
        if (!isVisible(cell) || text.length > 240) continue;
        if (!/(muayene eldiven|branül|kanül|enjektör|serum set)/u.test(normalize(text))) continue;
        report.supplyChoices.push({
          frame: path, productLabel: text, ...describe(cell),
          ancestors: technicalAncestors(cell)
        });
      }
      // Yalnızca editör öğelerinin yapısı; yazılı notlar veya HTML içeriği alınmaz.
      for (const editor of doc.querySelectorAll('textarea, [contenteditable="true"]')) {
        if (isVisible(editor) && editor.id !== 'form-teknik-panel') {
          report.editors.push({ frame: path, ...describe(editor) });
        }
      }
      for (const cell of doc.querySelectorAll('.x-grid-cell-inner, .x-grid3-cell-inner, [role="gridcell"]')) {
        if (isVisible(cell) && normalize(cell.textContent || '') === 'z00.0') {
          report.choices.push({ frame: path, label: 'z00.0', ...describe(cell) });
          report.diagnosisStructure.push({
            frame: path, target: 'z00.0', ancestors: technicalAncestors(cell)
          });
        }
      }
      for (const option of doc.querySelectorAll('[role="option"], .x-boundlist-item, .x-combo-list-item')) {
        const label = cleanLabel(option.textContent || '');
        if (isVisible(option) && ['araç', 'yeşil', 'enjeksiyon', 'pansuman', 'sevgi sever', 'haliyle çıkış/taburcu', 'haliyle çıkış / taburcu', 'haliyle çıkış'].includes(label)) {
          report.choices.push({ frame: path, label, ...describe(option) });
        }
      }
    }
    captureDischargePopups();
    report.dischargePopupSnapshots = [...dischargePopupCache.values()];
    const panel = document.createElement('div');
    panel.id = 'form-teknik-panel';
    panel.style.cssText = 'position:fixed;inset:10% 10%;z-index:2147483647;background:white;color:black;padding:20px;border:2px solid #333;box-shadow:0 4px 20px #0008;font:14px Arial;display:flex;flex-direction:column;gap:12px';
    const heading = document.createElement('strong');
    heading.textContent = linkOnly ? 'Başvuru eşleştirme raporu — 3.6.66' : 'Alan tanıma raporu — 3.6.66';
    const note = document.createElement('div');
    note.textContent = linkOnly ? 'Bağlantı hazırlığı: yalnızca alan yapısı çıkarıldı. TC/başvuru değerleri rapora eklenmez. İki profil henüz bağlı değil; işlem veya kayıt yapılmadı.' : 'Yalnızca hedef alanların teknik bilgileri. Alan değerleri ve hasta bilgileri rapora eklenmez. Rapor otomatik gönderilmez.';
    const output = document.createElement('textarea');
    output.readOnly = true;
    output.setAttribute('aria-label', 'Teknik rapor');
    output.style.cssText = 'flex:1;min-height:100px;font:12px monospace';
    output.value = JSON.stringify(report, null, 2);
    const select = document.createElement('button');
    select.type = 'button';
    select.textContent = 'Raporu seç (Ctrl+C ile kopyala)';
    select.onclick = () => { output.focus(); output.select(); };
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Raporu kopyala';
    copy.onclick = async () => {
      const label = 'Kopyalandı · ' + report.version;
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard API yok');
        await navigator.clipboard.writeText(output.value);
        copy.textContent = label;
      } catch (_) {
        output.focus();
        output.select();
        let copied = false;
        try { copied = document.execCommand('copy'); } catch (_) {}
        copy.textContent = copied ? label : 'Kopyalanamadı — Raporu indir düğmesini kullan';
      }
    };
    const download = document.createElement('button');
    download.type = 'button';
    download.textContent = 'Raporu indir (.json)';
    download.onclick = () => {
      const blob = new Blob([output.value], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'hbys-teknik-rapor-' + report.version + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    };
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Kapat';
    close.onclick = () => panel.remove();
    panel.append(heading, note, output, copy, download, select, close);
    document.body.appendChild(panel);
  };

  // Alt+1 / Alt+2: yalnızca raporda doğrulanmış alan adlarıyla çalış.
  let shortcutBusy = false;
  const baseSteps = [
    { name: 'acilGelisSekli', label: 'Acil Geliş Şekli', value: 'Araç' },
    { name: 'triaj', label: 'Triaj Kodu', value: 'Yeşil' },
    { name: 'birim', label: 'Birim', value: 'Enjeksiyon' },
    { name: 'personel', label: 'Doktor', value: 'Sevgi Sever' }
  ];
  const shown = element => {
    if (!element.isConnected || !element.getClientRects().length) return false;
    const view = element.ownerDocument.defaultView;
    const style = view.getComputedStyle(element);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    // Ext JS gizli pencereleri ekranın çok dışına taşıyabilir.
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 &&
      rect.right > 0 && rect.bottom > 0 &&
      rect.left < view.innerWidth && rect.top < view.innerHeight;
  };
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitUntil = async (find, message) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const result = find();
      if (result) return result;
      await pause(100);
    }
    throw new Error(message);
  };
  let activeFields = null;
  const findField = (doc, step) => {
    if (activeFields?.doc === doc) {
      const field = activeFields.fields.get(step.name);
      if (!field?.isConnected || field.ownerDocument !== doc ||
          field.getAttribute('name') !== step.name) {
        throw new Error(step.label + ' alanı değişti. Kayıt yapılmadı.');
      }
      return field;
    }
    const matches = [...doc.querySelectorAll('input[name="' + step.name + '"]')]
      .filter(shown);
    if (matches.length !== 1 || matches[0].disabled) {
      throw new Error(step.label + ' alanı tek ve kullanılabilir olarak bulunamadı.');
    }
    return matches[0];
  };
  const matchesChoice = (text, step) => {
    let actual = normalize(text);
    const expected = normalize(step.value);
    // Birim listesi adın sonunda parantez içinde yer bilgisi gösterebilir.
    if (step.name === 'birim') actual = actual.replace(/\s*\([^()]+\)\s*$/u, '').trim();
    return actual === expected;
  };
  const expectedValue = (doc, step) =>
    matchesChoice(findField(doc, step).value, step);
  const chooseValue = async (doc, step, force = false) => {
    if (!force && expectedValue(doc, step)) return;
    const field = findField(doc, step);
    const componentId = field.id.endsWith('-inputEl') ? field.id.slice(0, -8) : '';
    const container = (componentId && doc.getElementById(componentId)) ||
      field.closest('.x-form-item, .x-field');
    const triggers = [...(container?.querySelectorAll('.x-form-trigger') || [])]
      .filter(element => shown(element) &&
        !element.closest('[aria-disabled="true"], [disabled]'));
    if (triggers.length !== 1) throw new Error(step.label + ' seçim düğmesi belirsiz.');
    const popupSelector = '.x-boundlist, .x-combo-list, .x-window, [role="listbox"], [role="dialog"]';
    const expectedListTitle = step.name === 'birim' ? 'birim listesi' :
      step.name === 'personel' ? 'personel listesi' : '';
    const isExpectedList = root => {
      if (!expectedListTitle) return false;
      const header = root.querySelector('.x-window-header-text, .x-title-text, .ui-dialog-title');
      return normalize(header?.textContent || root.getAttribute('aria-label') || '') === expectedListTitle;
    };
    const existing = new Set([...doc.querySelectorAll(popupSelector)].filter(shown));
    if (![...existing].some(isExpectedList)) {
      field.focus();
      if (step.name === 'personel') {
        for (const type of ['mousedown', 'mouseup', 'click']) {
          triggers[0].dispatchEvent(new doc.defaultView.MouseEvent(type, {
            bubbles: true, cancelable: true, view: doc.defaultView, button: 0,
            buttons: type === 'mousedown' ? 1 : 0
          }));
        }
      } else {
        triggers[0].click();
      }
    }

    let searchStarted = false;
    const option = await waitUntil(() => {
      const roots = [...doc.querySelectorAll(popupSelector)]
        .filter(root => shown(root) && (!existing.has(root) || isExpectedList(root)));
      const candidates = new Map();
      for (const root of roots) {
        for (const item of root.querySelectorAll(
          '.x-boundlist-item, .x-combo-list-item, [role="option"], ' +
          '.x-grid-cell-inner, .x-grid3-cell-inner, [role="gridcell"], td'
        )) {
          if (!shown(item) || !matchesChoice(item.textContent || '', step)) continue;
          const row = item.closest('.x-grid-row, .x-grid3-row, .x-grid-item, [role="row"]');
          const target = row || item;
          if (target.closest('[aria-disabled="true"], .x-item-disabled')) continue;
          if (!candidates.has(target)) candidates.set(target, item);
        }
      }

      if (step.name === 'personel' && !candidates.size && !searchStarted) {
        const lists = roots.filter(isExpectedList);
        if (lists.length === 1) {
          const searches = new Set();
          for (const label of lists[0].querySelectorAll('label, .x-form-item-label')) {
            if (normalize(label.textContent || '').replace(/[:*]+$/g, '').trim() !== 'arama') continue;
            const linked = label.getAttribute('for');
            const input = linked ? doc.getElementById(linked) :
              label.closest('.x-form-item')?.querySelector('input[type="text"]');
            if (input && shown(input) && !input.disabled && !input.readOnly) searches.add(input);
          }
          if (searches.size === 1) {
            searchStarted = true;
            const input = [...searches][0];
            input.focus();
            const setValue = Object.getOwnPropertyDescriptor(
              doc.defaultView.HTMLInputElement.prototype, 'value'
            ).set;
            setValue.call(input, step.value);
            input.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
            input.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
            input.dispatchEvent(new doc.defaultView.KeyboardEvent('keyup', {
              key: 'r', code: 'KeyR', keyCode: 82, which: 82, bubbles: true
            }));
          }
        }
      }
      if (candidates.size > 1) throw new Error(step.label + ' için birden fazla eşleşme var.');
      return candidates.size === 1 ? [...candidates.values()][0] : null;
    }, step.label + ' listesi veya "' + step.value + '" satırı bulunamadı. Kayıt yapılmadı.');

    if (force && ['acilGelisSekli', 'triaj'].includes(step.name)) {
      for (const type of ['mousedown', 'mouseup', 'click']) {
        option.dispatchEvent(new doc.defaultView.MouseEvent(type, {
          bubbles: true, cancelable: true, view: doc.defaultView,
          button: 0, buttons: type === 'mousedown' ? 1 : 0
        }));
      }
      field.blur();
      await pause(150);
    } else {
      option.click();
    }
    if (option.closest('.x-grid-row, .x-grid3-row, .x-grid-item, [role="row"]') &&
        option.isConnected && shown(option)) {
      option.dispatchEvent(new doc.defaultView.MouseEvent('dblclick', {
        bubbles: true, cancelable: true, view: doc.defaultView
      }));
    }
    await waitUntil(() => expectedValue(doc, step),
      step.label + ' seçimi doğrulanamadı. Kayıt yapılmadı.');
  };
  const dutyDoctorForRegistration = () => {
    // Eski yükleyicide mevcut davranış korunur; yeni menü için yükleyici 3.4.1 gerekir.
    const value = typeof formDoldurSettings === 'object' && formDoldurSettings &&
      typeof formDoldurSettings.getDutyDoctor === 'function'
      ? formDoldurSettings.getDutyDoctor() : 'Sevgi Sever';
    if (typeof value !== 'string' || /[\r\n]/u.test(value)) {
      throw new Error('Nöbetçi doktor adını menüden yeniden gir.');
    }
    const name = value.replace(/\s+/g, ' ').trim();
    if (!name || name.length > 120) throw new Error('Geçerli bir nöbetçi doktor adı gir.');
    return name;
  };
  const registrationStepsForUnit = unit => {
    const doctor = dutyDoctorForRegistration();
    const steps = baseSteps.map(step => step.name === 'birim' ? { ...step, value: unit } :
      step.name === 'personel' ? { ...step, value: doctor } : step);
    if (unit !== 'Acil Servis') return steps;
    // Acil birimi/doktoru seçildikten sonra geliş şeklini yeniden seç.
    return ['birim', 'personel', 'acilGelisSekli', 'triaj']
      .map(name => steps.find(step => step.name === name));
  };
  const runShortcut = async (unit = 'Enjeksiyon') => {
    if (shortcutBusy) return;
    if (!['Enjeksiyon', 'Pansuman', 'Acil Servis'].includes(unit)) return;
    let shortcutSteps;
    try {
      shortcutSteps = registrationStepsForUnit(unit);
    } catch (error) {
      alert('Nöbetçi doktor ayarı: ' + error.message);
      return;
    }
    const shortcutName = unit === 'Acil Servis' ? 'Alt+3' : unit === 'Pansuman' ? 'Alt+2' : 'Alt+1';
    shortcutBusy = true;
    let saveClicked = false;
    try {
      if (document.getElementById('form-teknik-panel')) {
        throw new Error('Önce alan tanıma raporunu kapat.');
      }
      const docs = frameDocuments().filter(({ doc }) =>
        shortcutSteps.every(step =>
          [...doc.querySelectorAll('input[name="' + step.name + '"]')].filter(shown).length === 1
        ));
      if (docs.length !== 1) throw new Error('Hasta kayıt alanlarının bulunduğu tek ekran belirlenemedi.');
      const doc = docs[0].doc;
      // Ana HBYS ekranı da .x-window olabilir; onu bildirim sayma.
      const blockingDialogs = [...doc.querySelectorAll(
        '.x-message-box, [role="alertdialog"], [aria-modal="true"]'
      )].filter(shown);
      if (blockingDialogs.length) {
        throw new Error('Açık onay veya uyarı penceresini kapatıp yeniden dene.');
      }
      const originals = shortcutSteps.map(step => findField(doc, step));
      activeFields = {
        doc, fields: new Map(shortcutSteps.map((step, index) => [step.name, originals[index]]))
      };
      const sameForm = () => originals.every((field, index) =>
        field.isConnected && field.ownerDocument === doc &&
        field.getAttribute('name') === shortcutSteps[index].name);
      for (const step of shortcutSteps) {
        if (!sameForm()) throw new Error('Ekran değişti. Kayıt yapılmadı.');
        await chooseValue(doc, step, unit === 'Acil Servis' && ['acilGelisSekli', 'triaj'].includes(step.name));
      }
      if (!sameForm() || !shortcutSteps.every(step => expectedValue(doc, step))) {
        throw new Error('Dört seçim birlikte doğrulanamadı. Kayıt yapılmadı.');
      }
      await waitUntil(() => originals.every(field => shown(field) && !field.disabled),
        'Seçim penceresi kapanmadı veya alanlar kullanılamıyor. Kayıt yapılmadı.');
      if ([...doc.querySelectorAll('.x-message-box, [role="alertdialog"], [aria-modal="true"]')].some(shown)) {
        throw new Error('Açık onay penceresi var. Kayıt yapılmadı.');
      }
      let scope = originals[0].parentElement;
      while (scope && !originals.every(field => scope.contains(field))) scope = scope.parentElement;
      const saveCandidates = root => [...root.querySelectorAll('a[role="button"], button, .x-btn')]
        .filter(button => shown(button) &&
          /^(kaydet|kaydet \[f\d+\]|kaydet \(f\d+\))$/u.test(cleanLabel(button.textContent || '')) &&
          !button.closest('[aria-disabled="true"], [disabled], .x-item-disabled'));
      let saves = [];
      while (scope) {
        saves = saveCandidates(scope);
        if (saves.length) break;
        scope = scope.parentElement;
      }
      if (saves.length !== 1) throw new Error('Tek bir etkin Kaydet düğmesi bulunamadı. Kayıt yapılmadı.');
      // Seçimleri yeniden kontrol et; yalnızca bir kez Kaydet'e bas.
      if (!shortcutSteps.every(step => expectedValue(doc, step))) {
        throw new Error('Seçimler değişti. Kayıt yapılmadı.');
      }
      let afterSave;
      try {
        if (typeof formDoldurSettings === 'object') {
          afterSave = formDoldurSettings?.beforeRegistrationSave?.(doc, unit);
        }
      } catch { /* Eşleme hatası mevcut kaydı engellemesin. */ }
      saveClicked = true;
      saves[0].click();
      if (afterSave) void afterSave();
      // Kaydet sonucunu HBYS gösterir; ek bilgi penceresi açma.
    } catch (error) {
      alert('[3.6.66] ' + (saveClicked ? 'Kaydet işleminin sonucunu ekrandan kontrol et. ' : shortcutName + ' durdu: ') +
        error.message);
    } finally {
      activeFields = null;
      shortcutBusy = false;
    }
  };




  const focusIdentity = () => {
    if (shortcutBusy) return;
    const matches = new Set();
    for (const { doc } of frameDocuments()) {
      // Yalnızca hasta kayıt alanlarını içeren belgeyi tara.
      if (!doc.querySelector('input[name="birim"]') ||
          !doc.querySelector('input[name="personel"]')) continue;
      for (const label of doc.querySelectorAll('label, .x-form-item-label')) {
        const text = cleanLabel(label.textContent || '').replace(/[.]/g, '');
        if (!['kimlik no', 'tc kimlik no', 'kimlik numarası'].includes(text)) continue;
        if (!shown(label)) continue;
        const linked = label.getAttribute('for');
        const input = linked ? doc.getElementById(linked) :
          label.closest('.x-form-item, .x-field')?.querySelector('input:not([type="hidden"])');
        if (input && shown(input) && !input.disabled && !input.readOnly) matches.add(input);
      }
    }
    if (matches.size !== 1) {
      alert('Kimlik No alanı tek ve kullanılabilir olarak bulunamadı. İşlem yapılmadı.');
      return;
    }
    const input = [...matches][0];
    input.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    input.focus();
  };
  const createModifierTapHandler = (modifier, onDouble, interval = 500) => {
    let down = false;
    let clean = false;
    let lastTap = null;
    const isModifier = event => event.key === modifier ||
      event.code === modifier + 'Left' || event.code === modifier + 'Right';
    const otherModifier = event => event.altKey || event.metaKey ||
      (modifier === 'Control' ? event.shiftKey : event.ctrlKey);
    return {
      keydown(event) {
        if (isModifier(event)) {
          if (down || event.repeat) return;
          down = true;
          clean = !otherModifier(event);
          if (!clean) lastTap = null;
        } else {
          clean = false;
          lastTap = null;
        }
      },
      keyup(event) {
        if (!isModifier(event)) return;
        const standalone = down && clean && !otherModifier(event);
        down = false;
        clean = false;
        if (!standalone) { lastTap = null; return; }
        const now = Date.now();
        if (lastTap !== null && now - lastTap <= interval) {
          lastTap = null;
          onDouble();
        } else {
          lastTap = now;
        }
      },
      reset() { down = false; clean = false; lastTap = null; }
    };
  };


  // Poliklinik akışı: sabit kimlikler yerine raporlanan alan ve düğme adları.
  const outpatientLabel = element => cleanLabel(element.textContent || '')
    .replace(/\s*[\[(]f\d+[\])]\s*$/u, '').trim();
  const outpatientActions = (root, label) =>
    [...root.querySelectorAll('a[role="button"], button, .x-btn')]
      .filter(element => shown(element) && outpatientLabel(element) === label &&
        !element.closest('[disabled], [aria-disabled="true"], .x-item-disabled'));
  const uniqueAction = (root, label) => {
    const matches = outpatientActions(root, label);
    if (matches.length !== 1) throw new Error('"' + label + '" düğmesi tek ve etkin olarak bulunamadı.');
    return matches[0];
  };
  const outpatientTabs = (root, label) =>
    [...root.querySelectorAll('.x-tab, [role="tab"]')]
      .filter(tab => shown(tab) && cleanLabel(tab.textContent || '') === label);
  const diagnosisCells = (root, code = 'Z00.0') => {
    const rows = new Map();
    for (const cell of root.querySelectorAll(
      '.x-grid-cell-inner, .x-grid3-cell-inner, [role="gridcell"]'
    )) {
      if (normalize(cell.textContent || '') !== normalize(code)) continue;
      const row = cell.closest('.x-grid-row, .x-grid3-row, .x-grid-item, [role="row"]');
      const target = cell.querySelector('.x-grid-cell-inner, .x-grid3-cell-inner') || cell;
      if (row && !rows.has(row)) rows.set(row, target);
    }
    return [...rows.values()];
  };
  const diagnosisWindows = doc => {
    const structuralMatches = new Set();
    for (const done of outpatientActions(doc, 'tamam')) {
      const window = done.closest('.x-window');
      if (!window || !window.isConnected) continue;
      const hasDiagnosis = [...diagnosisCells(window), ...diagnosisCells(window, 'Z54')].some(shown);
      const hasSearch = [...window.querySelectorAll('input[type="search"][name="name"]')].some(shown);
      if (hasDiagnosis && hasSearch) structuralMatches.add(window);
    }
    if (structuralMatches.size) return [...structuralMatches];
    const found = new Set();
    const titleMatches = text => normalize(text || '').replace(/[:\s]+$/u, '') ===
      'tanı ekleme listesi';
    const add = panel => {
      if (panel && shown(panel)) found.add(panel);
    };
    for (const panel of doc.querySelectorAll('.x-window, .x-panel, [role="dialog"]')) {
      if (titleMatches(panel.getAttribute('aria-label'))) add(panel);
      const ids = (panel.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
      if (ids.length && titleMatches(ids.map(id => doc.getElementById(id)?.textContent || '').join(' '))) {
        add(panel);
      }
    }
    for (const title of doc.querySelectorAll(
      '.x-window-header-text, .x-panel-header-text, .x-title-text, .x-header-text, ' +
      '[class*="header-text"], [id$="-header_hd-textEl"]'
    )) {
      if (!shown(title) || !titleMatches(title.textContent)) continue;
      add(title.closest('.x-window, .x-panel, [role="dialog"]'));
    }
    // Aynı pencerenin iç içe kökleri bulunursa en içteki başlıklı paneli kullan.
    return [...found].filter(panel =>
      ![...found].some(other => other !== panel && panel.contains(other)));
  };
  const diagnosisWindowIsOpen = dialog => dialog.isConnected &&
    outpatientActions(dialog, 'tamam').length > 0 &&
    [...diagnosisCells(dialog), ...diagnosisCells(dialog, 'Z54')].some(shown);
  const openOutpatientTab = (root, label) => {
    const tabs = outpatientTabs(root, label);
    if (tabs.length !== 1) throw new Error('"' + label + '" sekmesi tek olarak bulunamadı.');
    tabs[0].click();
  };
  const canonicalOutpatientUnit = text => {
    const raw = normalize(text || '');
    if (/[,;\n]/u.test(raw)) return null;
    const unit = raw.replace(/\s*\([^()]+\)\s*$/u, '').trim();
    return ['enjeksiyon', 'pansuman', 'acil servis'].includes(unit) ? unit : null;
  };
  const diagnosisForUnit = text => {
    const unit = canonicalOutpatientUnit(text);
    if (!unit) throw new Error('Tek bir hasta birimi doğrulanamadı. Tanı seçilmedi.');
    return unit === 'acil servis' ? 'Z00.0' : 'Z54';
  };
  const noteForUnit = text => {
    const unit = normalize(text).replace(/\s*\([^()]+\)\s*$/u, '').trim();
    if (unit === 'enjeksiyon') return 'Enjeksiyon yapıldı';
    if (unit === 'pansuman') return 'Pansuman yapıldı';
    return 'Dr yönlendirildi';
  };
  const outpatientUnitValue = field =>
    typeof field.value === 'string' ? field.value : (field.textContent || '').trim();
  const outpatientUnitField = (root, doc) => {
    const selector = 'input:not([type="hidden"]), .x-form-display-field, .x-form-field';
    const collect = scope => {
      const fields = new Set();
      const add = element => {
        if (element && scope.contains(element) && shown(element) &&
            canonicalOutpatientUnit(outpatientUnitValue(element))) fields.add(element);
      };
      for (const label of scope.querySelectorAll('label, .x-form-item-label, td, th, span')) {
        if (cleanLabel(label.textContent || '') !== 'birim' || !shown(label)) continue;
        const linked = label.getAttribute('for');
        const target = linked ? doc.getElementById(linked) : null;
        if (target?.matches(selector)) add(target);
        else target?.querySelectorAll(selector).forEach(add);
        const item = label.closest('.x-form-item, .x-field');
        item?.querySelectorAll(selector).forEach(add);
        // Muayene Bilgileri birimi düz tablo hücresi veya metin öğesi olarak gösterebilir.
        const cell = label.matches('td, th') ? label : label.closest('td, th');
        const sibling = cell?.nextElementSibling || label.nextElementSibling;
        if (sibling && scope.contains(sibling)) {
          const controls = [...sibling.querySelectorAll(selector)].filter(element =>
            shown(element) && canonicalOutpatientUnit(outpatientUnitValue(element)));
          if (controls.length) controls.forEach(add);
          else add(sibling);
        }
      }
      return [...fields].filter(element => ![...fields].some(other =>
        element !== other && element.contains(other)));
    };
    const anchors = [...root.querySelectorAll('input[name="pol.triaj"]')];
    if (anchors.length !== 1) throw new Error('Poliklinik formu tek olarak belirlenemedi. Tanı seçilmedi.');
    let scope = anchors[0].parentElement;
    while (scope && root.contains(scope)) {
      const fields = collect(scope);
      if (fields.length === 1) return fields[0];
      if (fields.length > 1) throw new Error('Birden fazla hasta birimi bulundu. Tanı seçilmedi.');
      if (scope === root) break;
      scope = scope.parentElement;
    }
    throw new Error('Hastanın tek Birim değeri okunamadı; toplu birim filtresi kullanılmadı. Tanı seçilmedi.');
  };
  const outpatientExitMatches = text => {
    const value = normalize(text || '').replace(/\s*\/\s*/gu, '/');
    return ['haliyle çıkış/taburcu', 'haliyle çıkış'].includes(value);
  };
  const prepareOutpatientExit = async (root, doc, assertPatient) => {
    assertPatient();
    openOutpatientTab(root, 'çıkış bilgileri');
    const getField = () => {
      const fields = [...root.querySelectorAll('input[name="cikisSekli"]')].filter(shown);
      if (fields.length > 1) throw new Error('Birden fazla Çıkış Şekli alanı bulundu. Kayıt yapılmadı.');
      return fields[0] && !fields[0].disabled ? fields[0] : null;
    };
    const field = await waitUntil(() => { assertPatient(); return getField(); },
      'Çıkış Şekli alanı hazır olmadı. Kayıt yapılmadı.');
    if (outpatientExitMatches(field.value)) return field;
    const componentId = field.id.endsWith('-inputEl') ? field.id.slice(0, -8) : '';
    const container = (componentId && doc.getElementById(componentId)) ||
      field.closest('.x-form-item, .x-field');
    const triggers = [...(container?.querySelectorAll('.x-form-trigger') || [])].filter(element =>
      shown(element) && !element.closest('[disabled], [aria-disabled="true"], .x-item-disabled'));
    if (triggers.length !== 1) throw new Error('Çıkış Şekli seçim düğmesi tek ve etkin bulunamadı. Kayıt yapılmadı.');
    const popupSelector = '.x-boundlist, .x-combo-list, [role="listbox"]';
    const existing = new Set([...doc.querySelectorAll(popupSelector)].filter(shown));
    field.focus();
    triggers[0].click();
    const option = await waitUntil(() => {
      assertPatient();
      if (!field.isConnected || getField() !== field) throw new Error('Çıkış alanı değişti. Kayıt yapılmadı.');
      const candidates = new Set();
      for (const list of doc.querySelectorAll(popupSelector)) {
        if (!shown(list) || existing.has(list)) continue;
        for (const item of list.querySelectorAll('.x-boundlist-item, .x-combo-list-item, [role="option"]')) {
          if (shown(item) && outpatientExitMatches(item.textContent) &&
              !item.closest('[disabled], [aria-disabled="true"], .x-item-disabled')) candidates.add(item);
        }
      }
      if (candidates.size > 1) throw new Error('Haliyle Çıkış seçeneği birden fazla bulundu. Kayıt yapılmadı.');
      return candidates.size === 1 ? [...candidates][0] : null;
    }, 'Haliyle Çıkış/Taburcu seçeneği bulunamadı. Kayıt yapılmadı.');
    assertPatient();
    option.click();
    field.blur();
    await pause(150);
    await waitUntil(() => {
      assertPatient();
      return field.isConnected && getField() === field && outpatientExitMatches(field.value);
    }, 'Haliyle Çıkış seçimi doğrulanamadı. Kayıt yapılmadı.');
    return field;
  };
  let outpatientRunning = false;
  const runOutpatient = async (selection = null) => {
    if (outpatientRunning || shortcutBusy) return;
    outpatientRunning = true;
    // Hasta kayıt kısayolları bu akışla aynı anda çalışmasın.
    shortcutBusy = true;
    let outpatientStage = 'Poliklinik ekranını bulma';
    const release = () => {
      outpatientRunning = false;
      shortcutBusy = false;
    };
    try {
      if (document.getElementById('form-teknik-panel')) throw new Error('Önce teknik raporu kapat.');
      const contexts = [];
      for (const { doc } of frameDocuments()) {
        for (const anchor of doc.querySelectorAll('input[name="pol.triaj"]')) {
          let root = anchor.parentElement;
          while (root) {
            if (shown(root) && outpatientTabs(root, 'doktor notları').length === 1 &&
                outpatientTabs(root, 'muayene bilgileri').length === 1 &&
                (outpatientActions(root, 'kabul').length || outpatientActions(root, 'kaydet').length)) {
              contexts.push({ doc, root, anchor });
              break;
            }
            root = root.parentElement;
          }
        }
      }
      if (selection && !selection.paired && contexts.length === 0) return;
      if (contexts.length !== 1) throw new Error('Tek bir açık Poliklinik ekranı bulunamadı.');
      const { doc, root, anchor } = contexts[0];
      const selectedRows = [...doc.querySelectorAll(
        '.x-grid-row-selected, .x-grid3-row-selected, .x-grid-item-selected'
      )].filter(shown);
      if (selectedRows.length !== 1) {
        throw new Error('Soldaki hasta listesinden tek bir hasta seç; açık seçim listelerini kapat.');
      }
      const patientRow = selectedRows[0];
      if (selection && (doc !== selection.doc || patientRow !== selection.row)) {
        throw new Error('Çift Shift ile seçilen hasta değişti.');
      }
      // Yalnızca bellekte karşılaştırılır; rapora, depoya veya ağa gönderilmez.
      const patientSnapshot = patientRow.textContent;
      const assertPatient = () => {
        const stillSelected = patientRow.matches(
          '.x-grid-row-selected, .x-grid3-row-selected, .x-grid-item-selected'
        );
        if (!root.isConnected || !anchor.isConnected || !patientRow.isConnected ||
            !stillSelected || patientRow.textContent !== patientSnapshot ||
            (selection && (!selection.encounterField.isConnected ||
              selection.encounterField.ownerDocument !== doc ||
              selection.encounterField.value.trim() !== selection.encounter))) {
          throw new Error('Seçili hasta veya ekran değişti. İşlem durduruldu.');
        }
      };
      const waitFor = find => waitUntil(() => {
        assertPatient();
        return find();
      }, outpatientStage + ' tamamlanmadı. Kayıt yapılmadı.');
      assertPatient();
      const accepts = outpatientActions(root, 'kabul');
      // Çift Shift yalnızca kabul bekleyen ilk hastada otomatik devam eder.
      if (selection?.paired && accepts.length !== 1) throw new Error('Kabul beklediği doğrulanamadı. İşlem yapılmadı.');
      if (selection && accepts.length === 0) return;
      if (diagnosisWindows(doc).length) throw new Error('Önce açık tanı listesini kapat.');
      if (accepts.length > 1) throw new Error('Birden fazla Kabul düğmesi bulundu.');
      let reviewedUnit;
      if (selection?.paired) {
        assertPatient();
        if (!selection.pending()) throw new Error('Başvuru veya kabul durumu değişti.');
        reviewedUnit = outpatientUnitValue(outpatientUnitField(root, doc));
        const summary = [selection.unverified ? 'İlk satır seçildi. Hasta eşleştirilmedi. Seçili hastayı doğrula.\n' + reviewedUnit : reviewedUnit, 'Tanı: ' + diagnosisForUnit(reviewedUnit),
          'Doktor notu: ' + noteForUnit(reviewedUnit), 'Çıkış: Haliyle Çıkış/Taburcu',
          'Seçili başvuruyu, yapılan işlemi ve çıkış kararını doğruluyorsan kabul edip kaydet.'].join('\n');
        if (!confirm(summary)) return;
        assertPatient();
        if (!selection.pending() || !accepts[0].isConnected || uniqueAction(root, 'kabul') !== accepts[0] ||
            outpatientUnitValue(outpatientUnitField(root, doc)) !== reviewedUnit) {
          throw new Error('Onay sırasında başvuru değişti. Kabul yapılmadı.');
        }
      }
      if (accepts.length === 1) {
        outpatientStage = 'Kabul sonrası Kaydet düğmesini bekleme';
        accepts[0].click();
        await waitFor(() => outpatientActions(root, 'kaydet').length === 1);
      } else if (outpatientActions(root, 'kaydet').length !== 1) {
        throw new Error('Kabul durumu belirlenemedi.');
      }
      assertPatient();
      outpatientStage = 'Muayene Bilgileri sekmesini açma';
      openOutpatientTab(root, 'muayene bilgileri');
      await waitFor(() => outpatientTabs(root, 'muayene bilgileri')[0]?.className.includes('active'));
      const unitField = outpatientUnitField(root, doc);
      const unitSnapshot = outpatientUnitValue(unitField);
      if (reviewedUnit && reviewedUnit !== unitSnapshot) throw new Error('Birim değişti. Kabul sonucunu kontrol et.');
      const diagnosisCode = diagnosisForUnit(unitSnapshot);
      if (!diagnosisCells(root, diagnosisCode).length) {
        outpatientStage = 'Tanı Ekleme Listesi penceresini bulma';
        uniqueAction(root, 'ekle').click();
        const dialog = await waitFor(() => {
          const dialogs = diagnosisWindows(doc);
          if (dialogs.length > 1) throw new Error('Birden fazla tanı listesi açıldı.');
          return dialogs[0];
        });
        outpatientStage = 'Listede ' + diagnosisCode + ' satırını bulma';
        const options = await waitFor(() => {
          const cells = diagnosisCells(dialog, diagnosisCode).filter(shown);
          if (cells.length > 1) throw new Error(diagnosisCode + ' listede birden fazla satırda bulundu.');
          return cells.length === 1 ? cells : null;
        });
        const cell = options[0];
        outpatientStage = diagnosisCode + ' tanısını sağdaki Seçilen Tanılar listesine aktarma';
        assertPatient();
        // Hücre içeriğine normal bir çift tıklamanın tüm fare olaylarını gönder.
        for (const [type, detail] of [
          ['mousedown', 1], ['mouseup', 1], ['click', 1],
          ['mousedown', 2], ['mouseup', 2], ['click', 2], ['dblclick', 2]
        ]) {
          if (!cell.isConnected || !shown(cell) || !diagnosisWindowIsOpen(dialog)) break;
          cell.dispatchEvent(new doc.defaultView.MouseEvent(type, {
            bubbles: true, cancelable: true, view: doc.defaultView,
            button: 0, buttons: type === 'mousedown' ? 1 : 0, detail
          }));
        }
        await waitFor(() => diagnosisCells(dialog, diagnosisCode).length > options.length ||
          (!diagnosisWindowIsOpen(dialog) && diagnosisCells(root, diagnosisCode).length > 0));
        outpatientStage = 'Tamam sonrası tanının ana ekranda görünmesini bekleme';
        if (diagnosisWindowIsOpen(dialog)) uniqueAction(dialog, 'tamam').click();
        await waitFor(() => !diagnosisWindowIsOpen(dialog) && diagnosisCells(root, diagnosisCode).length > 0);
      }
      assertPatient();
      outpatientStage = 'Doktor Notları alanını bulma';
      openOutpatientTab(root, 'doktor notları');
      const note = await waitFor(() => {
        const matches = [...root.querySelectorAll('textarea[name="sikayet"]')]
          .filter(element => shown(element) && !element.disabled && !element.readOnly);
        if (matches.length > 1) throw new Error('Birden fazla not alanı bulundu.');
        return matches[0];
      });
      const phrase = noteForUnit(unitSnapshot);
      const previous = note.value;
      const alreadyPresent = previous.split(/\r?\n/).some(line => normalize(line) === normalize(phrase));
      const next = alreadyPresent ? previous : previous + (previous && !previous.endsWith('\n') ? '\n' : '') + phrase;
      if (next !== previous) {
        const setter = Object.getOwnPropertyDescriptor(
          doc.defaultView.HTMLTextAreaElement.prototype, 'value'
        ).set;
        setter.call(note, next);
        note.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
        note.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
        note.blur();
      }
      outpatientStage = 'Notun alana aktarılmasını doğrulama';
      await waitFor(() => note.value === next);
      assertPatient();
      if (!unitField.isConnected || outpatientUnitValue(unitField) !== unitSnapshot) {
        throw new Error('Poliklinik birimi değişti. Kayıt yapılmadı.');
      }
      if (!note.isConnected || note.value !== next || !diagnosisCells(root, diagnosisCode).length) {
        throw new Error('Tanı veya not değişti. Kayıt yapılmadı.');
      }
      outpatientStage = 'Haliyle Çıkış/Taburcu seçimini hazırlama';
      const exitField = await prepareOutpatientExit(root, doc, assertPatient);
      assertPatient();
      if (!unitField.isConnected || outpatientUnitValue(unitField) !== unitSnapshot ||
          !note.isConnected || note.value !== next || !diagnosisCells(root, diagnosisCode).length ||
          !exitField.isConnected || !outpatientExitMatches(exitField.value)) {
        throw new Error('Birim, tanı, not veya çıkış şekli değişti. Kayıt yapılmadı.');
      }
      uniqueAction(root, 'kaydet').click();
      if (selection?.paired) selection.sent();
    } catch (error) {
      if (!selection || selection.paired) alert('[3.6.66] Poliklinik: ' + error.message +
        (selection?.paired ? ' Kısmi işlem olabilir. Tekrar denemeden önce HBYS kaydını kontrol et.' : ''));
      else console.warn('[Form Doldur] Çift Shift: Poliklinik işlemi durdu.');
    } finally {
      release();
    }
  };

  const macroItems = [
    { code: '530140', label: 'Enjeksiyon' },
    { code: '530580', label: 'Pansuman' },
    { code: '530100', label: 'EKG' },
    { code: '530080', label: 'Damar yolu' },
    { code: '530160', label: 'IV' },
    { code: '530350', label: 'Nebül' },
    { code: '530360', label: 'Oksijen' },
    { code: '510120', label: 'Yatış' }
  ];
  let macroMenu = null;
  let macroMenuKeys = null;
  const closeMacroMenu = () => {
    macroMenu?.remove();
    macroMenu = null;
    macroMenuKeys = null;
  };
  const macroCodeFields = (root, doc) => {
    const matches = new Set();
    const add = field => {
      if (field?.matches('input') && root.contains(field) && shown(field) &&
          !field.disabled && !field.readOnly) matches.add(field);
    };
    for (const label of root.querySelectorAll('label, .x-form-item-label, td, th, span')) {
      if (!shown(label) || !/^makro\s*kodu$/u.test(cleanLabel(label.textContent || ''))) continue;
      const linked = label.getAttribute('for');
      if (linked) add(doc.getElementById(linked));
      label.closest('.x-form-item, .x-field')?.querySelectorAll('input:not([type="hidden"])').forEach(add);
      const cell = label.matches('td, th') ? label : label.closest('td, th');
      const sibling = cell?.nextElementSibling || label.nextElementSibling;
      if (sibling) {
        add(sibling);
        sibling.querySelectorAll('input:not([type="hidden"])').forEach(add);
      }
    }
    return [...matches];
  };
  const macroPatientRows = doc => [...doc.querySelectorAll(
    '.x-grid-row-selected, .x-grid3-row-selected, .x-grid-item-selected'
  )].filter(row => {
    if (!shown(row)) return false;
    const grid = row.closest('.x-grid, .x-grid-panel');
    if (!grid) return false;
    const headers = [...grid.querySelectorAll('.x-column-header-text, [role="columnheader"]')]
      .map(header => cleanLabel(header.textContent || '').replace(/[\s.:*]/gu, ''));
    const hasName = headers.some(header =>
      ['adısoyadı', 'adsoyad', 'adsoyadı', 'adıvesoyadı'].includes(header));
    return hasName && headers.includes('sevktarihi');
  });
  const ensureMacroServiceList = async expected => {
    const candidates = [];
    for (const { doc } of frameDocuments()) {
      if (expected && doc !== expected.doc) continue;
      if (doc.querySelectorAll('input[name="pol.triaj"]').length !== 1 ||
          outpatientTabs(doc, 'doktor notları').length !== 1) continue;
      const tabs = outpatientTabs(doc, 'hizmet listesi');
      if (tabs.length === 1) candidates.push({ doc, tab: tabs[0] });
    }
    if (candidates.length !== 1) throw new Error('Poliklinikte tek bir Hizmet Listesi sekmesi bulunamadı.');
    const { doc, tab } = candidates[0];
    const selected = macroPatientRows(doc);
    if (selected.length !== 1) throw new Error('Soldaki hasta listesinden tek hasta seç.');
    const snapshot = selected[0].textContent;
    if (expected && snapshot !== expected.patientSnapshot) {
      throw new Error('Hasta veya başvuru değişti. Hizmet Listesi işlemi durduruldu.');
    }
    tab.click();
    await waitUntil(() => {
      const patients = macroPatientRows(doc);
      if (!patients.length) return false;
      if (patients.length !== 1 || patients[0].textContent !== snapshot) {
        throw new Error('Hizmet Listesi açılırken hasta veya başvuru değişti.');
      }
      return macroCodeFields(doc, doc).length === 1;
    }, 'Hizmet Listesi açılmadı veya Makro Kodu alanı hazır olmadı.');
  };
  const macroContext = () => {
    const contexts = [];
    for (const { doc } of frameDocuments()) {
      for (const anchor of doc.querySelectorAll('input[name="pol.triaj"]')) {
        let root = anchor.parentElement;
        while (root) {
          if (shown(root) && outpatientTabs(root, 'doktor notları').length === 1 &&
              macroCodeFields(root, doc).length === 1) {
            contexts.push({ doc, root, anchor, field: macroCodeFields(root, doc)[0] });
            break;
          }
          root = root.parentElement;
        }
      }
    }
    if (contexts.length !== 1) throw new Error('Tek bir Poliklinik Makro Kodu alanı bulunamadı. Teknik rapor gerekli.');
    const context = contexts[0];
    const selected = macroPatientRows(context.doc);
    if (selected.length !== 1) throw new Error('Soldaki hasta listesinden tek hasta seç.');
    context.patientRow = selected[0];
    context.patientSnapshot = selected[0].textContent;
    return context;
  };
  const macroPatientStable = context => {
    const selected = macroPatientRows(context.doc);
    // Liste yüklenirken seçili satır kısa süre kaybolabilir; sadece bekle.
    if (!selected.length) return false;
    if (selected.length !== 1 || selected[0].textContent !== context.patientSnapshot) {
      throw new Error('Seçili hasta veya başvuru değişti. İşlem durduruldu.');
    }
    return true;
  };
  const assertMacroContext = context => {
    const { field, anchor, root } = context;
    if (!macroPatientStable(context)) throw new Error('Seçili hasta doğrulanamadı. İşlem durduruldu.');
    if (!field.isConnected || !anchor.isConnected || !root.isConnected ||
        !shown(field) || field.disabled || field.readOnly) {
      throw new Error('Makro Kodu alanı şu anda kullanılamıyor. İşlem durduruldu.');
    }
  };
  const macroRows = (root, code) => {
    const rows = new Map();
    for (const cell of root.querySelectorAll('.x-grid-cell-inner, .x-grid3-cell-inner, [role="gridcell"]')) {
      if (!shown(cell) || !new RegExp('^' + code + '(?:\\D|$)', 'u').test((cell.textContent || '').trim())) continue;
      const row = cell.closest('.x-grid-row, .x-grid3-row, .x-grid-item, [role="row"]');
      if (row) rows.set(row, row.textContent);
    }
    return rows;
  };
  const macroAddButton = context => {
    let scope = context.field.parentElement;
    while (scope && context.root.contains(scope)) {
      const buttons = [...scope.querySelectorAll('a[role="button"], button, .x-btn, [role="button"]')]
        .filter(button => shown(button) &&
          cleanLabel(button.textContent || '').replace(/\s+/gu, '') === 'makroekle' &&
          !button.closest('[disabled], [aria-disabled="true"], .x-item-disabled'));
      if (buttons.length === 1) return buttons[0];
      if (buttons.length > 1) throw new Error('Birden fazla Makro Ekle düğmesi bulundu. İşlem yapılmadı.');
      if (scope === context.root) break;
      scope = scope.parentElement;
    }
    throw new Error('Makro Kodu alanına ait etkin Makro Ekle düğmesi bulunamadı.');
  };
  const typeMacroCode = async (context, code) => {
    const { doc, field } = context;
    assertMacroContext(context);
    field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    for (const type of ['mousedown', 'mouseup', 'click']) {
      field.dispatchEvent(new doc.defaultView.MouseEvent(type, {
        bubbles: true, cancelable: true, view: doc.defaultView, button: 0,
        buttons: type === 'mousedown' ? 1 : 0
      }));
    }
    field.focus();
    await waitUntil(() => {
      assertMacroContext(context);
      return doc.activeElement === field;
    }, 'Makro Kodu alanına odaklanılamadı. Kod yazılmadı.');
    const setter = Object.getOwnPropertyDescriptor(doc.defaultView.HTMLInputElement.prototype, 'value').set;
    let typed = '';
    for (const digit of code) {
      assertMacroContext(context);
      if (field.value !== typed) throw new Error('Yazım sırasında Makro Kodu alanı değişti. İşlem durduruldu.');
      for (const type of ['keydown', 'keypress']) {
        const accepted = field.dispatchEvent(new doc.defaultView.KeyboardEvent(type, {
          key: digit, code: 'Digit' + digit, keyCode: 48 + Number(digit),
          which: 48 + Number(digit), charCode: type === 'keypress' ? 48 + Number(digit) : 0,
          bubbles: true, cancelable: true
        }));
        if (!accepted) throw new Error('HBYS makro kodu tuş girişini kabul etmedi.');
      }
      typed += digit;
      setter.call(field, typed);
      field.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
      field.dispatchEvent(new doc.defaultView.KeyboardEvent('keyup', {
        key: digit, code: 'Digit' + digit, keyCode: 48 + Number(digit),
        which: 48 + Number(digit), bubbles: true
      }));
      await pause(40);
    }
    // Ext JS'nin gecikmeli alan değişikliği kontrolünün tamamlanmasına izin ver.
    await pause(750);
    await waitUntil(() => macroPatientStable(context), 'Seçili hasta yükleme sonrasında doğrulanamadı.');
    // Kod işlendiğinde alan yenilenmiş veya kilitlenmiş olabilir. Eski alana dokunma.
    if (field.isConnected && shown(field) && !field.disabled && !field.readOnly &&
        field.value === code) {
      field.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
      field.blur();
      await pause(150);
    }
  };
  const admissionTriageActions = (root, doc, field) => {
    const enabled = button => !button.closest(
      '[disabled], [aria-disabled="true"], .x-item-disabled, .x-disabled, .x-btn-disabled'
    );
    let scope = root;
    while (scope?.isConnected) {
      const triage = [...scope.querySelectorAll('input[name="pol.triaj"]')].filter(shown);
      if (triage.length > 1) throw new Error('Kaydet alanında birden fazla Poliklinik formu var. Kayıt yapılmadı.');
      if (triage.length === 1 && triage[0] === field) {
        const buttons = [...scope.querySelectorAll('a[role="button"], button, .x-btn')].filter(shown);
        const saves = buttons.filter(button => outpatientLabel(button) === 'kaydet');
        const edits = buttons.filter(button =>
          /^(değiştir|düzenle)(?:\s*[\[(](?:insert|ınsert|ins|ıns)[\])])?$/u.test(cleanLabel(button.textContent || '')) &&
          enabled(button));
        if (saves.length > 1 || edits.length > 1) {
          throw new Error('Poliklinik kaydetme/düzenleme düğmesi belirsiz. Kayıt yapılmadı.');
        }
        if (saves.length || edits.length) {
          return { scope, saves: saves.filter(enabled), edits };
        }
      }
      if (scope === doc.body) break;
      scope = scope.parentElement;
    }
    return null;
  };
  const enterMacro = async (context, item, fromBatch = false) => {
    if (shortcutBusy && !fromBatch) return false;
    shortcutBusy = true;
    let sent = false;
    try {
      if (!macroItems.some(macro => macro.code === item.code && macro.label === item.label)) {
        throw new Error('Tanımsız makro.');
      }
      assertMacroContext(context);
      const { doc, field, root } = context;
      if (field.value.trim()) throw new Error('Makro Kodu alanı dolu. Önce mevcut kodu kontrol edip temizle.');
      const addButton = macroAddButton(context);
      const previous = macroRows(root, item.code);
      closeMacroMenu();
      sent = true;
      await typeMacroCode(context, item.code);
      // Bazı ekranlar kod değişince kendiliğinden ekleyebilir; tekrar eklemeyi önle.
      const changed = [...macroRows(root, item.code)].some(([row, text]) =>
        !previous.has(row) || previous.get(row) !== text);
      if (!changed && field.isConnected && shown(field) && !field.disabled &&
          !field.readOnly && field.value.trim() === item.code && addButton.isConnected &&
          !addButton.closest('[disabled], [aria-disabled="true"], .x-item-disabled')) {
        assertMacroContext(context);
        addButton.click();
      }
      // Gönderimden sonra hasta kontrolü sürer; giriş alanının yeniden çizilmesini hata sayma.
      await waitUntil(() => {
        if (!macroPatientStable(context)) return false;
        const current = macroRows(root.isConnected ? root : doc, item.code);
        return [...current].some(([row, text]) => !previous.has(row) || previous.get(row) !== text);
      }, 'Kod bir kez gönderildi; listede eklenmesi doğrulanamadı. Tekrar seçmeden önce Hizmet Listesi’ni kontrol et.');
      return true;
    } catch (error) {
      alert('[3.6.66] Makro: ' + error.message +
        (sent ? ' Kod otomatik yeniden gönderilmedi.' : ' Kod gönderilmedi.'));
      return false;
    } finally {
      if (!fromBatch) shortcutBusy = false;
    }
  };
  let macroBatchActive = false;
  let macroBatchCancel = false;
  const macroFieldLoading = context => {
    const { doc, field } = context;
    const rect = field.getBoundingClientRect();
    const view = doc.defaultView;
    const x = Math.max(1, Math.min(view.innerWidth - 1, rect.left + rect.width / 2));
    const y = Math.max(1, Math.min(view.innerHeight - 1, rect.top + rect.height / 2));
    const hit = doc.elementFromPoint(x, y);
    return !!hit?.closest('.x-mask, .x-mask-msg, .x-loadmask, .x-loading-mask');
  };
  const waitMacroReady = async original => {
    let stableSince = null;
    let stableField = null;
    let stableRoot = null;
    let stableAnchor = null;
    let reason = 'Alan bekleniyor';
    const timeout = 'Makro Kodu alanı hazır olmadı. Kalan makrolar gönderilmedi.';
    try {
      return await waitUntil(() => {
        if (macroBatchCancel) throw new Error('Kalan makrolar kullanıcı tarafından durduruldu.');
        if (!macroPatientStable(original)) {
          reason = 'Hasta listesi yenileniyor';
          stableSince = null;
          return null;
        }
        let latest;
        try { latest = macroContext(); } catch (_) {
          reason = 'Makro Kodu alanı bulunamıyor veya kullanılamıyor';
          stableSince = null;
          return null;
        }
        if (latest.doc !== original.doc || latest.patientSnapshot !== original.patientSnapshot) {
          throw new Error('Hasta veya başvuru değişti. Kalan makrolar gönderilmedi.');
        }
        const loading = macroFieldLoading(latest);
        if (loading || latest.field.value.trim() || latest.field.disabled || latest.field.readOnly) {
          reason = loading ? 'Makro alanını örten yükleme var' :
            latest.field.value.trim() ? 'Makro Kodu alanı dolu' : 'Makro alanı kilitli';
          stableSince = null;
          return null;
        }
        if (stableSince === null || stableField !== latest.field ||
            stableRoot !== latest.root || stableAnchor !== latest.anchor) {
          reason = 'Alan boş; kararlı kalması bekleniyor';
          stableSince = Date.now();
          stableField = latest.field;
          stableRoot = latest.root;
          stableAnchor = latest.anchor;
          return null;
        }
        return Date.now() - stableSince >= 900 ? latest : null;
      }, timeout);
    } catch (error) {
      if (error.message === timeout) throw new Error(timeout + ' Durum: ' + reason + '.');
      throw error;
    }
  };
  const runMacroBatch = async (original, selected) => {
    if (shortcutBusy || outpatientRunning || macroBatchActive || !selected.length) return;
    if (new Set(selected.map(item => item.code)).size !== selected.length ||
        selected.some(item => !macroItems.some(allowed => allowed.code === item.code && allowed.label === item.label))) return;
    shortcutBusy = true;
    macroBatchActive = true;
    macroBatchCancel = false;
    closeMacroMenu();
    const progress = document.createElement('div');
    progress.style.cssText = 'position:fixed;left:12px;top:20%;z-index:2147483647;background:white;color:#111;border:2px solid #285c8c;padding:12px;font:14px Arial;display:flex;flex-direction:column;gap:8px';
    progress.setAttribute('role', 'status');
    const text = document.createElement('span');
    const stop = document.createElement('button');
    stop.type = 'button';
    stop.textContent = 'Sıradakileri durdur';
    stop.onclick = () => { macroBatchCancel = true; stop.disabled = true; };
    progress.append(text, stop);
    document.body.appendChild(progress);
    let completed = 0;
    try {
      for (const item of selected) {
        if (macroBatchCancel) break;
        text.textContent = (completed + 1) + '/' + selected.length + ' · ' + item.label;
        await ensureMacroServiceList(original);
        const context = await waitMacroReady(original);
        assertMacroContext(context);
        if (macroBatchCancel) break;
        const success = await enterMacro(context, item, true);
        if (!success) break;
        completed++;
      }
    } catch (error) {
      alert('[3.6.66] Makro: ' + error.message);
    } finally {
      shortcutBusy = false;
      macroBatchActive = false;
      stop.remove();
      text.textContent = completed + '/' + selected.length + ' makro listede doğrulandı.' +
        (completed < selected.length ? ' Kalanlar gönderilmedi.' : '');
      setTimeout(() => progress.remove(), 5000);
    }
  };
  const handleMacroSelectionKey = event => {
    if (!macroMenu?.isConnected || !macroMenuKeys ||
        event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return false;
    const digit = /^[0-9]$/u.test(event.key || '') ? event.key :
      /^(?:Digit|Numpad)([0-9])$/u.exec(event.code || '')?.[1] ??
      (event.keyCode >= 48 && event.keyCode <= 57 ? String(event.keyCode - 48) :
       event.keyCode >= 96 && event.keyCode <= 105 ? String(event.keyCode - 96) : null);
    const enter = event.key === 'Enter' || ['Enter', 'NumpadEnter'].includes(event.code);
    const space = event.key === ' ' || event.code === 'Space' || event.keyCode === 32;
    const submit = enter || space;
    if (digit === null && !submit) return false;
    event.preventDefault();
    event.stopPropagation();
    const key = submit ? 'macro-menu-submit' : 'macro-menu-' + digit;
    if (event.repeat || pressedShortcuts.has(key)) return true;
    pressedShortcuts.add(key);
    if (submit) {
      if (!macroMenuKeys.submit.disabled) macroMenuKeys.submit.click();
    } else {
      macroMenuKeys.buttons.get(digit)?.click();
    }
    return true;
  };

  let macroMenuOpening = false;
  const toggleMacroMenu = async () => {
    if (macroMenu) { closeMacroMenu(); return; }
    if (shortcutBusy || outpatientRunning || macroMenuOpening || diagnosisMenuOpening) return;
    closeDiagnosisMenu();
    macroMenuOpening = true;
    try {
      if (document.getElementById('form-teknik-panel')) throw new Error('Önce teknik raporu kapat.');
      await ensureMacroServiceList();
      const context = macroContext();
      assertMacroContext(context);
      const panel = document.createElement('div');
      panel.id = 'poliklinik-makro-menu';
      panel.style.cssText = 'position:fixed;left:12px;top:20%;z-index:2147483647;background:white;color:#111;border:2px solid #285c8c;border-radius:8px;padding:12px;font:14px Arial;box-shadow:0 3px 14px #0005;display:flex;flex-direction:column;gap:6px;max-height:75vh;max-width:calc(100vw - 24px);overflow:auto;box-sizing:border-box';
      const heading = document.createElement('strong');
      heading.textContent = 'Makrolar · Rakam: seç · Boşluk / Enter: ekle · Esc: kapat';
      panel.appendChild(heading);
      const selectedCodes = new Set();
      const body = document.createElement('div');
      body.style.cssText = 'display:flex;gap:12px;align-items:flex-start';
      const choices = document.createElement('div');
      choices.style.cssText = 'display:flex;flex-direction:column;gap:6px;min-width:210px';
      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;flex-direction:column;gap:8px;position:sticky;top:0';
      const submit = document.createElement('button');
      submit.type = 'button';
      submit.textContent = 'Ekle (0)';
      submit.disabled = true;
      submit.style.cssText = 'min-width:88px;min-height:48px;padding:10px 14px;font:bold 15px Arial;cursor:pointer';
      const numberButtons = new Map();
      for (const [index, item] of macroItems.entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        const number = String(index + 1);
        button.textContent = number + ' · ' + item.label + ' (' + item.code + ')';
        button.setAttribute('aria-keyshortcuts', number);
        numberButtons.set(number, button);
        button.setAttribute('aria-pressed', 'false');
        button.style.cssText = 'min-height:42px;padding:10px 14px;border:2px solid #c4ced8;border-radius:6px;background:#f4f6f8;color:#111;font:14px Arial;text-align:left;cursor:pointer;touch-action:manipulation';
        button.addEventListener('click', () => {
          const selected = !selectedCodes.has(item.code);
          if (selected) selectedCodes.add(item.code);
          else selectedCodes.delete(item.code);
          button.setAttribute('aria-pressed', String(selected));
          button.style.backgroundColor = selected ? '#176b48' : '#f4f6f8';
          button.style.color = selected ? '#fff' : '#111';
          button.style.borderColor = selected ? '#176b48' : '#c4ced8';
          submit.disabled = selectedCodes.size === 0;
          submit.textContent = 'Ekle (' + selectedCodes.size + ')';
        });
        choices.appendChild(button);
      }
      submit.addEventListener('click', () => {
        if (submit.disabled) return;
        submit.disabled = true;
        void runMacroBatch(context, macroItems.filter(item => selectedCodes.has(item.code)));
      });
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'Kapat';
      close.style.cssText = 'min-height:40px;padding:8px 12px;cursor:pointer';
      close.onclick = closeMacroMenu;
      actions.append(submit, close);
      body.append(choices, actions);
      panel.appendChild(body);
      macroMenuKeys = { buttons: numberButtons, submit };
      macroMenu = panel;
      document.body.appendChild(panel);
    } catch (error) {
      alert('[3.6.66] Makro: ' + error.message);
    } finally {
      macroMenuOpening = false;
    }
  };
  const isMacroKey = event => event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey &&
    (['Digit5', 'Numpad5'].includes(event.code) || event.key === '5' || event.keyCode === 53 || event.keyCode === 101);

  let linkComparisonBusy = false;
  let linkComparisonClient = null;
  const resolveLinkTestFields = role => {
    const found = [];
    for (const { doc } of frameDocuments()) {
      const inputs = name => [...doc.querySelectorAll('input[name="' + name + '"]')].filter(shown);
      if (role === 'registration') {
        if (!['acilGelisSekli', 'triaj', 'birim', 'personel'].every(name =>
          inputs(name).filter(element => !element.disabled).length === 1)) continue;
      } else {
        if (doc.querySelectorAll('input[name="pol.triaj"]').length !== 1 ||
            outpatientTabs(doc, 'doktor notları').length !== 1) continue;
      }
      const patientFields = inputs('tcKimlikNo')
        .filter(element => role === 'registration' ? !element.readOnly : element.readOnly);
      const encounterFields = inputs('kodu').filter(element => element.readOnly);
      if (patientFields.length !== 1 || encounterFields.length !== 1) continue;
      found.push({ doc, patient: patientFields[0], encounterField: encounterFields[0] });
    }
    if (found.length !== 1) {
      throw new Error('Bu profil için tek bir gerçek hasta ve İşlem No alanı bulunamadı. Doğru ekranı aç.');
    }
    const fields = found[0];
    const tc = fields.patient.value.trim();
    const encounter = fields.encounterField.value.trim();
    if (!/^[0-9]{11}$/u.test(tc) || !/^[0-9]{1,20}$/u.test(encounter)) {
      throw new Error('Kimlik No ve İşlem No dolu olmalı. Bu test yeni kayıt oluşturmaz.');
    }
    return { ...fields, tc, encounter };
  };
  const runProfilePairTest = async () => {
    if (linkComparisonBusy || shortcutBusy || outpatientRunning || macroBatchActive) return;
    linkComparisonBusy = true;
    try {
      const api = typeof formDoldurSettings === 'object' ? formDoldurSettings : null;
      if (!api || typeof api.getLinkTestConfig !== 'function' ||
          typeof api.compareLinkFields !== 'function') {
        throw new Error('Bu test için Form Doldur yükleyicisini 3.4.2 sürümüne güncelle.');
      }
      const config = api.getLinkTestConfig();
      if (!['registration', 'outpatient'].includes(config.role) || !config.keyConfigured) {
        throw new Error('Tampermonkey menüsünden bu profilin görevini ve yerel test anahtarını ayarla.');
      }
      const snapshot = resolveLinkTestFields(config.role);
      if (!linkComparisonClient) {
        linkComparisonClient = [...crypto.getRandomValues(new Uint8Array(16))]
          .map(value => value.toString(16).padStart(2, '0')).join('');
      }
      // Hasta değerleri yalnızca bu bilgisayardaki doğrulanmış loopback uç noktasına gider.
      const response = await api.compareLinkFields({
        client: linkComparisonClient, tc: snapshot.tc, encounter: snapshot.encounter
      });
      if (!snapshot.patient.isConnected || !snapshot.encounterField.isConnected ||
          snapshot.patient.value.trim() !== snapshot.tc ||
          snapshot.encounterField.value.trim() !== snapshot.encounter) {
        throw new Error('Test sırasında bu ekrandaki hasta veya başvuru değişti. Sonuç geçersiz; iki tarafta yeniden test et.');
      }
      const messages = {
        waiting: 'Bu profilin örneği alındı. Şimdi diğer Chrome profilinde Ctrl+Alt+1 yap.',
        matching: 'İki profilden son 60 saniyede gönderilen TC ve İşlem No örnekleri eşleşiyor.',
        different_patient: 'İki profilde gönderilen hasta örnekleri farklı. İşlem başlatılmadı.',
        different_encounter: 'Hasta aynı, fakat İşlem No örnekleri farklı. İşlem başlatılmadı.',
        ambiguous: 'Aynı görevde birden fazla pencere örneği var. Fazla pencereleri kapatıp 60 saniye bekle.'
      };
      const message = messages[response.status];
      if (!message) throw new Error('Bilinmeyen yerel test yanıtı.');
      alert(message + '\nBu yalnızca gönderilen örneklerin karşılaştırmasıdır; canlı hasta takibi veya kayıt yapılmaz.');
    } catch (error) {
      alert('[3.6.66] Profil testi: ' + error.message);
    } finally {
      linkComparisonBusy = false;
    }
  };

  const diagnosisFavorites = [
  {
    "code": "J06.9",
    "label": "Akut üst solunum yolu enfeksiyonu"
  },
  {
    "code": "M79.9",
    "label": "Yumuşak doku bozukluğu"
  },
  {
    "code": "M54.5",
    "label": "Bel ağrısı"
  },
  {
    "code": "T78.4",
    "label": "Alerji"
  },
  {
    "code": "R42",
    "label": "Baş dönmesi"
  },
  {
    "code": "R51",
    "label": "Baş ağrısı"
  },
  {
    "code": "K52.9",
    "label": "Gastroenterit ve kolit"
  },
  {
    "code": "R11",
    "label": "Bulantı ve kusma"
  },
  {
    "code": "R10.4",
    "label": "Karın ağrısı"
  },
  {
    "code": "R07.4",
    "label": "Göğüs ağrısı"
  },
  {
    "code": "K02.9",
    "label": "Diş çürüğü"
  },
  {
    "code": "R00.2",
    "label": "Çarpıntı"
  },
  {
    "code": "H60.9",
    "label": "Otitis eksterna"
  },
  {
    "code": "I10",
    "label": "Esansiyel hipertansiyon"
  },
  {
    "code": "H66.9",
    "label": "Otitis media"
  },
  {
    "code": "F41.9",
    "label": "Anksiyete bozukluğu"
  },
  {
    "code": "M79.1",
    "label": "Miyalji"
  },
  {
    "code": "R50.9",
    "label": "Ateş"
  }
];
  let diagnosisMenu = null;
  let diagnosisMenuSubmit = null;
  let diagnosisMenuOpening = false;
  const closeDiagnosisMenu = () => {
    diagnosisMenu?.remove();
    diagnosisMenu = null;
    diagnosisMenuSubmit = null;
  };
  const diagnosisCodeText = text => (text || '').replace(/\s+/gu, '').toUpperCase();
  const diagnosisGridInfo = root => {
    const matches = [];
    for (const grid of root.querySelectorAll('.x-grid, .x-grid-panel')) {
      if (!shown(grid)) continue;
      const headers = [...grid.querySelectorAll('.x-column-header-text')];
      const compact = header => cleanLabel(header.textContent || '').replace(/[\s.:*]/gu, '');
      const code = headers.filter(header => ['kodu', 'kod'].includes(compact(header)));
      const name = headers.filter(header => ['tanıadı', 'tanı'].includes(compact(header)));
      // Raporda ana hasta tanı tablosunda Tanı Tipi; katalogda Adet sütunu var.
      if (code.length !== 1 || name.length !== 1 || !headers.some(header => compact(header) === 'tanıtipi') ||
          headers.some(header => ['adet', 'miktar'].includes(compact(header)))) continue;
      const column = header => header.closest('.x-column-header')?.id || header.id.replace(/-textEl$/u, '');
      matches.push({ grid, codeColumn: column(code[0]), nameColumn: column(name[0]) });
    }
    if (matches.length !== 1) throw new Error('Ana hasta tanı tablosu tek olarak bulunamadı. Tanı değiştirilmedi.');
    return matches[0];
  };
  const diagnosisPatientRows = root => {
    const { grid, codeColumn, nameColumn } = diagnosisGridInfo(root);
    const result = [];
    for (const row of grid.querySelectorAll('.x-grid-row, .x-grid3-row, .x-grid-item, [role="row"]')) {
      if (row.closest('.x-grid, .x-grid-panel') !== grid || !row.getClientRects().length) continue;
      const cells = [...row.querySelectorAll('.x-grid-cell, [role="gridcell"]')];
      const codeCell = cells.find(cell => cell.classList.contains('x-grid-cell-' + codeColumn));
      const nameCell = cells.find(cell => cell.classList.contains('x-grid-cell-' + nameColumn));
      if (!codeCell) continue;
      const code = diagnosisCodeText(codeCell.textContent);
      if (!/^[A-Z][0-9]{2}(?:\.[0-9A-Z]{1,4})?$/u.test(code)) continue;
      const key = row.getAttribute('data-recordid') || /-record-(.+)$/u.exec(row.id || '')?.[1] || null;
      result.push({ code, key, row, codeCell: codeCell.querySelector('.x-grid-cell-inner') || codeCell,
        name: (nameCell?.textContent || '').replace(/\s+/gu, ' ').trim() });
    }
    return result;
  };
  const diagnosisSignature = rows => JSON.stringify(rows.map(row => [row.code, row.key]).sort());
  const diagnosisCodeCounts = rows => {
    const counts = new Map();
    for (const row of rows) counts.set(row.code, (counts.get(row.code) || 0) + 1);
    return JSON.stringify([...counts].sort());
  };
  const diagnosisGridAction = (grid, iconClass) => {
    const buttons = new Set();
    for (const icon of grid.querySelectorAll('.x-btn-icon-el.' + iconClass)) {
      const button = icon.closest('a[role="button"], button, .x-btn');
      if (button && button.closest('.x-grid, .x-grid-panel') === grid && shown(button) &&
          !button.closest('[disabled], [aria-disabled="true"], .x-item-disabled, .x-disabled, .x-btn-disabled')) {
        buttons.add(button);
      }
    }
    if (buttons.size !== 1) throw new Error('Hasta tanı tablosunun ' + (iconClass === 'sil' ? 'Tanı Sil' : 'Ekle') +
      ' düğmesi tek ve etkin bulunamadı.');
    return [...buttons][0];
  };
  const diagnosisContext = () => {
    const matches = [];
    for (const { doc } of frameDocuments()) {
      for (const anchor of doc.querySelectorAll('input[name="pol.triaj"]')) {
        let root = anchor.parentElement;
        while (root) {
          if (shown(root) && outpatientTabs(root, 'doktor notları').length === 1 &&
              outpatientTabs(root, 'muayene bilgileri').length === 1) {
            matches.push({ doc, root, anchor });
            break;
          }
          root = root.parentElement;
        }
      }
    }
    if (matches.length !== 1) throw new Error('Tek bir Poliklinik ekranı bulunamadı.');
    const context = matches[0];
    const selected = macroPatientRows(context.doc);
    if (selected.length !== 1) throw new Error('Soldaki hasta listesinden tek hasta seç.');
    context.patientSnapshot = selected[0].textContent;
    return context;
  };
  const assertDiagnosisPatient = context => {
    if (!macroPatientStable(context) || !context.root.isConnected || !context.anchor.isConnected) {
      throw new Error('Hasta, başvuru veya Poliklinik ekranı değişti. Tanı işlemi durduruldu.');
    }
  };
  const diagnosisPickerWindows = doc => {
    const windows = new Set();
    for (const done of outpatientActions(doc, 'tamam')) {
      const dialog = done.closest('.x-window');
      if (!dialog) continue;
      const search = [...dialog.querySelectorAll('input[type="search"][name="name"]')].filter(shown);
      if (search.length === 1 && dialog.querySelectorAll('.x-grid').length >= 2) windows.add(dialog);
    }
    return [...windows];
  };
  const diagnosisPickerOpen = dialog => dialog.isConnected && outpatientActions(dialog, 'tamam').length === 1;
  const addReplacementDiagnosis = async (context, code) => {
    const { root, doc } = context;
    const wait = (find, message) => waitUntil(() => { assertDiagnosisPatient(context); return find(); }, message);
    if (diagnosisPickerWindows(doc).length) throw new Error('Önce açık Tanı Ekleme Listesi’ni kapat.');
    diagnosisGridAction(diagnosisGridInfo(root).grid, 'ekle').click();
    const dialog = await wait(() => {
      const dialogs = diagnosisPickerWindows(doc);
      if (dialogs.length > 1) throw new Error('Birden fazla Tanı Ekleme Listesi açıldı.');
      return dialogs[0];
    }, 'Tanı Ekleme Listesi bulunamadı. Eski tanı silinmedi.');
    const visibleCells = () => diagnosisCells(dialog, code).filter(shown);
    if (!visibleCells().length) {
      // Sık kullanılanlarda bulunmayan kodu tüm tanılar kataloğunda ara.
      const catalogTabs = outpatientTabs(dialog, 'tanılar');
      if (catalogTabs.length > 1) throw new Error('Tanılar sekmesi belirsiz. Eski tanı silinmedi.');
      if (catalogTabs.length === 1) {
        catalogTabs[0].click();
        await pause(300);
        assertDiagnosisPatient(context);
      }
    }
    if (!visibleCells().length) {
      const search = [...dialog.querySelectorAll('input[type="search"][name="name"]')]
        .filter(field => shown(field) && !field.disabled && !field.readOnly);
      if (search.length !== 1) throw new Error('Tanı arama alanı bulunamadı. Eski tanı silinmedi.');
      const setter = Object.getOwnPropertyDescriptor(doc.defaultView.HTMLInputElement.prototype, 'value').set;
      search[0].focus();
      setter.call(search[0], code);
      search[0].dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
      search[0].dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
      const digit = code.slice(-1);
      search[0].dispatchEvent(new doc.defaultView.KeyboardEvent('keyup', {
        key: digit, code: 'Digit' + digit, keyCode: digit.charCodeAt(0), which: digit.charCodeAt(0), bubbles: true
      }));
      // HBYS arama alanı Enter / specialkey olayını bekleyebilir.
      for (const type of ['keydown', 'keypress', 'keyup']) {
        assertDiagnosisPatient(context);
        if (!search[0].isConnected || !diagnosisPickerOpen(dialog)) {
          throw new Error('Tanı arama ekranı değişti. Eski tanı silinmedi.');
        }
        search[0].dispatchEvent(new doc.defaultView.KeyboardEvent(type, {
          key: 'Enter', code: 'Enter', keyCode: 13, which: 13, charCode: type === 'keypress' ? 13 : 0,
          bubbles: true, cancelable: true
        }));
      }
    }
    const cell = await wait(() => {
      const cells = visibleCells();
      if (cells.length > 1) throw new Error('Hedef tanı birden fazla satırda bulundu. Eski tanı silinmedi.');
      return cells[0];
    }, 'Seçilen tanı katalogda bulunamadı. Eski tanı silinmedi.');
    for (const [type, detail] of [['mousedown', 1], ['mouseup', 1], ['click', 1],
      ['mousedown', 2], ['mouseup', 2], ['click', 2], ['dblclick', 2]]) {
      assertDiagnosisPatient(context);
      if (!cell.isConnected || !diagnosisPickerOpen(dialog)) break;
      cell.dispatchEvent(new doc.defaultView.MouseEvent(type, {
        bubbles: true, cancelable: true, view: doc.defaultView, button: 0,
        buttons: type === 'mousedown' ? 1 : 0, detail
      }));
    }
    await wait(() => diagnosisCells(dialog, code).length >= 2 ||
      (!diagnosisPickerOpen(dialog) && diagnosisPatientRows(root).some(row => row.code === code)),
      'Yeni tanı seçimi doğrulanamadı. Eski tanı silinmedi.');
    if (diagnosisPickerOpen(dialog)) uniqueAction(dialog, 'tamam').click();
    await wait(() => !diagnosisPickerOpen(dialog) && diagnosisPatientRows(root).some(row => row.code === code),
      'Yeni tanı ana tabloda doğrulanamadı. Eski tanı silinmedi.');
  };
  const findOldDiagnosis = (rows, old) => {
    const matches = rows.filter(row => row.code === old.code && (old.key === null || row.key === old.key));
    if (matches.length > 1) throw new Error('Değiştirilecek eski tanı belirsiz. Silme yapılmadı.');
    return matches[0] || null;
  };
  const removeReplacedDiagnosis = async (context, old, newCode) => {
    const { root, doc } = context;
    assertDiagnosisPatient(context);
    const target = findOldDiagnosis(diagnosisPatientRows(root), old);
    if (!target) throw new Error('Eski tanı değişmiş; silme yapılmadı.');
    const messageBoxes = () => [...doc.querySelectorAll('.x-message-box, [role="alertdialog"]')].filter(shown);
    if (messageBoxes().length) throw new Error('Önce açık HBYS uyarısını kapat. Eski tanı silinmedi.');
    target.codeCell.click();
    await waitUntil(() => {
      assertDiagnosisPatient(context);
      const selected = [...diagnosisGridInfo(root).grid.querySelectorAll('.x-grid-row-selected, .x-grid-item-selected')];
      return selected.length === 1 && selected[0] === target.row;
    }, 'Silinecek tanı satırı seçilemedi.');
    assertDiagnosisPatient(context);
    if (!diagnosisPatientRows(root).some(row => row.code === newCode)) throw new Error('Yeni tanı kayboldu. Silme yapılmadı.');
    diagnosisGridAction(diagnosisGridInfo(root).grid, 'sil').click();
    const confirmed = new Set();
    await waitUntil(() => {
      assertDiagnosisPatient(context);
      const rows = diagnosisPatientRows(root);
      if (!rows.some(row => row.code === newCode)) throw new Error('Yeni tanı bulunamıyor. İşlemi kontrol et.');
      if (!findOldDiagnosis(rows, old)) return true;
      const boxes = messageBoxes();
      if (boxes.length > 1) throw new Error('Birden fazla HBYS uyarısı açıldı. Onay verilmedi.');
      if (boxes.length === 1 && !confirmed.has(boxes[0])) {
        const box = boxes[0];
        const text = normalize(box.textContent || '');
        if (!/(tanı|kayıt|kaydı)/u.test(text) || !/sil/u.test(text)) {
          throw new Error('Beklenmeyen HBYS uyarısı açıldı. Onay verilmedi.');
        }
        const yes = outpatientActions(box, 'evet');
        if (yes.length !== 1) throw new Error('Tanı silme onayı tek olarak bulunamadı.');
        confirmed.add(box);
        yes[0].click();
      }
      return false;
    }, 'Eski tanının kaldırıldığı doğrulanamadı. Listeyi kontrol et.');
  };
  const expectedDiagnosisCodes = (rows, targetCodes, oldIndex) => {
    const expected = rows.map(row => ({ code: row.code }));
    const old = oldIndex >= 0 ? rows[oldIndex] : null;
    if (old && !targetCodes.includes(old.code)) expected.splice(oldIndex, 1);
    for (const code of targetCodes) {
      if (!expected.some(row => row.code === code)) expected.push({ code });
    }
    return diagnosisCodeCounts(expected);
  };
  const applyDiagnosisReplacement = async (context, targets, oldIndex) => {
    if (shortcutBusy || outpatientRunning || macroBatchActive) return;
    if (!Array.isArray(targets) || !targets.length ||
        new Set(targets.map(item => item.code)).size !== targets.length ||
        !targets.every(target => diagnosisFavorites.some(item => item.code === target.code && item.label === target.label))) return;
    shortcutBusy = true;
    let mutationStarted = false;
    try {
      assertDiagnosisPatient(context);
      openOutpatientTab(context.root, 'muayene bilgileri');
      const initial = diagnosisPatientRows(context.root);
      if (diagnosisSignature(initial) !== context.diagnosisSnapshot) {
        throw new Error('Menü açıldıktan sonra tanılar değişti. Menüyü yeniden aç.');
      }
      if ((initial.length && (!Number.isInteger(oldIndex) || !initial[oldIndex])) ||
          (!initial.length && oldIndex !== -1)) throw new Error('Değiştirilecek tanıyı seç.');
      const old = initial[oldIndex] || null;
      const targetCodes = targets.map(target => target.code);
      if (targets.length === 1 && old?.code === targetCodes[0]) { closeDiagnosisMenu(); return; }
      const expected = expectedDiagnosisCodes(initial, targetCodes, oldIndex);
      closeDiagnosisMenu();
      const fields = [...context.root.querySelectorAll('input[name="pol.triaj"]')].filter(shown);
      if (fields.length !== 1) throw new Error('Poliklinik formu doğrulanamadı.');
      const actions = admissionTriageActions(context.root, context.doc, fields[0]);
      if (actions && !actions.saves.length && actions.edits.length === 1) {
        actions.edits[0].click();
        await waitUntil(() => {
          assertDiagnosisPatient(context);
          try { return diagnosisGridAction(diagnosisGridInfo(context.root).grid, 'ekle'); } catch (_) { return null; }
        }, 'Tanı düzenleme açılamadı.');
      }
      assertDiagnosisPatient(context);
      for (const target of targets) {
        assertDiagnosisPatient(context);
        if (!diagnosisPatientRows(context.root).some(row => row.code === target.code)) {
          mutationStarted = true;
          await addReplacementDiagnosis(context, target.code);
        }
      }
      assertDiagnosisPatient(context);
      if (!targetCodes.every(code => diagnosisPatientRows(context.root).some(row => row.code === code))) {
        throw new Error('Seçilen tanıların tamamı doğrulanamadı. Eski tanı silinmedi.');
      }
      if (old && !targetCodes.includes(old.code)) {
        mutationStarted = true;
        await removeReplacedDiagnosis(context, old, targetCodes[0]);
      }
      const verify = () => {
        assertDiagnosisPatient(context);
        if (diagnosisCodeCounts(diagnosisPatientRows(context.root)) !== expected) {
          throw new Error('Son tanı listesi beklenen sonuçla uyuşmuyor. Otomatik Kaydet’e basılmadı.');
        }
      };
      verify();
      const save = await waitUntil(() => {
        verify();
        const triage = [...context.root.querySelectorAll('input[name="pol.triaj"]')].filter(shown);
        if (triage.length !== 1) throw new Error('Kaydetmeden önce form değişti.');
        const current = admissionTriageActions(context.root, context.doc, triage[0]);
        return current?.saves.length === 1 ? current.saves[0] : null;
      }, 'Etkin Kaydet düğmesi bulunamadı. Tanı listesini kontrol et.');
      verify();
      save.click();
    } catch (error) {
      alert('[3.6.66] Tanı: ' + error.message + (mutationStarted ?
        ' Tanı listesinde kısmi değişiklik olabilir; yeniden denemeden önce kontrol et.' : ''));
    } finally {
      shortcutBusy = false;
    }
  };
  const toggleDiagnosisMenu = async () => {
    if (diagnosisMenu) { closeDiagnosisMenu(); return; }
    if (shortcutBusy || outpatientRunning || macroBatchActive || macroMenuOpening || diagnosisMenuOpening) return;
    diagnosisMenuOpening = true;
    try {
      if (document.getElementById('form-teknik-panel')) throw new Error('Önce teknik raporu kapat.');
      closeMacroMenu();
      const context = diagnosisContext();
      assertDiagnosisPatient(context);
      openOutpatientTab(context.root, 'muayene bilgileri');
      const rows = await waitUntil(() => {
        assertDiagnosisPatient(context);
        try { return diagnosisPatientRows(context.root); } catch (_) { return null; }
      }, 'Hasta tanı tablosu açılamadı.');
      context.diagnosisSnapshot = diagnosisSignature(rows);
      const panel = document.createElement('div');
      panel.id = 'poliklinik-tani-menu';
      panel.style.cssText = 'position:fixed;left:12px;top:8%;max-height:84vh;max-width:calc(100vw - 24px);width:680px;overflow:auto;box-sizing:border-box;z-index:2147483647;background:white;color:#111;border:2px solid #285c8c;border-radius:8px;padding:14px;font:14px Arial;display:flex;flex-direction:column;gap:10px;box-shadow:0 3px 14px #0005';
      const heading = document.createElement('strong');
      heading.textContent = 'Tanı değiştir · Alt+6 / Esc ile kapat';
      const oldSelect = document.createElement('select');
      oldSelect.setAttribute('aria-label', 'Değiştirilecek mevcut tanı');
      oldSelect.style.cssText = 'padding:10px;font:14px Arial';
      let oldIndex = rows.length === 1 ? 0 : -1;
      if (rows.length !== 1) {
        const option = document.createElement('option');
        option.value = '-1';
        option.textContent = rows.length ? 'Değiştirilecek tanıyı seç' : 'Mevcut tanı yok — yeni tanı eklenecek';
        oldSelect.appendChild(option);
      }
      rows.forEach((row, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = row.code + ' · ' + row.name;
        oldSelect.appendChild(option);
      });
      oldSelect.value = String(oldIndex);
      oldSelect.disabled = rows.length < 2;
      const numberInput = document.createElement('input');
      numberInput.type = 'text';
      numberInput.inputMode = 'numeric';
      numberInput.maxLength = 2;
      numberInput.placeholder = 'Tanı numarası yaz + Boşluk (ör. 12)';
      numberInput.setAttribute('aria-label', 'Tanı sıra numarası');
      numberInput.style.cssText = 'padding:12px;font:bold 16px Arial';
      const numberStatus = document.createElement('div');
      numberStatus.setAttribute('role', 'status');
      numberStatus.textContent = 'Numarayı yazıp Boşluk’a bas: tanıyı uygula ve kaydet.';
      const search = document.createElement('input');
      search.type = 'search';
      search.placeholder = 'Tanı kodu veya adıyla ara';
      search.setAttribute('aria-label', 'Sık kullanılan tanılarda ara');
      search.style.cssText = 'padding:10px;font:14px Arial';
      const buttons = document.createElement('div');
      buttons.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:6px';
      const selected = new Map();
      const chosenLabel = document.createElement('div');
      chosenLabel.textContent = 'Yeni tanı seçilmedi.';
      const rendered = [];
      const submit = document.createElement('button');
      submit.type = 'button';
      submit.textContent = rows.length ? 'Seçilen tanıyla değiştir ve kaydet' : 'Tanıyı ekle ve kaydet';
      submit.disabled = true;
      submit.style.cssText = 'padding:12px;font:bold 14px Arial;cursor:pointer';
      const update = () => {
        submit.disabled = !selected.size || (rows.length > 0 && oldIndex < 0);
        chosenLabel.textContent = selected.size ?
          'Seçilen tanılar (' + selected.size + '): ' + [...selected.keys()].join(', ') : 'Yeni tanı seçilmedi.';
      };
      for (const [index, item] of diagnosisFavorites.entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = (index + 1) + '. ' + item.code + ' · ' + item.label;
        button.style.cssText = 'min-height:44px;padding:9px;text-align:left;border:2px solid #c4ced8;border-radius:6px;background:#f4f6f8;color:#111;cursor:pointer';
        button.setAttribute('aria-pressed', 'false');
        button.onclick = () => {
          const wasSelected = selected.has(item.code);
          selected.clear();
          if (!wasSelected) selected.set(item.code, item);
          for (const entry of rendered) {
            const active = selected.has(entry.item.code);
            entry.button.setAttribute('aria-pressed', String(active));
            entry.button.style.backgroundColor = active ? '#176b48' : '#f4f6f8';
            entry.button.style.color = active ? '#fff' : '#111';
          }
          update();
        };
        rendered.push({ item, button });
        buttons.appendChild(button);
      }
      search.oninput = () => {
        const query = normalize(search.value);
        const codeQuery = diagnosisCodeText(search.value);
        for (const entry of rendered) {
          entry.button.hidden = !diagnosisCodeText(entry.item.code).includes(codeQuery) &&
            !normalize(entry.item.label).includes(query);
        }
        update();
      };
      oldSelect.onchange = () => { oldIndex = Number(oldSelect.value); update(); numberInput.focus(); };
      submit.onclick = () => {
        if (submit.disabled || !selected.size) return;
        submit.disabled = true;
        void applyDiagnosisReplacement(context, [...selected.values()], oldIndex);
      };
      numberInput.onkeydown = event => {
        if (!(event.code === 'Space' || event.key === ' ')) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        const value = numberInput.value.trim();
        const number = /^[1-9][0-9]?$/u.test(value) ? Number(value) : 0;
        const item = diagnosisFavorites[number - 1];
        if (!item) {
          numberStatus.textContent = '1–' + diagnosisFavorites.length + ' arasında bir numara yaz.';
          numberInput.select();
          return;
        }
        if (rows.length > 0 && oldIndex < 0) {
          numberStatus.textContent = 'Önce değiştirilecek mevcut tanıyı seç, ardından Boşluk’a bas.';
          oldSelect.focus();
          return;
        }
        if (shortcutBusy || outpatientRunning || macroBatchActive) return;
        numberInput.disabled = true;
        submit.disabled = true;
        void applyDiagnosisReplacement(context, [item], oldIndex);
      };
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'Kapat';
      close.onclick = closeDiagnosisMenu;
      panel.append(heading, oldSelect, numberInput, numberStatus, search, chosenLabel, buttons, submit, close);
      diagnosisMenu = panel;
      diagnosisMenuSubmit = submit;
      document.body.appendChild(panel);
      numberInput.focus();
    } catch (error) {
      alert('[3.6.66] Tanı: ' + error.message);
    } finally {
      diagnosisMenuOpening = false;
    }
  };
  const isDiagnosisMenuKey = event => event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey &&
    (['Digit6', 'Numpad6'].includes(event.code) || event.key === '6' || event.keyCode === 54 || event.keyCode === 102);
  const handleDiagnosisMenuKey = event => {
    if (!diagnosisMenu?.isConnected || event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return false;
    const escape = event.key === 'Escape' || event.code === 'Escape';
    const enter = event.key === 'Enter' || ['Enter', 'NumpadEnter'].includes(event.code);
    if (!escape && !enter) return false;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return true;
    if (escape) closeDiagnosisMenu();
    else if (diagnosisMenuSubmit && !diagnosisMenuSubmit.disabled) diagnosisMenuSubmit.click();
    return true;
  };

  const shortcutNumber = event => {
    if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey) return 0;
    if (['Digit1', 'Numpad1'].includes(event.code) || event.key === '1' ||
        event.keyCode === 49 || event.keyCode === 97) return 1;
    if (['Digit2', 'Numpad2'].includes(event.code) || event.key === '2' ||
        event.keyCode === 50 || event.keyCode === 98) return 2;
    if (['Digit3', 'Numpad3'].includes(event.code) || event.key === '3' ||
        event.keyCode === 51 || event.keyCode === 99) return 3;
    if (['Digit4', 'Numpad4'].includes(event.code) || event.key === '4' ||
        event.keyCode === 52 || event.keyCode === 100) return 4;
    return 0;
  };
  const isOutpatientPatientGrid = grid => {
    const headers = [...grid.querySelectorAll('.x-column-header-text, [role="columnheader"]')]
      .map(header => cleanLabel(header.textContent || '').replace(/[\s.:*]/gu, ''));
    return headers.includes('kabul') && headers.includes('sevktarihi') &&
      headers.some(header => ['adısoyadı', 'adsoyad', 'adsoyadı', 'adıvesoyadı'].includes(header));
  };
  // Ext JS iç içe panellerde aynı sütunları iki kez gösterebilir.
  const pairingGrids = doc => [...doc.querySelectorAll('.x-grid,.x-grid-panel')].filter(grid =>
    shown(grid) && isOutpatientPatientGrid(grid) &&
    [...grid.querySelectorAll('.x-column-header-text,[role=columnheader]')].some(h =>
      h.closest('.x-grid,.x-grid-panel') === grid && cleanLabel(h.textContent) === 'kabul'));
  const readOutpatientEncounter = doc => {
    const fields = [...doc.querySelectorAll('input[name="kodu"]')].filter(field => field.readOnly && shown(field));
    const value = fields.length === 1 ? fields[0].value.trim() : '';
    return /^[0-9]{1,20}$/u.test(value) ? { field: fields[0], value } : null;
  };
  // Diğer panellerin maskeleri hasta listesinin sorgulanmasını engellemesin.
  function maskOver(element) {
    if (!element) return false;
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    const r = element.getBoundingClientRect();
    const left = Math.max(0, r.left), right = Math.min(view.innerWidth, r.right);
    const top = Math.max(0, r.top), bottom = Math.min(view.innerHeight, r.bottom);
    if (right <= left || bottom <= top) return false;
    const hit = doc.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return !!hit?.closest('.x-mask,.x-mask-msg,.x-loadmask,.x-loading-mask');
  }
  function patientListCovered(grid, button = null) {
    const first = shiftRows(grid)[0];
    const cell = first?.querySelector('.x-grid-cell-inner,.x-grid3-cell-inner');
    return [grid, first, cell, button].some(maskOver);
  }
  let outpatientListRefreshing = false;
  if (typeof formDoldurSettings === 'object' && formDoldurSettings?.beforeRegistrationSave) {
    formDoldurSettings.matchPopup = doc => {
      const grids = pairingGrids(doc);
      return grids.length !== 1 || [...doc.querySelectorAll('.x-message-box,[aria-modal=true],.x-mask,.x-mask-msg,[role=alertdialog],[role=dialog],.x-window')]
        .some(e => shown(e) && !e.contains(grids[0]));
    };
    const reasonForWait = (doc, matchingOnly = false) => {
      if (shortcutBusy || outpatientRunning || outpatientListRefreshing || macroBatchActive ||
          macroMenuOpening || diagnosisMenuOpening) return 'Diğer işlem sürüyor';
      if (document.querySelector('#form-teknik-panel,#poliklinik-makro-menu,#poliklinik-tani-menu'))
        return 'Açık menüyü kapat';
      const grids = pairingGrids(doc);
      if (!grids.length) return 'Hasta listesi tanınmadı';
      if (grids.length > 1) return 'Birden fazla hasta listesi açık';
      const grid = grids[0];
      const popup = [...doc.querySelectorAll('.x-window,[role=dialog],[role=alertdialog],[aria-modal=true],.x-message-box')]
        .some(dialog => shown(dialog) && !dialog.contains(grid));
      if (popup) return 'Açık pencere veya uyarı var';
      if (grid.getAttribute('aria-busy') === 'true') return 'Hasta listesi meşgul';
      if (patientListCovered(grid)) return 'Hasta listesi örtülü';
      if (!matchingOnly && [...doc.querySelectorAll('.x-mask,.x-mask-msg')].some(shown))
        return 'Diğer panel yükleniyor';
      const active = doc.activeElement;
      if (active && shown(active) && active.matches('textarea,[contenteditable=true],input:not([readonly]):not([disabled])') &&
          !active.matches('input[type=button],input[type=submit],input[type=checkbox],input[type=radio]') &&
          (doc.hasFocus() || active.matches('textarea,[contenteditable=true]') || active.value))
        return 'Yazı alanı etkin · Boş alana tıkla';
      return '';
    };
    formDoldurSettings.matchWaitReason = reasonForWait;
    formDoldurSettings.matchScreenIdle = doc => !reasonForWait(doc);
  }
  function clickVisitRow(doc, row) {
    row.scrollIntoView({ block: 'nearest' });
    const cell = row.querySelector('.x-grid-cell-inner, .x-grid3-cell-inner') || row;
    for (const type of ['mousedown', 'mouseup', 'click']) {
      cell.dispatchEvent(new doc.defaultView.MouseEvent(type, {
        bubbles: true, cancelable: true, view: doc.defaultView, button: 0,
        buttons: type === 'mousedown' ? 1 : 0
      }));
    }
  }
  function shiftRows(grid) {
      const gridSelector = '.x-grid, .x-grid-panel';
      return [...grid.querySelectorAll('.x-grid-row, .x-grid3-row, .x-grid-item')]
        .filter(row => row.closest(gridSelector) === grid && row.getClientRects().length &&
          !row.matches('.x-grid-group-hd, .x-grid-row-summary, .x-grid-rowbody-tr'));
  }
  async function refreshShiftList(doc, grid, openDialog, afterReload = false, valid = () => true) {
      const rows = () => shiftRows(grid);
      const gridSelector = ".x-grid, .x-grid-panel";
      const loading = () => grid.getAttribute('aria-busy') === 'true' ||
        patientListCovered(grid);
      if (loading()) throw new Error('Hasta listesi yükleniyor. Yükleme bitince tekrar dene.');
      const refreshButtons = new Set();
      for (const icon of grid.querySelectorAll('.x-tbar-loading, .x-tbar-refresh, [data-qtip], [title], [aria-label]')) {
        const labels = ['data-qtip', 'title', 'aria-label'].map(name => cleanLabel(icon.getAttribute(name) || ''));
        if (!icon.matches('.x-tbar-loading, .x-tbar-refresh') &&
            !labels.some(label => ['yenile', 'listeyi yenile', 'sayfayı yenile', 'refresh'].includes(label))) continue;
        const button = icon.closest('a[role="button"], button, .x-btn');
        if (button?.closest(gridSelector) === grid && shown(button) &&
            !button.closest('[disabled], [aria-disabled="true"], .x-item-disabled, .x-btn-disabled')) {
          refreshButtons.add(button);
        }
      }
      const query = outpatientActions(doc, 'sorgula');
      const refresh = refreshButtons.size === 1 ? [...refreshButtons][0] :
        refreshButtons.size === 0 && query.length === 1 ? query[0] : null;
      if (!refresh && afterReload && refreshButtons.size === 0 && query.length === 0) {
        return {first:rows()[0] || null};
      }
      if (!refresh || (afterReload && patientListCovered(grid, refresh))) throw new Error('Hasta listesinin yenileme düğmesi bulunamadı.');
      const before = rows()[0] || null;
      let sawLoading = false;
      let settledAt = 0;
      let lastFirst;
      refresh.click();
      return waitUntil(() => {
        if (!shown(grid) || openDialog() || !valid()) throw new Error('Poliklinik ekranı değişti. Hasta seçilmedi.');
        if (loading()) {
          sawLoading = true;
          settledAt = 0;
          return null;
        }
        const first = rows()[0] || null;
        if (!sawLoading && first === before) return null;
        if (!settledAt || first !== lastFirst) {
          lastFirst = first;
          settledAt = Date.now();
          return null;
        }
        return Date.now() - settledAt >= 300 ? { first } : null;
      }, 'Hasta listesinin yenilendiği doğrulanamadı. Hasta seçilmedi.');
  }
  const refreshOutpatientPatients = async () => {
    if (outpatientListRefreshing || shortcutBusy || outpatientRunning || macroBatchActive ||
        macroMenu || diagnosisMenu || macroMenuOpening || diagnosisMenuOpening ||
        document.getElementById('form-teknik-panel')) return;
    const gridSelector = '.x-grid, .x-grid-panel';
    const contexts = [];
    let outpatientFound = false;
    for (const { doc } of frameDocuments()) {
      const active = outpatientTabs(doc, 'poliklinik').some(tab =>
        tab.getAttribute('aria-selected') === 'true' || tab.classList.contains('x-tab-active'));
      const detail = outpatientTabs(doc, 'muayene bilgileri').length &&
        outpatientTabs(doc, 'doktor notları').length;
      if (!active && !detail) continue;
      outpatientFound = true;
      for (const grid of doc.querySelectorAll(gridSelector)) {
        if (shown(grid) && isOutpatientPatientGrid(grid)) contexts.push({ doc, grid });
      }
    }
    if (!outpatientFound) return;
    outpatientListRefreshing = true;
    shortcutBusy = true;
    let selection = null;
    try {
      if (contexts.length !== 1) throw new Error('Tek bir Poliklinik hasta listesi bulunamadı.');
      const { doc, grid } = contexts[0];
      const openDialog = () => [...doc.querySelectorAll('.x-window, [role="dialog"], [role="alertdialog"]')]
        .some(dialog => !dialog.contains(grid) && shown(dialog));
      if (openDialog()) throw new Error('Önce açık HBYS penceresini kapat.');
      const result = await refreshShiftList(doc, grid, openDialog);
      if (result.first) {
        const rows = () => shiftRows(grid);
        const previous = macroPatientRows(doc);
        const wasSelected = previous.length === 1 && previous[0] === result.first;
        const previousEncounter = readOutpatientEncounter(doc)?.value;
        clickVisitRow(doc, result.first);
        const encounter = await waitUntil(() => {
          if (!shown(grid) || openDialog() || rows()[0] !== result.first) {
            throw new Error('Hasta listesi veya seçili satır değişti. Alt+4 başlatılmadı.');
          }
          const selected = macroPatientRows(doc);
          const current = readOutpatientEncounter(doc);
          return selected.length === 1 && selected[0] === result.first &&
            current && (wasSelected || current.value !== previousEncounter) ? current : null;
        }, 'İlk hastanın işlem numarası doğrulanamadı. Alt+4 başlatılmadı.');
        selection = { doc, row: result.first, encounter: encounter.value, encounterField: encounter.field };
      }
    } catch (error) {
      console.warn('[Form Doldur] Çift Shift: Hasta listesi işlemi durdu.');
    } finally {
      shortcutBusy = false;
      outpatientListRefreshing = false;
    }
    if (selection) await runOutpatient(selection);
  };
  const pressedShortcuts = new Set();
  const watched = new WeakSet();
  const bindDiagnostics = () => {
    for (const { doc } of frameDocuments()) {
      const view = doc.defaultView;
      if (!view || watched.has(view)) continue;
      watched.add(view);
      const ctrlTap = createModifierTapHandler('Control', focusIdentity);
      const shiftTap = createModifierTapHandler('Shift', () => void refreshOutpatientPatients(), 750);
      view.addEventListener('keyup', event => {
        pressedShortcuts.clear();
        ctrlTap.keyup(event);
        shiftTap.keyup(event);
      }, true);
      view.addEventListener('blur', event => {
        pressedShortcuts.clear();
        ctrlTap.reset();
        if (event.target === view) shiftTap.reset();
      }, true);
      view.addEventListener('keydown', event => {
        ctrlTap.keydown(event);
        shiftTap.keydown(event);
        if (handleDiagnosisMenuKey(event)) return;
        if (isDiagnosisMenuKey(event)) {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat && !pressedShortcuts.has('diagnosis-menu')) {
            pressedShortcuts.add('diagnosis-menu');
            void toggleDiagnosisMenu();
          }
          return;
        }
        if (handleMacroSelectionKey(event)) return;
        if (isLinkProbeKey(event)) {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat && !pressedShortcuts.has('link-probe') &&
              !shortcutBusy && !outpatientRunning && !macroBatchActive) {
            pressedShortcuts.add('link-probe');
            void runProfilePairTest();
          }
          return;
        }
        if ((event.key === 'Escape' || event.code === 'Escape') && macroBatchActive) {
          event.preventDefault();
          event.stopPropagation();
          macroBatchCancel = true;
          return;
        }
        if ((event.key === 'Escape' || event.code === 'Escape') && macroMenu) {
          event.preventDefault();
          event.stopPropagation();
          closeMacroMenu();
          return;
        }
        if (isMacroKey(event)) {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat && !pressedShortcuts.has(5)) {
            pressedShortcuts.add(5);
            toggleMacroMenu();
          }
          return;
        }
        const number = shortcutNumber(event);
        if (number) {
          event.preventDefault();
          event.stopPropagation();
          if (event.repeat || pressedShortcuts.has(number)) return;
          pressedShortcuts.add(number);
          if (number === 4 && typeof formDoldurSettings === 'object' && formDoldurSettings?.reviewPair?.(event)) return;
          if (number === 4) void runOutpatient();
          else void runShortcut(number === 3 ? 'Acil Servis' : number === 2 ? 'Pansuman' : 'Enjeksiyon');
          return;
        }
        if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey &&
            (event.code === 'KeyT' || (event.key || '').toLowerCase() === 't') &&
            !event.repeat) {
          event.preventDefault();
          inspectFields();
        }
      }, true);
    }
  };
  bindDiagnostics();
  setInterval(bindDiagnostics, 1500);

})();
