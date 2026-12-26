// Form Doldur uygulaması — sürüm 3.6.102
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
  const inspectFields = () => {
    document.getElementById('form-teknik-panel')?.remove();
    const report = { version: '3.6.71', fields: [], saveButtons: [], choices: [], actions: [], tabs: [], editors: [], diagnosisStructure: [], dischargeStructure: [], supplyStructure: [], supplyChoices: [], headerBindings: [], diagnosisEditorStructure: [] };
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
    heading.textContent = 'Alan tanıma raporu — 3.6.71';
    const note = document.createElement('div');
    note.textContent = 'Yalnızca hedef alanların teknik bilgileri. Alan değerleri ve hasta bilgileri rapora eklenmez. Rapor otomatik gönderilmez.';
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
    throw new Error(typeof message === 'function' ? message() : message);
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
  const reportLocalError = message => alert(message);
  const reportRemoteError = message => { throw new Error(message); };
  const runShortcut = async (unit = 'Enjeksiyon', report = reportLocalError) => {
    if (shortcutBusy) return false;
    if (!['Enjeksiyon', 'Pansuman', 'Acil Servis'].includes(unit)) return;
    let shortcutSteps;
    try {
      shortcutSteps = registrationStepsForUnit(unit);
    } catch (error) {
      report('Nöbetçi doktor ayarı: ' + error.message);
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
      saveClicked = true;
      saves[0].click();
      // Kaydet sonucunu HBYS gösterir; ek bilgi penceresi açma.
    } catch (error) {
      report('[3.6.71] ' + (saveClicked ? 'Kaydet işleminin sonucunu ekrandan kontrol et. ' : shortcutName + ' durdu: ') +
        error.message);
    } finally {
      activeFields = null;
      shortcutBusy = false;
    }
  };




  const isIdentityLabel = text =>
    /^(?:tc)?kimlik(?:no|numarası|numarasi)$/u.test(cleanLabel(text || '').replace(/[.\s]/g, ''));

  const identityFields = (includeLocked = false, forFocus = false) => {
    const matches = new Set();
    for (const { doc } of frameDocuments()) {
      // Yalnızca hasta kayıt alanlarını içeren belgeyi tara.
      if (!doc.querySelector('input[name="birim"]') ||
          !doc.querySelector('input[name="personel"]')) continue;
      if (forFocus && [...doc.querySelectorAll('input[name="pol.triaj"]')].some(shown)) continue;
      const isUsable = input => input && (!forFocus || input.matches('input:not([type="hidden"])')) && shown(input) &&
        (includeLocked || (!input.disabled && !input.readOnly));
      for (const label of doc.querySelectorAll('label, .x-form-item-label')) {
        const text = cleanLabel(label.textContent || '').replace(/[.]/g, '');
        if (forFocus ? !isIdentityLabel(text) : !['kimlik no', 'tc kimlik no', 'kimlik numarası'].includes(text)) continue;
        if (!shown(label)) continue;
        const linked = label.getAttribute('for');
        const nearby = () => label.closest('.x-form-item, .x-field')?.querySelector('input:not([type="hidden"])');
        const input = linked ? doc.getElementById(linked) || (forFocus ? nearby() : null) :
          (forFocus ? label.control : null) || nearby();
        if (isUsable(input)) matches.add(input);
      }
      if (forFocus) {
        for (const input of doc.querySelectorAll('input[aria-label], input[aria-labelledby]')) {
          const references = (input.getAttribute('aria-labelledby') || '').trim().split(/\s+/);
          const label = references.map(id => doc.getElementById(id)?.textContent || '').join(' ');
          if (isUsable(input) && (isIdentityLabel(label) || isIdentityLabel(input.getAttribute('aria-label')))) {
            matches.add(input);
          }
        }
      }
    }
    return matches;
  };
  // Zero-width window marker shared with tools/f8/main_windows.go.
  const f8Tag = '\u2060\u200b\u2060\u2060\u200b\u2060';
  const registrationOpen = () => {
    const fields = identityFields(true);
    if (fields.size !== 1) return false;
    const doc = [...fields][0].ownerDocument;
    return !doc.querySelector('input[name="pol.triaj"]:not([type=hidden])') ||
      ![...doc.querySelectorAll('input[name="pol.triaj"]')].some(shown);
  };
  const markRegistration = () => {
    const tagged = document.title.startsWith(f8Tag);
    if (registrationOpen()) {
      if (!tagged) document.title = f8Tag + document.title;
    } else if (tagged) document.title = document.title.slice(f8Tag.length);
  };
  const registrationBlock = (input, dialogsOnly = false) => {
    let target = input;
    let loading = false;
    while (target) {
      const doc = target.ownerDocument;
      const dialogs = doc.querySelectorAll('.x-message-box,[role="alertdialog"],[aria-modal="true"]');
      if ([...dialogs].some(dialog => shown(dialog) && !dialog.contains(target))) {
        return 'Hasta Kabul’de açık uyarıyı kapatıp tekrar dene.';
      }
      const rect = target.getBoundingClientRect();
      loading ||= !dialogsOnly && [...doc.querySelectorAll('.x-mask')].some(mask => {
        if (!shown(mask) || doc.defaultView.getComputedStyle(mask).pointerEvents === 'none') return false;
        const box = mask.getBoundingClientRect();
        const left = Math.max(box.left, rect.left, 0);
        const top = Math.max(box.top, rect.top, 0);
        const right = Math.min(box.right, rect.right, doc.defaultView.innerWidth);
        const bottom = Math.min(box.bottom, rect.bottom, doc.defaultView.innerHeight);
        if (left >= right || top >= bottom) return false;
        const layers = doc.elementsFromPoint?.((left + right) / 2, (top + bottom) / 2) || [];
        const controlIndex = layers.findIndex(element => target.contains(element));
        const maskIndex = layers.findIndex(element => mask.contains(element));
        // Geometri çakışsa da kontrol maskenin üstündeyse maske bu kontrolü kapatmıyor.
        return controlIndex < 0 || (maskIndex >= 0 && maskIndex <= controlIndex);
      });
      target = doc.defaultView.frameElement;
    }
    return loading ? 'loading' : '';
  };
  const registrationBlockMessage = block => block === 'loading' ?
    'Hasta Kabul yükleniyor. Yükleme bitince tekrar dene.' : block;

  const newRegistrationButtons = doc => {
    const buttons = new Set();
    const newRegistrationLabel = /^(?:(?:\[f7\]|\(f7\)|f7)\s*)?yeni\s+kayıt(?:\s*(?:\[f7\]|\(f7\)|f7))?$/u;
    for (const element of doc.querySelectorAll('.x-btn,button,[role="button"],input[type="button"]')) {
      if (!shown(element)) continue;
      const labels = [element.textContent, element.title, element.getAttribute('aria-label'),
        element.getAttribute('data-qtip'), element.matches('input') ? element.value : ''];
      if (labels.some(label => label && newRegistrationLabel.test(normalize(label)))) {
        buttons.add(element.closest('.x-btn') || element);
      }
    }
    return buttons;
  };

  const runRemoteRegistration = async (action, forF7 = false) => {
    if (shortcutBusy) return { ok: false, message: 'Hasta Kabul’de başka bir işlem sürüyor.' };
    const fields = identityFields(true, true);
    if (fields.size !== 1) return action();
    const [input] = fields;
    const deadline = Date.now() + 2500;
    while (true) {
      const current = identityFields(true, true);
      if (shortcutBusy || current.size !== 1 || !current.has(input)) {
        return { ok: false, message: 'Beklerken Hasta Kabul ekranı değişti. Tekrar dene.' };
      }
      const buttons = forF7 ? newRegistrationButtons(input.ownerDocument) : null;
      const button = buttons?.size === 1 ? [...buttons][0] : null;
      const block = registrationBlock(input, Boolean(button)) || (button && registrationBlock(button));
      if (!block) return action();
      if (block !== 'loading' || Date.now() >= deadline) {
        return { ok: false, message: registrationBlockMessage(block) };
      }
      await pause(100);
    }
  };

  const startRegistration = (allowBackground = false, forF7 = false) => {
    if (shortcutBusy) return { ok: false, message: 'Hasta Kabul’de başka bir işlem sürüyor.' };
    const foreground = document.hasFocus();
    const fields = identityFields(true, true);
    if (fields.size !== 1) return { ok: false, message: 'Tek bir Hasta Kabul ekranı açık olmalı.' };
    if (!allowBackground && !foreground) return { ok: false, message: 'Hasta Kabul ekranını bilgisayarda öne getir.' };
    const [identityField] = fields;
    const doc = identityField.ownerDocument;
    const buttons = newRegistrationButtons(doc);
    const block = registrationBlock(identityField, forF7 && buttons.size === 1);
    if (block) return { ok: false, message: registrationBlockMessage(block) };
    if (buttons.size > 1) return { ok: false, message: 'Birden fazla Yeni Kayıt düğmesi bulundu.' };
    if (buttons.size === 1) {
      const [button] = buttons;
      if (button.closest(':disabled,[disabled],[aria-disabled=true],.x-item-disabled,.x-btn-disabled')) {
        return { ok: false, message: 'Hasta Kabul’de Yeni Kayıt düğmesi şu anda pasif.' };
      }
      const buttonBlock = registrationBlock(button);
      if (buttonBlock) return { ok: false, message: registrationBlockMessage(buttonBlock) };
      button.click();
      return { ok: true, message: 'Yeni Kayıt düğmesine basıldı.' };
    }

    const target = allowBackground ? identityField : doc.activeElement || doc.body;
    for (const type of ['keydown', 'keyup']) {
      target.dispatchEvent(new doc.defaultView.KeyboardEvent(type, {
        key: 'F7', code: 'F7', keyCode: 118, which: 118, bubbles: true, cancelable: true, view: doc.defaultView
      }));
    }
    return { ok: true, message: 'F7 gönderildi. Yeni Kayıt ekranını bilgisayarda kontrol et.' };
  };
  const focusIdentity = (report = reportLocalError) => {
    if (shortcutBusy) return false;
    const matches = identityFields(true, true);
    if (matches.size !== 1) {
      report(matches.size ? 'Birden fazla Kimlik No alanı açık. Fazla Hasta Kabul formunu kapat.' :
        'Kimlik No kutusu bulunamadı. Hasta Kabul ekranını aç.');
      return;
    }
    const [input] = matches;
    if (input.disabled || input.readOnly) {
      report('Kimlik No kutusu kilitli. Yeni Kayıt (F7) ekranında tekrar dene.');
      return;
    }
    const { ownerDocument: doc } = input;
    const block = registrationBlock(input);
    if (block) {
      if (block !== 'loading' || report !== reportLocalError) {
        report(registrationBlockMessage(block));
      }
      return;
    }
    input.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    input.focus({ preventScroll: true });
    if (doc.activeElement !== input) {
      report('Kimlik No alanı odaklanamadı. Hasta Kabul penceresini öne getirip tekrar dene.');
      return;
    }
    return document.hasFocus() ? 'İmleç Kimlik No kutusunda.' :
      'Kimlik No kutusu seçildi. Klavyeden yazmak için Hasta Kabul penceresini öne getir.';
  };
  const fillIdentityNumber = number => {
    if (typeof number !== 'string' || !/^[1-9][0-9]{10}$/.test(number)) {
      throw new Error('11 haneli geçerli biçimde bir T.C. Kimlik No gerekli.');
    }
    if (shortcutBusy) throw new Error('Hasta Kabul’de başka bir işlem sürüyor.');
    const fields = identityFields(true, true);
    if (fields.size !== 1) throw new Error('Düzenlenebilir Kimlik No kutusu bulunamadı.');
    const [input] = fields;
    const block = registrationBlock(input);
    if (block) throw new Error(registrationBlockMessage(block));
    if (input.disabled || input.readOnly) throw new Error('Kimlik No kutusu kilitli. Yeni Kayıt (F7) ekranında tekrar dene.');
    if (input.value.trim()) throw new Error('Kimlik No kutusu dolu. Önce bilgisayarda kutuyu temizle.');
    const doc = input.ownerDocument;
    const foreground = document.hasFocus();
    if (foreground) input.focus();
    const inputReady = () => shown(input) && !input.disabled && !input.readOnly &&
      (!foreground || doc.activeElement === input) && !registrationBlock(input);
    if (!inputReady() || input.value.trim()) {
      throw new Error('Kimlik No kutusu kullanılamıyor veya değişti.');
    }
    input.value = number;
    if (input.value !== number) throw new Error('Kimlik No kutusu değeri kabul etmedi.');

    const enter = type => new doc.defaultView.KeyboardEvent(type, {
      key: 'Enter', code: 'Enter', keyCode: 13, which: 13, charCode: type === 'keypress' ? 13 : 0,
      bubbles: true, cancelable: true, view: doc.defaultView
    });
    const inputStillActive = () => inputReady() && input.value === number;
    if (input.dispatchEvent(enter('keydown')) && inputStillActive()) {
      input.dispatchEvent(enter('keypress'));
    }
    if (inputStillActive()) input.dispatchEvent(enter('keyup'));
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
  const runOutpatient = async (selection = null, report = reportLocalError) => {
    if (outpatientRunning || shortcutBusy) return false;
    outpatientRunning = true;
    // Hasta kayıt kısayolları bu akışla aynı anda çalışmasın.
    shortcutBusy = true;
    let outpatientStage = 'Poliklinik ekranını bulma';
    const release = () => {
      outpatientRunning = false;
      shortcutBusy = false;
      lastRightArrowTapAt = 0;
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
      if (selection && contexts.length === 0) return;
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
      if (selection && accepts.length === 0) return;
      if (diagnosisWindows(doc).length) throw new Error('Önce açık tanı listesini kapat.');
      if (accepts.length > 1) throw new Error('Birden fazla Kabul düğmesi bulundu.');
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
    } catch (error) {
      if (!selection || report !== reportLocalError) report('[3.6.71] Poliklinik: ' + error.message);
      else console.warn('[Form Doldur] Çift Shift: Poliklinik işlemi durdu.');
    } finally {
      release();
    }
  };

  const macroItems = [
    { code: '530140', label: 'Enjeksiyon' },
    { code: '530100', label: 'EKG' },
    { code: '530080', label: 'Damar yolu' },
    { code: '530160', label: 'IV' },
    { code: '530350', label: 'Nebül' },
    { code: '530360', label: 'Oksijen' },
    { code: '510120', label: 'Yatış' },
    { code: '530580', label: 'Pansuman' }
  ];
  const macroByCode = new Map(macroItems.map(item => [item.code, item]));
  const macroMenuEntries = [
    { id: '530140', label: 'Enjeksiyon', badge: '530140', codes: ['530140'] },
    { id: 'damaryatis', label: 'Damaryatış', badge: '4+5+8', codes: ['530080', '530160', '510120'] },
    { id: '530100', label: 'EKG', badge: '530100', codes: ['530100'] },
    { id: '530080', label: 'Damar yolu', badge: '530080', codes: ['530080'] },
    { id: '530160', label: 'IV', badge: '530160', codes: ['530160'] },
    { id: '530350', label: 'Nebül', badge: '530350', codes: ['530350'] },
    { id: '530360', label: 'Oksijen', badge: '530360', codes: ['530360'] },
    { id: '510120', label: 'Yatış', badge: '510120', codes: ['510120'] },
    { id: '530580', label: 'Pansuman', badge: '530580', codes: ['530580'] }
  ];
  const expandMacroEntries = selectedIds => {
    const seen = new Set();
    const list = [];
    for (const entry of macroMenuEntries) {
      if (!selectedIds.has(entry.id)) continue;
      for (const code of entry.codes) {
        if (seen.has(code)) continue;
        const item = macroByCode.get(code);
        if (item) { seen.add(code); list.push(item); }
      }
    }
    return list;
  };
  const stackDockThemeKey = 'form-doldur:stack-dock-theme:v1';
  const loadStackDockDark = () => {
    try { return localStorage.getItem(stackDockThemeKey) === 'dark'; } catch { return false; }
  };
  const ensureStackDockStyle = () => {
    if (document.getElementById('fd-stack-dock-style')) return;
    const style = document.createElement('style');
    style.id = 'fd-stack-dock-style';
    style.textContent = `
      @keyframes fdSdIn { from { opacity: 0; transform: translateX(-18px) scale(0.98); } to { opacity: 1; transform: translateX(0) scale(1); } }
      .fd-sd-drawer {
        --fd-bg: rgba(255, 255, 255, 0.96);
        --fd-surface: #ffffff;
        --fd-surface-2: #f4f7fb;
        --fd-border: #ccd7e4;
        --fd-text: #142233;
        --fd-muted: #5a6a7d;
        --fd-accent: #1d5b96;
        --fd-accent-soft: #e6f0fa;
        --fd-ok: #147a50;
        --fd-ok-soft: #e3f5ec;
        --fd-shadow: 0 18px 46px rgba(15, 32, 56, 0.24);
        position: fixed;
        left: 14px;
        top: 50%;
        transform: translateY(-50%);
        z-index: 2147483647;
        max-height: 88vh;
        max-width: calc(100vw - 28px);
        display: flex;
        flex-direction: column;
        background: var(--fd-bg);
        color: var(--fd-text);
        border: 1.5px solid var(--fd-border);
        border-radius: 16px;
        box-shadow: var(--fd-shadow);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        font: 14px/1.35 "Segoe UI", system-ui, Arial, sans-serif;
        box-sizing: border-box;
        overflow: hidden;
        animation: fdSdIn 0.2s cubic-bezier(.22,.85,.25,1);
      }
      .fd-sd-drawer * { box-sizing: border-box; font-family: inherit; }
      .fd-sd-drawer.fd-sd-dark {
        --fd-bg: rgba(20, 26, 36, 0.96);
        --fd-surface: #161d29;
        --fd-surface-2: #1f2837;
        --fd-border: rgba(255, 255, 255, 0.14);
        --fd-text: #eef3f9;
        --fd-muted: #97a6ba;
        --fd-accent: #56b0ff;
        --fd-accent-soft: rgba(86, 176, 255, 0.16);
        --fd-ok: #2bd48a;
        --fd-ok-soft: rgba(43, 212, 138, 0.16);
        --fd-shadow: 0 22px 58px rgba(0, 0, 0, 0.62);
      }
      .fd-sd-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 8px 12px;
        border-bottom: 1px solid var(--fd-border);
        background: var(--fd-surface);
      }
      .fd-sd-head-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .fd-sd-head-right { display: flex; align-items: center; gap: 6px; }
      .fd-sd-tab {
        border: 1px solid var(--fd-border);
        background: var(--fd-surface-2);
        color: var(--fd-muted);
        border-radius: 8px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .fd-sd-tab.fd-sd-tab-active {
        background: var(--fd-accent-soft);
        border-color: var(--fd-accent);
        color: var(--fd-accent);
      }
      .fd-sd-mini-btn {
        border: 1px solid var(--fd-border);
        background: var(--fd-surface-2);
        color: var(--fd-text);
        border-radius: 8px;
        padding: 5px 9px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .fd-sd-mini-btn:hover { border-color: var(--fd-accent); }
      .fd-sd-sub {
        padding: 7px 14px 0;
        font-size: 12px;
        color: var(--fd-muted);
      }
      .fd-sd-body {
        padding: 8px 12px 10px;
        overflow: auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .fd-sd-list {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .fd-sd-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-auto-flow: column;
        grid-template-rows: repeat(var(--fd-sd-rows, 10), max-content);
        gap: 5px;
        overflow-y: auto;
        min-height: 85px;
      }
      @media (max-width: 640px) {
        .fd-sd-grid-2 { grid-template-columns: 1fr; grid-auto-flow: row; grid-template-rows: auto; }
      }
      .fd-sd-card {
        display: flex;
        align-items: center;
        gap: 7px;
        width: 100%;
        min-height: 34px;
        padding: 6px 9px;
        border-radius: 9px;
        border: 1.5px solid var(--fd-border);
        background: var(--fd-surface-2);
        color: var(--fd-text);
        text-align: left;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
      }
      .fd-sd-card:hover {
        border-color: var(--fd-accent);
        background: var(--fd-surface);
        transform: translateX(2px);
      }
      .fd-sd-card.fd-sd-focus {
        outline: 2.5px solid var(--fd-accent);
        outline-offset: 1px;
        border-color: var(--fd-accent);
        background: var(--fd-surface);
      }
      .fd-sd-card[aria-pressed="true"] {
        border-color: var(--fd-ok);
        background: var(--fd-ok-soft);
        box-shadow: 0 3px 12px rgba(20, 122, 80, 0.18);
      }
      .fd-sd-num {
        flex: none;
        min-width: 24px;
        height: 24px;
        padding: 0 5px;
        border-radius: 7px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 800;
        background: var(--fd-surface);
        border: 1px solid var(--fd-border);
        color: var(--fd-accent);
      }
      .fd-sd-card[aria-pressed="true"] .fd-sd-num {
        background: var(--fd-ok);
        border-color: var(--fd-ok);
        color: #ffffff;
      }
      .fd-sd-dark .fd-sd-card[aria-pressed="true"] .fd-sd-num { color: #052216; }
      .fd-sd-name { flex: 1; min-width: 0; line-height: 1.25; }
      .fd-sd-code {
        flex: none;
        font-family: Consolas, monospace;
        font-size: 11.5px;
        color: var(--fd-muted);
        background: var(--fd-surface);
        border: 1px solid var(--fd-border);
        border-radius: 6px;
        padding: 2px 6px;
      }
      .fd-sd-card.fd-sd-combo .fd-sd-code {
        color: var(--fd-accent);
        border-color: var(--fd-accent);
        background: var(--fd-accent-soft);
        font-weight: 800;
      }
      .fd-sd-controls {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
      }
      @media (max-width: 640px) { .fd-sd-controls { grid-template-columns: 1fr; } }
      .fd-sd-input, .fd-sd-select {
        width: 100%;
        padding: 7px 10px;
        border-radius: 8px;
        border: 1.5px solid var(--fd-border);
        background: var(--fd-surface);
        color: var(--fd-text);
        font-size: 13px;
        outline: none;
      }
      .fd-sd-input:focus, .fd-sd-select:focus { border-color: var(--fd-accent); }
      .fd-sd-toolbar { display: flex; gap: 5px; flex-wrap: wrap; }
      .fd-sd-tool-btn {
        padding: 4px 9px;
        border: 1px solid var(--fd-accent);
        border-radius: 7px;
        background: var(--fd-accent-soft);
        color: var(--fd-accent);
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .fd-sd-tool-btn:disabled { opacity: 0.42; cursor: default; }
      .fd-sd-status { font-size: 12px; color: var(--fd-muted); }
      .fd-sd-status:empty { display: none; }
      .fd-sd-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 12px;
        border-top: 1px solid var(--fd-border);
        background: var(--fd-surface);
      }
      .fd-sd-submit {
        border: 0;
        border-radius: 9px;
        padding: 8px 14px;
        font-size: 13px;
        font-weight: 800;
        background: var(--fd-ok);
        color: #ffffff;
        cursor: pointer;
      }
      .fd-sd-dark .fd-sd-submit { color: #052216; }
      .fd-sd-submit:disabled { opacity: 0.38; cursor: default; }
      .fd-sd-launcher {
        position: fixed;
        z-index: 2147483647;
        width: 158px;
        padding: 7px;
        border-radius: 13px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        background: var(--fd-bg);
        color: var(--fd-text);
        border: 1.5px solid var(--fd-border);
        box-shadow: var(--fd-shadow);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        font: 14px/1.25 "Segoe UI", system-ui, Arial, sans-serif;
        box-sizing: border-box;
        animation: fdSdIn 0.16s cubic-bezier(.22,.85,.25,1);
      }
      .fd-sd-launcher * { box-sizing: border-box; font-family: inherit; }
      .fd-sd-launch-btn {
        width: 100%;
        padding: 7px 10px;
        border-radius: 9px;
        border: 1.5px solid var(--fd-border);
        background: var(--fd-surface-2);
        color: var(--fd-text);
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 8px;
        text-align: left;
        font-size: 13.5px;
        font-weight: 700;
        transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
      }
      .fd-sd-launch-btn:hover,
      .fd-sd-launch-btn.fd-sd-focus {
        border-color: var(--fd-accent);
        background: var(--fd-accent-soft);
        transform: translateX(2px);
        outline: none;
      }
      .fd-sd-launch-btn .fd-sd-num {
        min-width: 22px;
        height: 22px;
        border-radius: 6px;
        font-size: 12px;
      }
      .fd-sd-launch-btn:hover .fd-sd-num,
      .fd-sd-launch-btn.fd-sd-focus .fd-sd-num {
        background: var(--fd-accent);
        border-color: var(--fd-accent);
        color: #ffffff;
      }
      .fd-sd-dark .fd-sd-launch-btn:hover .fd-sd-num,
      .fd-sd-dark .fd-sd-launch-btn.fd-sd-focus .fd-sd-num { color: #07131f; }
      .fd-sd-launch-name { flex: 1; }
      .fd-sd-launch-arrow { color: var(--fd-muted); font-size: 12px; }
    `;
    document.head.appendChild(style);
  };
  const toggleStackDockTheme = panel => {
    const dark = !panel.classList.contains('fd-sd-dark');
    panel.classList.toggle('fd-sd-dark', dark);
    try { localStorage.setItem(stackDockThemeKey, dark ? 'dark' : 'light'); } catch {}
  };

  let quickLauncher = null;
  let quickLauncherFocus = 0;
  let lastQuickLauncherOrigin = { mode: 'left' };
  let lastRightArrowTapAt = 0;
  const isEditableElement = el => {
    if (!el) return false;
    if (el.isContentEditable) return true;
    if (el.matches?.('textarea, select')) return !el.disabled && !el.readOnly;
    if (el.matches?.('input')) {
      const t = (el.type || 'text').toLowerCase();
      if (['button', 'submit', 'reset', 'checkbox', 'radio'].includes(t)) return false;
      return !el.disabled && !el.readOnly;
    }
    return false;
  };
  const isOutpatientScreenOpen = () => {
    for (const { doc } of frameDocuments()) {
      if (doc.querySelectorAll('input[name="pol.triaj"]').length === 1 &&
          outpatientTabs(doc, 'doktor notları').length === 1) return true;
    }
    return false;
  };
  const closeQuickLauncher = () => {
    quickLauncher?.remove();
    quickLauncher = null;
  };
  const openQuickLauncher = (origin, focusIdx = 0) => {
    if (shortcutBusy || outpatientRunning || macroMenuOpening || diagnosisMenuOpening) return;
    closeMacroMenu();
    closeDiagnosisMenu();
    closeQuickLauncher();
    ensureStackDockStyle();
    lastQuickLauncherOrigin = origin || { mode: 'left' };
    const box = document.createElement('div');
    box.id = 'poliklinik-hizli-secici';
    box.className = 'fd-sd-drawer fd-sd-launcher' + (loadStackDockDark() ? ' fd-sd-dark' : '');
    box.style.top = '0px';
    box.style.left = '0px';
    box.style.transform = 'none';
    const w = 158, h = 94, pad = 14;
    if (lastQuickLauncherOrigin.mode === 'xy') {
      const left = Math.min(window.innerWidth - w - pad, Math.max(pad, lastQuickLauncherOrigin.x - w / 2));
      const top = Math.min(window.innerHeight - h - pad, Math.max(pad, lastQuickLauncherOrigin.y - h / 2));
      box.style.left = Math.round(left) + 'px';
      box.style.top = Math.round(top) + 'px';
    } else {
      box.style.left = pad + 'px';
      box.style.top = Math.max(pad, Math.round((window.innerHeight - h) / 2)) + 'px';
    }
    const items = [
      { num: '1', name: 'Makro', arrow: '→', open: () => { closeQuickLauncher(); void toggleMacroMenu(); } },
      { num: '2', name: 'Tanı', arrow: '→', open: () => { closeQuickLauncher(); void toggleDiagnosisMenu(); } }
    ];
    const btns = items.map((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fd-sd-launch-btn';
      btn.innerHTML = '<span class="fd-sd-num">' + item.num + '</span><span class="fd-sd-launch-name">' + item.name + '</span><span class="fd-sd-launch-arrow">' + item.arrow + '</span>';
      btn.onclick = item.open;
      btn.onmouseenter = () => setFocus(idx);
      box.appendChild(btn);
      return btn;
    });
    const setFocus = idx => {
      quickLauncherFocus = (idx + btns.length) % btns.length;
      btns.forEach((b, i) => b.classList.toggle('fd-sd-focus', i === quickLauncherFocus));
    };
    setFocus(focusIdx);
    box._nav = {
      move: d => setFocus(quickLauncherFocus + d),
      openFocused: () => items[quickLauncherFocus]?.open(),
      openNumber: number => items.find(item => item.num === number)?.open()
    };
    quickLauncher = box;
    document.body.appendChild(box);
  };
  const toggleQuickLauncher = (mode, x, y) => {
    if (quickLauncher?.isConnected || macroMenu?.isConnected || diagnosisMenu?.isConnected) {
      closeQuickLauncher();
      closeMacroMenu();
      closeDiagnosisMenu();
      return;
    }
    openQuickLauncher(mode === 'xy' ? { mode: 'xy', x, y } : { mode: 'left' }, 0);
  };
  const returnToQuickLauncher = focusIdx => {
    openQuickLauncher(lastQuickLauncherOrigin, focusIdx);
  };
  const handleQuickLauncherKey = event => {
    if (!quickLauncher?.isConnected || event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return false;
    if (event.key === 'Escape' || event.code === 'Escape' || event.key === 'ArrowLeft') {
      event.preventDefault(); event.stopPropagation(); closeQuickLauncher(); return true;
    }
    if (event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); quickLauncher._nav.move(-1); return true; }
    if (event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); quickLauncher._nav.move(1); return true; }
    if (event.key === 'ArrowRight') {
      event.preventDefault(); event.stopPropagation();
      quickLauncher._nav.openFocused();
      return true;
    }
    if (event.key === 'Enter' || ['Enter', 'NumpadEnter'].includes(event.code) ||
        event.key === ' ' || event.code === 'Space') {
      event.preventDefault(); event.stopPropagation(); quickLauncher._nav.openFocused(); return true;
    }
    const number = /^(?:Digit|Numpad)([12])$/.exec(event.code)?.[1] || event.key;
    if (number === '1' || number === '2') {
      event.preventDefault(); event.stopPropagation(); quickLauncher._nav.openNumber(number); return true;
    }
    return false;
  };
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
    if (doc.hasFocus()) {
      field.focus();
      await waitUntil(() => {
        assertMacroContext(context);
        return !doc.hasFocus() || doc.activeElement === field;
      }, 'Makro Kodu alanına odaklanılamadı. Kod yazılmadı.');
    }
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
  const enterMacro = async (context, item, fromBatch = false, report = reportLocalError) => {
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
      report('[3.6.71] Makro: ' + error.message +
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
  const observationLabel = text => cleanLabel(text).replace(/[?]+$/u, '').trim()
    .replace(/m[üu]şah[ae]deye/gu, 'gözleme').replace(/m[üu]şah[ae]de/gu, 'gözlem');
  const observationControl = (root, names, selector) => {
    const fields = new Set();
    const add = field => {
      if (field?.matches(selector) && root.contains(field) && shown(field)) fields.add(field);
    };
    for (const field of root.querySelectorAll(selector)) {
      const ariaLabel = (field.getAttribute('aria-labelledby') || '').split(/\s+/u)
        .map(id => root.ownerDocument.getElementById(id)?.textContent || '').join(' ');
      if ([field.getAttribute('aria-label'), ariaLabel].some(label =>
          names.includes(observationLabel(label || '')))) add(field);
    }
    for (const label of root.querySelectorAll('label,.x-form-item-label,.x-form-cb-label,legend,td,span')) {
      if (!shown(label) || !names.includes(observationLabel(label.textContent))) continue;
      const doc = root.ownerDocument;
      const target = label.getAttribute('for');
      if (target) {
        const linked = doc.getElementById(target) || doc.getElementById(target + '-inputEl');
        add(linked);
        linked?.querySelectorAll(selector).forEach(add);
        continue;
      }
      const container = label.closest('.x-form-item,.x-field,fieldset');
      (container || label).querySelectorAll(selector).forEach(add);
      const cell = label.closest('td');
      const adjacent = container ? null : cell?.nextElementSibling || label.nextElementSibling;
      if (adjacent && root.contains(adjacent)) {
        add(adjacent);
        adjacent.querySelectorAll(selector).forEach(add);
      }
    }
    if (fields.size > 1) throw new Error('Birden fazla gözlem veya tarih/saat alanı bulundu.');
    return [...fields][0];
  };
  const observationTimeBesideDate = (root, date) => {
    if (!date) return null;
    const timeSelector = 'input[type="time"],input[placeholder="HH:mm"],.x-form-time-trigger';
    const item = date.closest('.x-form-item,.x-field') || date;
    const cell = date.closest('td');
    const candidates = new Set();
    for (const scope of [date.parentElement, item, item.nextElementSibling, cell?.nextElementSibling]) {
      if (!scope || scope === root || !root.contains(scope)) continue;
      const fields = [...scope.querySelectorAll(timeSelector)];
      if (scope.matches(timeSelector)) fields.push(scope);
      for (const element of fields) {
        const field = element.matches('input') ? element :
          element.closest('.x-form-item,.x-field')?.querySelector('input:not([type="hidden"])');
        if (field && field !== date && root.contains(field) && shown(field)) candidates.add(field);
      }
    }
    if (candidates.size > 1) throw new Error('Gözlem tarihi yanında birden fazla saat alanı bulundu.');
    return [...candidates][0];
  };
  const observationEnd = (date, time) => {
    const local = /^(\d{2})\.(\d{2})\.(\d{4})$/u.exec(date);
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(date);
    const clock = /^(\d{1,2}):(\d{2})$/u.exec(time);
    if ((!local && !iso) || !clock) throw new Error('Gözlem giriş tarihi veya saati okunamadı.');
    const [year, month, day] = (iso ? iso.slice(1) : [local[3], local[2], local[1]]).map(Number);
    const hour = Number(clock[1]), minute = Number(clock[2]);
    const start = new Date(Date.UTC(year, month - 1, day, hour, minute));
    if (start.getUTCFullYear() !== year || start.getUTCMonth() !== month - 1 ||
        start.getUTCDate() !== day || hour > 23 || minute > 59) {
      throw new Error('Gözlem giriş tarihi veya saati geçersiz.');
    }
    start.setUTCHours(start.getUTCHours() + 1);
    const end = start.toISOString();
    return { iso: end.slice(0, 10), date: end.slice(0, 10).split('-').reverse().join('.'), time: end.slice(11, 16) };
  };
  const prepareObservation = async context => {
    const { root, doc, anchor } = context;
    const checkPatient = () => {
      if (macroBatchCancel || !root.isConnected || !anchor.isConnected ||
          !macroPatientStable(context) || macroPatientRows(doc)[0] !== context.patientRow) {
        throw new Error('Gözlem işlemi durduruldu. Seçili hastayı ve alanları kontrol et.');
      }
    };
    const waitForField = (find, message) => waitUntil(() => { checkPatient(); return find(); }, message);
    checkPatient();
    const edit = admissionTriageActions(root, doc, anchor);
    if (edit && !edit.saves.length && edit.edits.length === 1) edit.edits[0].click();
    openOutpatientTab(root, 'acil bilgileri');
    const box = await waitForField(() => observationControl(root,
      ['gözlem', 'gözleme al', 'gözlem alındı', 'gözleme alındı', 'gözlem altında', 'gözlemde',
       'gözlem durumu', 'gözlem işlemi', 'gözlem işaretle'],
      'input[type="checkbox"],button.x-form-checkbox,input.x-form-checkbox,' +
      '[role="checkbox"]:not(:has(input[type="checkbox"],.x-form-checkbox))'),
      'Acil Bilgileri sekmesinde Gözlem kutusu bulunamadı.');
    checkPatient();
    const checked = () => {
      if (box.matches('input[type="checkbox"]')) return box.checked;
      const aria = box.getAttribute('aria-checked');
      if (aria === 'true' || aria === 'false') return aria === 'true';
      return !!box.closest('.x-form-cb-checked,.x-form-checkbox-checked,.x-form-field-checked');
    };
    if (!checked()) {
      if (box.closest('[disabled],[aria-disabled="true"],.x-item-disabled,.x-form-disabled'))
        throw new Error('Müşahade kutusu etkin değil.');
      box.click();
    }
    const dateInput = 'input:not([type="hidden"]):not([type="checkbox"])';
    const fields = await waitForField(() => {
      if (!box.isConnected || !checked()) return null;
      const find = names => observationControl(root, names, dateInput);
      const entryDate = find(['gözlem giriş tarihi', 'giriş tarihi', 'başlangıç tarihi']);
      const entryTime = find(['gözlem giriş saati', 'giriş saati', 'başlangıç saati']) || observationTimeBesideDate(root, entryDate);
      const exitDate = find(['gözlem çıkış tarihi', 'çıkış tarihi', 'bitiş tarihi']);
      const exitTime = find(['gözlem çıkış saati', 'çıkış saati', 'bitiş saati']) || observationTimeBesideDate(root, exitDate);
      if (new Set([entryDate, entryTime, exitDate, exitTime]).size !== 4 ||
          !entryDate?.value || !entryTime?.value || !exitDate || !exitTime ||
          [exitDate, exitTime].some(field => field.disabled || field.readOnly)) return null;
      return { entryDate, entryTime, exitDate, exitTime };
    }, 'Gözlem giriş ve çıkış alanları hazır olmadı.');
    const { entryDate, entryTime, exitDate, exitTime } = fields;
    const end = observationEnd(entryDate.value.trim(), entryTime.value.trim());
    for (const [field, value] of [[exitDate, exitDate.type === 'date' ? end.iso : end.date], [exitTime, end.time]]) {
      checkPatient();
      if (!checked() || !field.isConnected || !shown(field) || field.disabled || field.readOnly)
        throw new Error('Gözlem çıkış alanı değişti.');
      if (field.value === value) continue;
      field.focus();
      field.value = value;
      field.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
      field.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
      field.blur();
      await waitForField(() => field.isConnected && field.value === value, 'Gözlem çıkış değeri doğrulanamadı.');
    }
    checkPatient();
  };
  const runMacroBatch = async (original, selected, report = reportLocalError) => {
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
    let observationReady = false;
    try {
      for (const item of selected) {
        if (macroBatchCancel) break;
        text.textContent = (completed + 1) + '/' + selected.length + ' · ' + item.label;
        await ensureMacroServiceList(original);
        const context = await waitMacroReady(original);
        assertMacroContext(context);
        if (macroBatchCancel) break;
        const success = await enterMacro(context, item, true, report);
        if (!success) break;
        completed++;
      }
      if (!macroBatchCancel && completed === selected.length && selected.some(item => item.code === '510120')) {
        text.textContent = 'Gözlem hazırlanıyor…';
        await prepareObservation(original);
        observationReady = true;
      }
    } catch (error) {
      report('[3.6.79] Makro: ' + error.message);
    } finally {
      shortcutBusy = false;
      macroBatchActive = false;
      stop.remove();
      text.textContent = completed + '/' + selected.length + ' makro listede doğrulandı.' +
        (completed < selected.length ? ' Kalanlar gönderilmedi.' : '') +
        (observationReady ? ' Gözlem hazır. Çıkış saatini kontrol edip kaydet.' : '');
      setTimeout(() => progress.remove(), 5000);
    }
  };
  const handleMacroSelectionKey = event => {
    if (!macroMenu?.isConnected || !macroMenuKeys ||
        event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return false;
    const arrow = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(event.key) ? event.key : null;
    const digit = /^[1-9]$/u.test(event.key || '') ? event.key :
      /^(?:Digit|Numpad)([1-9])$/u.exec(event.code || '')?.[1] ??
      (event.keyCode >= 49 && event.keyCode <= 57 ? String(event.keyCode - 48) :
       event.keyCode >= 97 && event.keyCode <= 105 ? String(event.keyCode - 96) : null);
    const enter = event.key === 'Enter' || ['Enter', 'NumpadEnter'].includes(event.code);
    const space = event.key === ' ' || event.code === 'Space' || event.keyCode === 32;
    const submit = enter || space;
    if (!arrow && digit === null && !submit) return false;
    event.preventDefault();
    event.stopPropagation();
    if (arrow) {
      if (arrow === 'ArrowLeft') { closeMacroMenu(); returnToQuickLauncher(0); return true; }
      if (arrow === 'ArrowDown') macroMenuKeys.moveFocus(1);
      else if (arrow === 'ArrowUp') macroMenuKeys.moveFocus(-1);
      else macroMenuKeys.toggleFocused();
      return true;
    }
    const key = submit ? 'macro-menu-submit' : 'macro-menu-' + digit;
    if (event.repeat || pressedShortcuts.has(key)) return true;
    pressedShortcuts.add(key);
    if (submit) {
      if (!macroMenuKeys.submit.disabled) {
        macroMenuKeys.submit.click();
      } else if (macroMenuKeys.hasFocus()) {
        macroMenuKeys.toggleFocused();
        if (enter && !macroMenuKeys.submit.disabled) macroMenuKeys.submit.click();
      }
    } else {
      macroMenuKeys.selectDigit(digit);
    }
    return true;
  };

  let macroMenuOpening = false;
  const toggleMacroMenu = async (report = reportLocalError) => {
    if (macroMenu) { closeMacroMenu(); return; }
    if (shortcutBusy || outpatientRunning || macroMenuOpening || diagnosisMenuOpening) return false;
    closeDiagnosisMenu();
    macroMenuOpening = true;
    try {
      if (document.getElementById('form-teknik-panel')) throw new Error('Önce teknik raporu kapat.');
      await ensureMacroServiceList();
      const context = macroContext();
      assertMacroContext(context);
      ensureStackDockStyle();
      const panel = document.createElement('div');
      panel.id = 'poliklinik-makro-menu';
      panel.className = 'fd-sd-drawer' + (loadStackDockDark() ? ' fd-sd-dark' : '');
      panel.style.width = '372px';

      const head = document.createElement('div');
      head.className = 'fd-sd-head';
      const headLeft = document.createElement('div');
      headLeft.className = 'fd-sd-head-left';
      const tabMacro = document.createElement('button');
      tabMacro.type = 'button';
      tabMacro.className = 'fd-sd-tab fd-sd-tab-active';
      tabMacro.textContent = 'Alt+5 Makro';
      const tabDx = document.createElement('button');
      tabDx.type = 'button';
      tabDx.className = 'fd-sd-tab';
      tabDx.textContent = 'Alt+6 Tanı';
      tabDx.onclick = () => { closeMacroMenu(); void toggleDiagnosisMenu(); };
      headLeft.append(tabMacro, tabDx);

      const headRight = document.createElement('div');
      headRight.className = 'fd-sd-head-right';
      const themeBtn = document.createElement('button');
      themeBtn.type = 'button';
      themeBtn.className = 'fd-sd-mini-btn';
      themeBtn.textContent = 'Tema';
      themeBtn.onclick = () => toggleStackDockTheme(panel);
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'fd-sd-mini-btn';
      close.textContent = 'Kapat';
      close.onclick = closeMacroMenu;
      headRight.append(themeBtn, close);
      head.append(headLeft, headRight);

      const sub = document.createElement('div');
      sub.className = 'fd-sd-sub';
      sub.textContent = '1–9 veya ↑↓ gez · → seç/bırak · ← geri menü · Boşluk / Enter: ekle · Esc: kapat';

      const body = document.createElement('div');
      body.className = 'fd-sd-body';
      const choices = document.createElement('div');
      choices.className = 'fd-sd-list';

      const foot = document.createElement('div');
      foot.className = 'fd-sd-foot';
      const status = document.createElement('span');
      status.className = 'fd-sd-status';
      status.textContent = 'Seçim bekleniyor.';
      const submit = document.createElement('button');
      submit.type = 'button';
      submit.className = 'fd-sd-submit';
      submit.textContent = 'Ekle (0)';
      submit.disabled = true;
      foot.append(status, submit);

      const selectedIds = new Set();
      const numberButtons = new Map();
      const orderedButtons = [];
      let focusIdx = 0;

      const applyFocus = idx => {
        if (!orderedButtons.length) return;
        focusIdx = (idx + orderedButtons.length) % orderedButtons.length;
        orderedButtons.forEach((btn, i) => btn.classList.toggle('fd-sd-focus', i === focusIdx));
        orderedButtons[focusIdx].scrollIntoView({ block: 'nearest' });
      };

      const syncFooter = () => {
        const expanded = expandMacroEntries(selectedIds);
        submit.disabled = expanded.length === 0;
        submit.textContent = 'Ekle (' + expanded.length + ')';
        status.textContent = expanded.length
          ? expanded.map(i => i.label).join(' + ')
          : 'Seçim bekleniyor.';
      };

      for (const [index, entry] of macroMenuEntries.entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        const number = String(index + 1);
        button.className = 'fd-sd-card' + (entry.codes.length > 1 ? ' fd-sd-combo' : '');
        button.setAttribute('aria-keyshortcuts', number);
        button.setAttribute('aria-pressed', 'false');
        const numSpan = document.createElement('span');
        numSpan.className = 'fd-sd-num';
        numSpan.textContent = number;
        const nameSpan = document.createElement('span');
        nameSpan.className = 'fd-sd-name';
        nameSpan.textContent = entry.label;
        const codeSpan = document.createElement('span');
        codeSpan.className = 'fd-sd-code';
        codeSpan.textContent = entry.badge;
        button.append(numSpan, nameSpan, codeSpan);
        button.addEventListener('click', () => {
          applyFocus(index);
          const selected = !selectedIds.has(entry.id);
          if (selected) selectedIds.add(entry.id);
          else selectedIds.delete(entry.id);
          button.setAttribute('aria-pressed', String(selected));
          syncFooter();
        });
        numberButtons.set(number, { button, index });
        orderedButtons.push(button);
        choices.appendChild(button);
      }
      applyFocus(0);

      submit.addEventListener('click', () => {
        if (submit.disabled) return;
        const expanded = expandMacroEntries(selectedIds);
        if (!expanded.length) return;
        submit.disabled = true;
        void runMacroBatch(context, expanded);
      });

      body.appendChild(choices);
      panel.append(head, sub, body, foot);
      macroMenuKeys = {
        buttons: numberButtons,
        submit,
        hasFocus: () => orderedButtons.length > 0,
        moveFocus: delta => applyFocus(focusIdx + delta),
        toggleFocused: () => orderedButtons[focusIdx]?.click(),
        selectDigit: digit => {
          const hit = numberButtons.get(digit);
          if (hit) hit.button.click();
        }
      };
      macroMenu = panel;
      document.body.appendChild(panel);
    } catch (error) {
      report('[3.6.79] Makro: ' + error.message);
    } finally {
      macroMenuOpening = false;
    }
  };
  const isMacroKey = event => event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey &&
    (['Digit5', 'Numpad5'].includes(event.code) || event.key === '5' || event.keyCode === 53 || event.keyCode === 101);

  const diagnosisFavorites = [
    { code: 'J06.9', label: 'Akut üst solunum yolu enfeksiyonu' },
    { code: 'M79.9', label: 'Yumuşak doku bozukluğu' },
    { code: 'M54.5', label: 'Bel ağrısı' },
    { code: 'T78.4', label: 'Alerji' },
    { code: 'R42', label: 'Baş dönmesi' },
    { code: 'R51', label: 'Baş ağrısı' },
    { code: 'K52.9', label: 'Gastroenterit ve kolit' },
    { code: 'R11', label: 'Bulantı ve kusma' },
    { code: 'R10.4', label: 'Karın ağrısı' },
    { code: 'R07.4', label: 'Göğüs ağrısı' },
    { code: 'K02.9', label: 'Diş çürüğü' },
    { code: 'R00.2', label: 'Çarpıntı' },
    { code: 'H60.9', label: 'Otitis eksterna' },
    { code: 'I10', label: 'Esansiyel hipertansiyon' },
    { code: 'H66.9', label: 'Otitis media' },
    { code: 'F41.9', label: 'Anksiyete bozukluğu' },
    { code: 'M79.1', label: 'Miyalji' },
    { code: 'R50.9', label: 'Ateş' },
    { code: 'R05', label: 'Öksürük' },
    { code: 'R07.0', label: 'Boğaz ağrısı' },
    { code: 'J00', label: 'Akut nazofarenjit' },
    { code: 'J02.9', label: 'Akut farenjit, tanımlanmamış' },
    { code: 'J03.9', label: 'Akut tonsillit, tanımlanmamış' },
    { code: 'J01.9', label: 'Akut sinüzit, tanımlanmamış' },
    { code: 'J04.0', label: 'Akut larenjit' },
    { code: 'J20.9', label: 'Akut bronşit, tanımlanmamış' },
    { code: 'J18.9', label: 'Pnömoni, tanımlanmamış' },
    { code: 'J45.9', label: 'Astım, tanımlanmamış' },
    { code: 'R06.0', label: 'Dispne' },
    { code: 'R04.0', label: 'Burun kanaması' },
    { code: 'R00.0', label: 'Taşikardi, tanımlanmamış' },
    { code: 'R55', label: 'Senkop ve kollaps' },
    { code: 'R53', label: 'Halsizlik ve yorgunluk' },
    { code: 'G43.9', label: 'Migren, tanımlanmamış' },
    { code: 'M54.2', label: 'Boyun ağrısı' },
    { code: 'M25.5', label: 'Eklem ağrısı' },
    { code: 'M79.6', label: 'Ekstremite ağrısı' },
    { code: 'S93.4', label: 'Ayak bileği burkulması ve zorlanması' },
    { code: 'S61.9', label: 'El bileği ve elin açık yarası, tanımlanmamış' },
    { code: 'L50.9', label: 'Ürtiker, tanımlanmamış' },
    { code: 'L29.9', label: 'Kaşıntı, tanımlanmamış' },
    { code: 'H10.9', label: 'Konjonktivit, tanımlanmamış' },
    { code: 'H92.0', label: 'Kulak ağrısı' },
    { code: 'N39.0', label: 'İdrar yolu enfeksiyonu, yeri tanımlanmamış' },
    { code: 'R30.0', label: 'Dizüri' },
    { code: 'N23', label: 'Renal kolik, tanımlanmamış' },
    { code: 'K29.7', label: 'Gastrit, tanımlanmamış' },
    { code: 'K21.9', label: 'Özofajitsiz gastroözofageal reflü' },
    { code: 'K59.0', label: 'Kabızlık' },
    { code: 'R19.7', label: 'İshal, tanımlanmamış' }
  ];
  const orderKey = 'form-doldur:diagnosis-order-v1';
  const loadDiagnosisOrder = () => {
    try {
      const codes = JSON.parse(localStorage.getItem(orderKey));
      const catalog = new Map(diagnosisFavorites.map(item => [item.code, item]));
      if (Array.isArray(codes) && codes.length === catalog.size &&
          new Set(codes).size === catalog.size && codes.every(code => catalog.has(code)))
        return codes.map(code => catalog.get(code));
    } catch { /* Storage unavailable or corrupt. Use the built-in list. */ }
    return diagnosisFavorites.slice();
  };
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
    context.encounter = readOutpatientEncounter(context.doc);
    return context;
  };
  const assertDiagnosisPatient = context => {
    if (!macroPatientStable(context) || !context.root.isConnected || !context.anchor.isConnected) {
      throw new Error('Hasta, başvuru veya Poliklinik ekranı değişti. Tanı işlemi durduruldu.');
    }
    if (context.requireEncounter) {
      const current = readOutpatientEncounter(context.doc);
      if (!current || current.field !== context.encounter.field || current.value !== context.encounter.value) {
        throw new Error('Açık başvuru değişti. Tanı işlemi durduruldu.');
      }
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
  const applyDiagnosisReplacement = async (context, targets, oldIndex, report = reportLocalError) => {
    if (shortcutBusy || outpatientRunning || macroBatchActive) return 'busy';
    if (!Array.isArray(targets) || !targets.length ||
        new Set(targets.map(item => item.code)).size !== targets.length ||
        !targets.every(target => diagnosisFavorites.some(item => item.code === target.code && item.label === target.label))) return 'invalid';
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
      if (targets.length === 1 && old?.code === targetCodes[0]) {
        closeDiagnosisMenu();
        return 'unchanged';
      }
      const expected = expectedDiagnosisCodes(initial, targetCodes, oldIndex);
      closeDiagnosisMenu();
      let reason = 'Tanı tablosu düzenlemeye hazır değil.';
      const form = await waitUntil(() => {
        assertDiagnosisPatient(context);
        const fields = [...context.root.querySelectorAll('input[name="pol.triaj"]')].filter(shown);
        if (fields.length === 1 && fields[0] === context.anchor) return { field: fields[0] };
        if (fields.length) { reason = 'Fonet’te farklı veya birden fazla triaj alanı görünüyor.'; return null; }
        const dialogs = context.doc.querySelectorAll('.x-message-box,[role="alertdialog"],[aria-modal="true"]');
        if ([...dialogs].some(dialog => !dialog.contains(context.root) && shown(dialog))) {
          reason = 'Fonet’te açık uyarıyı kontrol et.';
          return null;
        }
        const current = readOutpatientEncounter(context.doc);
        if (!context.encounter || !current || current.field !== context.encounter.field ||
            current.value !== context.encounter.value) {
          reason = 'Açık başvurunun işlem numarası doğrulanamadı. Hastayı Fonet’te yeniden seçip Tanı menüsünü aç.';
          return null;
        }
        let addButton;
        try {
          addButton = diagnosisGridAction(diagnosisGridInfo(context.root).grid, 'ekle');
        } catch (error) {
          reason = error.message;
          return null;
        }
        if (maskOver(addButton) || maskOver(current.field)) {
          reason = 'Tanı tablosu veya açık başvuru hâlâ yükleniyor.';
          return null;
        }
        context.requireEncounter = true;
        return { field: null };
      }, () => reason);
      assertDiagnosisPatient(context);
      if (diagnosisSignature(diagnosisPatientRows(context.root)) !== context.diagnosisSnapshot) {
        throw new Error('Beklerken tanı listesi değişti. Tanı menüsünü yeniden aç.');
      }
      const actions = form.field ? admissionTriageActions(context.root, context.doc, form.field) : null;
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
      return 'save_clicked';
    } catch (error) {
      report('[3.6.71] Tanı: ' + error.message + (mutationStarted ?
        ' Tanı listesinde kısmi değişiklik olabilir; yeniden denemeden önce kontrol et.' : ''));
    } finally {
      shortcutBusy = false;
    }
  };
  const toggleDiagnosisMenu = async (report = reportLocalError) => {
    if (diagnosisMenu) { closeDiagnosisMenu(); return; }
    if (shortcutBusy || outpatientRunning || macroBatchActive || macroMenuOpening || diagnosisMenuOpening) return false;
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
      ensureStackDockStyle();
      const panel = document.createElement('div');
      panel.id = 'poliklinik-tani-menu';
      panel.className = 'fd-sd-drawer' + (loadStackDockDark() ? ' fd-sd-dark' : '');
      panel.style.width = '760px';

      const head = document.createElement('div');
      head.className = 'fd-sd-head';
      const headLeft = document.createElement('div');
      headLeft.className = 'fd-sd-head-left';
      const tabMacro = document.createElement('button');
      tabMacro.type = 'button';
      tabMacro.className = 'fd-sd-tab';
      tabMacro.textContent = 'Alt+5 Makro';
      tabMacro.onclick = () => { closeDiagnosisMenu(); void toggleMacroMenu(); };
      const tabDx = document.createElement('button');
      tabDx.type = 'button';
      tabDx.className = 'fd-sd-tab fd-sd-tab-active';
      tabDx.textContent = 'Alt+6 Tanı';
      headLeft.append(tabMacro, tabDx);

      const headRight = document.createElement('div');
      headRight.className = 'fd-sd-head-right';
      const themeBtn = document.createElement('button');
      themeBtn.type = 'button';
      themeBtn.className = 'fd-sd-mini-btn';
      themeBtn.textContent = 'Tema';
      themeBtn.onclick = () => toggleStackDockTheme(panel);
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'fd-sd-mini-btn';
      close.textContent = 'Kapat';
      close.onclick = closeDiagnosisMenu;
      headRight.append(themeBtn, close);
      head.append(headLeft, headRight);

      const body = document.createElement('div');
      body.className = 'fd-sd-body';

      const oldSelect = document.createElement('select');
      oldSelect.className = 'fd-sd-select';
      oldSelect.setAttribute('aria-label', 'Değiştirilecek mevcut tanı');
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
      oldSelect.hidden = rows.length < 2;

      const controls = document.createElement('div');
      controls.className = 'fd-sd-controls';
      const numberInput = document.createElement('input');
      numberInput.className = 'fd-sd-input';
      numberInput.type = 'text';
      numberInput.inputMode = 'numeric';
      numberInput.maxLength = 2;
      numberInput.placeholder = 'No + Boşluk';
      numberInput.setAttribute('aria-label', 'Tanı sıra numarası');
      numberInput.style.fontWeight = '700';

      const search = document.createElement('input');
      search.className = 'fd-sd-input';
      search.type = 'search';
      search.placeholder = 'Kod veya tanı ara';
      search.setAttribute('aria-label', 'Sık kullanılan tanılarda ara');
      controls.append(numberInput, search);

      const numberStatus = document.createElement('div');
      numberStatus.className = 'fd-sd-status';
      numberStatus.setAttribute('role', 'status');
      numberStatus.textContent = '';

      const buttons = document.createElement('div');
      buttons.className = 'fd-sd-grid-2';
      const selected = new Map();
      const chosenLabel = document.createElement('div');
      chosenLabel.className = 'fd-sd-status';
      chosenLabel.textContent = 'Yeni tanı seçilmedi.';
      const foot = document.createElement('div');
      foot.className = 'fd-sd-foot';
      const submit = document.createElement('button');
      submit.type = 'button';
      submit.className = 'fd-sd-submit';
      submit.textContent = rows.length ? 'Seçilen tanıyla değiştir ve kaydet' : 'Tanıyı ekle ve kaydet';
      submit.disabled = true;
      foot.append(chosenLabel, submit);

      const update = () => {
        submit.disabled = !selected.size || (rows.length > 0 && oldIndex < 0);
        chosenLabel.textContent = selected.size ?
          'Seçilen tanılar (' + selected.size + '): ' + [...selected.keys()].join(', ') : 'Yeni tanı seçilmedi.';
      };
      let order = loadDiagnosisOrder();
      let draft = null, source = null, expanded = false;
      let focusIdx = -1;
      let visibleCards = [];
      const toolbar = document.createElement('div');
      toolbar.className = 'fd-sd-toolbar';
      const action = (text, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fd-sd-tool-btn';
        b.textContent = text;
        b.onclick = fn;
        toolbar.append(b);
        return b;
      };
      const fold = text => text.toLocaleLowerCase('tr-TR').replace(/ı/g,'i')
        .normalize('NFD').replace(/[\u0300-\u036f.\s]/g,'');

      const applyCardFocus = idx => {
        if (!visibleCards.length) { focusIdx = -1; return; }
        focusIdx = Math.max(0, Math.min(visibleCards.length - 1, idx));
        visibleCards.forEach((entry, i) => entry.btn.classList.toggle('fd-sd-focus', i === focusIdx));
        if (!draft) {
          selected.clear();
          selected.set(visibleCards[focusIdx].item.code, visibleCards[focusIdx].item);
          visibleCards.forEach((entry, i) => entry.btn.setAttribute('aria-pressed', String(i === focusIdx)));
          update();
        }
        visibleCards[focusIdx].btn.focus({ preventScroll: true });
        visibleCards[focusIdx].btn.scrollIntoView({ block: 'nearest' });
      };

      const render = () => {
        const list = draft || order;
        const query = fold(search.value);
        buttons.replaceChildren();
        buttons.scrollTop = 0;
        visibleCards = [];
        focusIdx = -1;
        panel.dataset.editing = String(!!draft);
        save.disabled = !!source;
        submit.hidden = !!draft;
        submit.disabled = !!draft || !selected.size || (rows.length > 0 && oldIndex < 0);
        numberInput.disabled = !!draft;
        oldSelect.disabled = !!draft || rows.length < 2;
        showAll.hidden = !!draft;
        showAll.textContent = expanded || query ? 'İlk 20' : 'Tümünü göster (50)';
        edit.hidden = !!draft;
        save.hidden = reset.hidden = cancel.hidden = !draft;
        if (draft) {
          chosenLabel.textContent = source ?
            source.code + ' · Yer değiştireceği tanıyı seç.' : 'İki tanıya tıklayarak yerlerini değiştir. İlk 20 ana listede görünür.';
        } else update();
        for (const [index, item] of list.entries()) {
          if (query ? !fold(item.code + ' ' + item.label).includes(query) : !draft && !expanded && index >= 20) continue;
          const active = draft ? source === item : selected.has(item.code);
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'fd-sd-card';
          b.setAttribute('aria-pressed', String(active));
          const numSpan = document.createElement('span');
          numSpan.className = 'fd-sd-num';
          numSpan.textContent = (index + 1) + '. ';
          const codeSpan = document.createElement('span');
          codeSpan.className = 'fd-sd-code';
          codeSpan.textContent = item.code;
          const nameSpan = document.createElement('span');
          nameSpan.className = 'fd-sd-name';
          nameSpan.textContent = ' · ' + item.label;
          b.append(numSpan, codeSpan, nameSpan);
          const cardPos = visibleCards.length;
          b.onclick = () => {
            const scroll = buttons.scrollTop;
            if (draft) {
              if (!source) { source = item; search.value = ''; }
              else {
                const from = draft.indexOf(source);
                [draft[from],draft[index]] = [item,source];
                source = null;
                search.value = '';
              }
            } else {
              selected.clear();
              if (!active) selected.set(item.code,item);
              numberInput.value = '';
              numberStatus.textContent = hint;
            }
            render();
            buttons.scrollTop = source ? 0 : scroll;
            if (!draft && !active && visibleCards[cardPos]) {
              focusIdx = cardPos;
              visibleCards[cardPos].btn.classList.add('fd-sd-focus');
            }
          };
          visibleCards.push({ btn: b, item });
          buttons.append(b);
        }
        buttons.style.setProperty('--fd-sd-rows', String(Math.max(1, Math.ceil(visibleCards.length / 2))));
        if (!buttons.childElementCount) buttons.textContent = 'Eşleşen tanı bulunamadı.';
      };
      const hint = '';
      const showAll = action('Tümünü göster (50)', () => {
        expanded = !expanded && !search.value;
        search.value = '';
        render();
      });
      const edit = action('Sırayı düzenle', () => {
        draft = order.slice();
        selected.clear();
        numberInput.value = search.value = '';
        numberStatus.textContent = 'Sadece favori sırası düzenleniyor. Hasta kaydı değişmez.';
        render();
      });
      const finish = () => {
        draft = source = null;
        expanded = false;
        search.value = '';
        numberStatus.textContent = hint;
        render();
        numberInput.focus();
      };
      const save = action('Sırayı kaydet', () => {
        if (!draft) return;
        try { localStorage.setItem(orderKey, JSON.stringify(draft.map(item => item.code))); }
        catch { numberStatus.textContent = 'Tarayıcı sıralamayı kaydedemedi.'; return; }
        order = draft;
        finish();
        numberStatus.textContent = 'Sıra bu tarayıcı profiline kaydedildi.';
      });
      const reset = action('Varsayılan sıra', () => {
        draft = diagnosisFavorites.slice();
        source = null;
        search.value = '';
        render();
      });
      const cancel = action('Vazgeç', finish);
      search.oninput = () => {
        selected.clear();
        numberInput.value = '';
        if (!draft) numberStatus.textContent = hint;
        render();
      };
      numberInput.oninput = () => {
        search.value = '';
        const item = order[Number(numberInput.value) - 1];
        selected.clear();
        render();
        numberStatus.textContent = item ? item.code + ' · ' + item.label + ' — Boşluk ile kaydet' : hint;
      };
      render();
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
        if (draft) return;
        const item = order[number - 1];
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
      panel._nav = {
        move: key => {
          if (!visibleCards.length) {
            if (key === 'ArrowLeft' && !draft) { closeDiagnosisMenu(); returnToQuickLauncher(1); return true; }
            return false;
          }
          const singleCol = window.innerWidth <= 640;
          const rowsPerCol = singleCol ? visibleCards.length : Math.max(1, Math.ceil(visibleCards.length / 2));
          if (focusIdx < 0) {
            if (key === 'ArrowLeft' && !draft) { closeDiagnosisMenu(); returnToQuickLauncher(1); return true; }
            applyCardFocus(0);
            return true;
          }
          if (key === 'ArrowDown') {
            if (focusIdx + 1 < visibleCards.length) applyCardFocus(focusIdx + 1);
          } else if (key === 'ArrowUp') {
            if ((focusIdx === 0 || (!singleCol && focusIdx === rowsPerCol)) && !draft) {
              visibleCards.forEach(e => e.btn.classList.remove('fd-sd-focus'));
              focusIdx = -1;
              numberInput.focus();
            } else if (focusIdx > 0) {
              applyCardFocus(focusIdx - 1);
            }
          } else if (key === 'ArrowRight') {
            if (!singleCol && focusIdx + rowsPerCol < visibleCards.length) applyCardFocus(focusIdx + rowsPerCol);
          } else if (key === 'ArrowLeft') {
            if ((singleCol || focusIdx < rowsPerCol) && !draft) { closeDiagnosisMenu(); returnToQuickLauncher(1); return true; }
            if (!singleCol && focusIdx >= rowsPerCol) applyCardFocus(focusIdx - rowsPerCol);
          }
          return true;
        },
        isEditing: () => !!draft,
        hasFocusedCard: () => focusIdx >= 0 && !!visibleCards[focusIdx],
        focusedCard: () => visibleCards[focusIdx]?.btn || null
      };
      body.append(oldSelect, controls, numberStatus, toolbar, buttons);
      panel.append(head, body, foot);
      diagnosisMenu = panel;
      diagnosisMenuSubmit = submit;
      document.body.appendChild(panel);
      numberInput.focus();
    } catch (error) {
      report('[3.6.79] Tanı: ' + error.message);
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
    const space = event.key === ' ' || event.code === 'Space' || event.keyCode === 32;
    const arrow = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key) ? event.key : null;
    const inTextInput = event.target?.matches?.('input[type="text"], input[type="search"], select');
    if (arrow) {
      if (inTextInput && arrow === 'ArrowLeft' && !event.target.value && !diagnosisMenu._nav?.isEditing()) {
        event.preventDefault();
        event.stopPropagation();
        closeDiagnosisMenu();
        returnToQuickLauncher(1);
        return true;
      }
      if (inTextInput && arrow === 'ArrowRight' && !event.target.value) {
        event.preventDefault();
        event.stopPropagation();
        diagnosisMenu._nav?.move('ArrowDown');
        return true;
      }
      if (inTextInput && (arrow === 'ArrowLeft' || arrow === 'ArrowRight' || arrow === 'ArrowUp')) return false;
      if (diagnosisMenu._nav?.move(arrow)) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      return false;
    }
    const confirmOnCard = (enter || (space && !inTextInput)) && !diagnosisMenu._nav?.isEditing() && diagnosisMenu._nav?.hasFocusedCard();
    if (confirmOnCard) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && diagnosisMenuSubmit && !diagnosisMenuSubmit.disabled) diagnosisMenuSubmit.click();
      return true;
    }
    if (!escape && !enter && !(space && !inTextInput)) return false;
    if ((enter || space) && event.target.closest?.('#poliklinik-tani-menu button')) return true;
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
  async function refreshShiftList(doc, grid, openDialog) {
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
      if (!refresh) throw new Error('Hasta listesinin yenileme düğmesi bulunamadı.');
      const before = rows()[0] || null;
      const beforeText = before?.textContent;
      let sawLoading = false;
      let settledAt = 0;
      let lastFirst, lastText;
      refresh.click();
      return waitUntil(() => {
        if (!shown(grid) || openDialog()) throw new Error('Poliklinik ekranı değişti. Hasta seçilmedi.');
        if (loading()) {
          sawLoading = true;
          settledAt = 0;
          return null;
        }
        const first = rows()[0] || null;
        const text = first?.textContent;
        if (!sawLoading && first === before && text === beforeText) return null;
        if (!settledAt || first !== lastFirst || text !== lastText) {
          lastFirst = first;
          lastText = text;
          settledAt = Date.now();
          return null;
        }
        return Date.now() - settledAt >= 300 ? { first } : null;
      }, 'Hasta listesinin yenilendiği doğrulanamadı. Hasta seçilmedi.');
  }
  const outpatientPatientGrids = () => {
    const gridSelector = '.x-grid, .x-grid-panel';
    const contexts = [];
    let outpatientFound = false;
    for (const { doc } of frameDocuments()) {
      const active = outpatientTabs(doc, 'poliklinik').some(tab =>
        tab.getAttribute('aria-selected') === 'true' || tab.classList.contains('x-tab-active'));
      const detail = outpatientTabs(doc, 'muayene bilgileri').length &&
        outpatientTabs(doc, 'doktor notları').length;
      const visitForm = doc.querySelectorAll('input[name="pol.triaj"]').length === 1;
      if (!active && !detail && !visitForm) continue;
      outpatientFound = true;
      for (const grid of doc.querySelectorAll(gridSelector)) {
        if (shown(grid) && isOutpatientPatientGrid(grid)) contexts.push({ doc, grid });
      }
    }
    return { contexts, outpatientFound };
  };

  const navigateOutpatientPatient = async direction => {
    if (outpatientListRefreshing || shortcutBusy || outpatientRunning || macroBatchActive ||
        quickLauncher?.isConnected || macroMenu || diagnosisMenu || macroMenuOpening || diagnosisMenuOpening ||
        document.getElementById('form-teknik-panel')) {
      throw new Error('Poliklinikte açık menüyü veya devam eden işlemi kontrol et.');
    }
    const { contexts } = outpatientPatientGrids();
    if (contexts.length !== 1) throw new Error('Fonet’te tek bir Poliklinik hasta listesi açık olmalı.');
    const { doc, grid } = contexts[0];
    const dialogOpen = () => [...doc.querySelectorAll('.x-window,[role="dialog"],[role="alertdialog"],[aria-modal="true"]')]
      .some(dialog => !dialog.contains(grid) && shown(dialog));
    const canonicalRow = row => row.closest('.x-grid-item') || row;
    const listRows = () => [...new Set(shiftRows(grid).map(canonicalRow))];
    const selectedRows = () => [...new Set(macroPatientRows(doc).map(canonicalRow))];
    if (dialogOpen()) throw new Error('Poliklinikte açık Fonet penceresini kontrol et.');
    if (grid.getAttribute('aria-busy') === 'true' || patientListCovered(grid)) {
      throw new Error('Poliklinik listesi yükleniyor.');
    }
    const selected = selectedRows();
    const previous = readOutpatientEncounter(doc);
    const rows = listRows();
    if (!rows.length) throw new Error('Açık Poliklinik listesinde hasta yok.');
    const atStart = direction === 'first';
    const atEnd = direction === 'last';
    const selectEdge = atStart || atEnd;
    const edgeLabel = atStart ? 'ilk' : 'son';
    const index = selected.length === 1 ? rows.indexOf(selected[0]) : -1;
    if (!selectEdge && (index < 0 || !previous)) {
      throw new Error('Önce İlk Hasta veya Son Hasta düğmesine bas ya da Fonet’te bir hasta seç.');
    }
    if (selectEdge && selected.length > 1) throw new Error('Fonet’te tek bir hasta seçili olmalı.');
    const nextIndex = atStart ? 0 : atEnd ? rows.length - 1 : index + direction;
    const target = rows[nextIndex];
    if (!target) throw new Error(direction < 0 ? 'Açık listenin ilk hastasındasın.' : 'Açık listenin son hastasındasın.');
    if (selectEdge && index === nextIndex && previous && !maskOver(previous.field)) {
      return { ok: true, message: 'Açık listenin ' + edgeLabel + ' hastası zaten seçili.' };
    }
    const rowText = target.textContent;
    const recordId = target.getAttribute('data-recordid');
    shortcutBusy = true;
    try {
      clickVisitRow(doc, target);
      let stableValue = null;
      let stableSince = 0;
      await waitUntil(() => {
        if (dialogOpen()) throw new Error('Hasta açılırken bir Fonet uyarısı çıktı. PC ekranını kontrol et.');
        if (!shown(grid) || listRows()[nextIndex] !== target ||
            target.textContent !== rowText || target.getAttribute('data-recordid') !== recordId) {
          throw new Error('Hasta listesi değişti. PC ekranını kontrol et.');
        }
        const current = readOutpatientEncounter(doc);
        const selection = selectedRows();
        if (selection.length !== 1 || selection[0] !== target || !current ||
            (index !== nextIndex && current.value === previous?.value) ||
            maskOver(current.field) || patientListCovered(grid)) {
          stableValue = null;
          return false;
        }
        if (stableValue !== current.value) {
          stableValue = current.value;
          stableSince = Date.now();
        }
        return Date.now() - stableSince >= 250;
      }, 'Hasta seçimi doğrulanamadı. Tekrar basmadan önce Fonet’i kontrol et.');
      const message = selectEdge ? 'Açık listenin ' + edgeLabel + ' hastası Fonet’te açıldı.' :
        direction < 0 ? 'Önceki hasta Fonet’te açıldı.' : 'Sonraki hasta Fonet’te açıldı.';
      return { ok: true, message };
    } finally {
      shortcutBusy = false;
    }
  };

  const refreshOutpatientPatients = async (report = reportLocalError) => {
    if (outpatientListRefreshing || shortcutBusy || outpatientRunning || macroBatchActive ||
        macroMenu || diagnosisMenu || macroMenuOpening || diagnosisMenuOpening ||
        document.getElementById('form-teknik-panel')) return false;
    const { contexts, outpatientFound } = outpatientPatientGrids();
    if (!outpatientFound) {
      if (report !== reportLocalError) report('Poliklinik ekranını aç.');
      return;
    }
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
      report('[3.6.79] Çift Shift: ' + error.message);
    } finally {
      shortcutBusy = false;
      outpatientListRefreshing = false;
    }
    if (selection) await runOutpatient(selection, report);
  };
  const pressedShortcuts = new Set();
  const watched = new WeakSet();
  const bindDiagnostics = () => {
    for (const { doc } of frameDocuments()) {
      const view = doc.defaultView;
      if (!view || watched.has(view)) continue;
      watched.add(view);
      const ctrlTap = createModifierTapHandler('Control', () => focusIdentity());
      const shiftTap = createModifierTapHandler('Shift', () => {
        if (registrationOpen()) {
          if (typeof requestOutpatientShift === 'function') void requestOutpatientShift();
          return;
        }
        void refreshOutpatientPatients();
      }, 750);
      view.addEventListener('keyup', event => {
        pressedShortcuts.clear();
        ctrlTap.keyup(event);
        if (event.isTrusted) shiftTap.keyup(event);
      }, true);
      view.addEventListener('blur', event => {
        pressedShortcuts.clear();
        ctrlTap.reset();
        if (event.target === view) shiftTap.reset();
      }, true);
      view.addEventListener('mousedown', event => {
        if (event.button !== 1) {
          if (quickLauncher?.isConnected && !event.target?.closest?.('#poliklinik-hizli-secici')) {
            closeQuickLauncher();
          }
          return;
        }
        if (!isOutpatientScreenOpen()) return;
        event.preventDefault();
        event.stopPropagation();
        let x = event.clientX, y = event.clientY;
        try {
          let cur = view;
          while (cur && cur !== window && cur.frameElement) {
            const rect = cur.frameElement.getBoundingClientRect();
            x += rect.left;
            y += rect.top;
            cur = cur.parent;
          }
        } catch (_) {}
        toggleQuickLauncher('xy', x, y);
      }, true);
      view.addEventListener('auxclick', event => {
        if (event.button === 1 && isOutpatientScreenOpen()) {
          event.preventDefault();
          event.stopPropagation();
        }
      }, true);
      view.addEventListener('keydown', event => {
        if (event.isTrusted && ['F8','F24'].includes(event.key) &&
            !event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey && registrationOpen()) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (!event.repeat) startRegistration();
          return;
        }
        ctrlTap.keydown(event);
        if (event.isTrusted) shiftTap.keydown(event);
        if (handleQuickLauncherKey(event)) return;
        if (handleDiagnosisMenuKey(event)) return;
        if (!quickLauncher?.isConnected && !macroMenu?.isConnected && !diagnosisMenu?.isConnected) {
          if (event.key === 'ArrowRight' && !event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey &&
              !event.repeat && !isEditableElement(event.target) && isOutpatientScreenOpen()) {
            const now = Date.now();
            if (now - lastRightArrowTapAt <= 420) {
              lastRightArrowTapAt = 0;
              event.preventDefault();
              event.stopPropagation();
              openQuickLauncher({ mode: 'left' }, 0);
              return;
            }
            lastRightArrowTapAt = now;
          } else if (event.key !== 'ArrowRight') {
            lastRightArrowTapAt = 0;
          }
        }
        if (diagnosisMenu?.dataset.editing === 'true' && !isDiagnosisMenuKey(event)) {
          if (event.altKey || ['F8','F24'].includes(event.key)) event.preventDefault();
          event.stopPropagation();
          return;
        }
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
  markRegistration();
  setInterval(markRegistration, 1000);
  bindDiagnostics();
  setInterval(bindDiagnostics, 1500);

  window.hbysKumandaExecute = async command => {
    const report = reportRemoteError;
    const busy = { ok: false, message: 'PC ekranı meşgul. Açık menüyü veya işlemi kontrol et.' };
    try {
      const cmd = command && command.cmd;
      if (cmd === 'alt1') {
        if (await runShortcut('Enjeksiyon', report) === false) return busy;
        return { ok: true, message: 'Enjeksiyon (Alt+1) uygulandı' };
      }
      if (cmd === 'alt2') {
        if (await runShortcut('Pansuman', report) === false) return busy;
        return { ok: true, message: 'Pansuman (Alt+2) uygulandı' };
      }
      if (cmd === 'alt3') {
        if (await runShortcut('Acil Servis', report) === false) return busy;
        return { ok: true, message: 'Acil Servis (Alt+3) uygulandı' };
      }
      if (cmd === 'alt4') {
        if (await runOutpatient(null, report) === false) return busy;
        return { ok: true, message: 'Poliklinik (Alt+4) uygulandı' };
      }
      if (cmd === 'alt5') {
        if (await toggleMacroMenu(report) === false) return busy;
        return { ok: true, message: macroMenu ? 'Makro Menüsü (Alt+5) açıldı' : 'Makro Menüsü (Alt+5) kapatıldı' };
      }
      if (cmd === 'alt6') {
        if (await toggleDiagnosisMenu(report) === false) return busy;
        return { ok: true, message: diagnosisMenu ? 'Tanı Menüsü (Alt+6) açıldı' : 'Tanı Menüsü (Alt+6) kapatıldı' };
      }
      if (cmd === 'patient_first') return await navigateOutpatientPatient('first');
      if (cmd === 'patient_last') return await navigateOutpatientPatient('last');
      if (cmd === 'patient_prev' || cmd === 'patient_next') {
        return await navigateOutpatientPatient(cmd === 'patient_prev' ? -1 : 1);
      }
      if (cmd === 'shift2') {
        if (await refreshOutpatientPatients(report) === false) return busy;
        return { ok: true, message: 'Yenile + İlk Hasta (Çift Shift) uygulandı' };
      }
      if (cmd === 'ctrl2') {
        return await runRemoteRegistration(() => {
          const message = focusIdentity(report);
          return message === false ? busy : { ok: true, message };
        });
      }
      if (cmd === 'tc_fill') {
        return await runRemoteRegistration(() => {
          fillIdentityNumber(command.payload?.identityNumber);
          return { ok: true, message: 'Kimlik No yazıldı ve Enter gönderildi.' };
        });
      }
      if (cmd === 'f7') return await runRemoteRegistration(() => startRegistration(true, true), true);
      if (cmd === 'f8') return await runRemoteRegistration(() => startRegistration(true));
      if (cmd === 'macro') {
        if (shortcutBusy || outpatientRunning || macroBatchActive) {
          return { ok: false, message: 'PC ekranında başka işlem sürüyor.' };
        }
        const codes = Array.isArray(command?.payload?.codes) ? command.payload.codes : [];
        const seen = new Set();
        const selected = [];
        for (const raw of codes) {
          const code = String(raw || '').trim();
          if (!code || seen.has(code)) continue;
          const item = macroByCode.get(code);
          if (item) {
            seen.add(code);
            selected.push(item);
          }
        }
        if (!selected.length) {
          return { ok: false, message: 'Geçerli makro bulunamadı.' };
        }
        await ensureMacroServiceList();
        const context = macroContext();
        assertMacroContext(context);
        await runMacroBatch(context, selected, report);
        return { ok: true, message: (command.label || 'Makro') + ' uygulandı' };
      }
      if (cmd === 'diagnosis') {
        if (shortcutBusy || outpatientRunning || macroBatchActive) {
          return { ok: false, message: 'PC ekranında başka işlem sürüyor.' };
        }
        const code = String(command?.payload?.code || '').trim().toUpperCase();
        const item = diagnosisFavorites.find(entry => entry.code === code);
        if (!item) {
          return { ok: false, message: 'Tanı favori listesinde yok.' };
        }
        const context = diagnosisContext();
        assertDiagnosisPatient(context);
        openOutpatientTab(context.root, 'muayene bilgileri');
        const rows = await waitUntil(() => {
          assertDiagnosisPatient(context);
          try { return diagnosisPatientRows(context.root); } catch (_) { return null; }
        }, 'Hasta tanı tablosu açılamadı.');
        context.diagnosisSnapshot = diagnosisSignature(rows);
        if (rows.length > 1) {
          return { ok: false, message: 'Hastada birden fazla tanı var; PC ekranından seç.' };
        }
        const result = await applyDiagnosisReplacement(context, [item], rows.length === 1 ? 0 : -1, report);
        if (result === 'unchanged') return { ok: true, message: code + ' tanısı zaten kayıtlı.' };
        if (result === 'save_clicked') return { ok: true, message: 'Kaydet’e basıldı. Tanıyı Fonet’te doğrula.' };
        if (result === 'busy') return { ok: false, message: 'PC ekranında başka işlem sürüyor. Tanı gönderilmedi.' };
        return { ok: false, message: 'Tanı işlemi başlatılamadı.' };
      }
      return { ok: false, message: 'Desteklenmeyen komut: ' + String(cmd || '') };
    } catch (error) {
      return { ok: false, message: String(error?.message || error) };
    }
  };
  window.hbysKumandaExecute.supportsIdentityFill = true;

})();
