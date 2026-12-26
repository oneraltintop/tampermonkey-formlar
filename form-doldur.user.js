// ==UserScript==
// @name         Form Doldur
// @namespace    local.atv.form
// @version      3.5.2
// @description  Hasta kayıt ekranında pencere kapatma kodunu GitHub'dan yükler.
// @match        *://hbys.aydinism.gov.tr/hbys-web/desktop/desktop.html*
// @updateURL    https://raw.githubusercontent.com/oneraltintop/tampermonkey-formlar/main/form-doldur.user.js
// @downloadURL  https://raw.githubusercontent.com/oneraltintop/tampermonkey-formlar/main/form-doldur.user.js
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      api.github.com
// @connect      raw.githubusercontent.com
// @connect      hbys-kumanda-production.up.railway.app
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

  const pairingSetting = 'form-doldur:kumanda-profile';
  function readPairing(code) {
    if (typeof code !== 'string') return null;
    const match = /^(P|H)\.([A-Za-z0-9_-]{43})(?:\.([A-Za-z0-9_-]{43}))?$/.exec(code.trim());
    if (!match || (match[1] === 'H') !== Boolean(match[3])) return null;
    return { receiver: match[1] === 'H' ? 'registration' : 'outpatient', token: match[2], identityKey: match[3] };
  }

  GM_registerMenuCommand('HBYS Kumanda profilini eşleştir', () => {
    const code = prompt('Bu Chrome profiline ait HBYS Kumanda eşleştirme kodunu yapıştır.');
    if (code === null) return;
    const pairing = readPairing(code);
    if (!pairing) {
      alert('Eşleştirme kodu geçersiz. Önceki ayar korundu.');
      return;
    }
    GM_setValue(pairingSetting, code.trim());
    const label = pairing.receiver === 'registration' ? 'Hasta Kabul' : 'Poliklinik';
    alert(label + ' eşleştirildi. Fonet sekmesini yenile.');
  });

  if (!enabled) return;
  if (document.getElementById('a101-form-doldur') ||
      document.getElementById('a101-form-loader')) return;

  const pairing = readPairing(GM_getValue(pairingSetting, ''));
  let connectionStatus = pairing ? 'Form Doldur yükleniyor.' : 'Bu Chrome profili henüz eşleştirilmedi.';
  GM_registerMenuCommand('HBYS Kumanda bağlantı durumu', () => alert(connectionStatus));

  function kumandaRequest(method, path, body) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method,
        url: 'https://hbys-kumanda-production.up.railway.app' + path,
        headers: { 'Content-Type': 'application/json', 'X-Kumanda-Token': pairing.token },
        data: body === undefined ? undefined : JSON.stringify(body),
        timeout: 20000,
        anonymous: true,
        redirect: 'error',
        onload: response => {
          if (response.status !== 200) {
            reject(new Error('HTTP ' + response.status));
            return;
          }
          try {
            resolve(JSON.parse(response.responseText));
          } catch (error) {
            reject(error);
          }
        },
        onerror: reject,
        ontimeout: reject,
        onabort: reject
      });
    });
  }

  let outpatientShiftPending = false;
  async function requestOutpatientShift() {
    if (outpatientShiftPending || pairing?.receiver !== 'registration') return;
    outpatientShiftPending = true;
    try {
      const created = await kumandaRequest('POST', '/api/command', { cmd: 'shift2' });
      if (typeof created.id !== 'string' || !created.id) throw new Error('Komut yanıtı alınamadı.');
      const deadline = Date.now() + 26000;
      while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 700));
        const result = await kumandaRequest('GET', '/api/status/' + encodeURIComponent(created.id));
        if (result.state === 'completed') return;
        if (result.state === 'failed' || result.state === 'expired') {
          alert(result.message || 'Poliklinik Çift Shift işlemi tamamlanamadı.');
          return;
        }
      }
      alert('Çift Shift sonucu doğrulanamadı. Tekrar basmadan önce Poliklinik ekranını kontrol et.');
    } catch (error) {
      alert(error?.message === 'HTTP 409' ? 'Poliklinik alıcısı bağlı değil.' :
        'Çift Shift sonucu alınamadı. Tekrar basmadan önce Poliklinik ekranını kontrol et.');
    } finally {
      outpatientShiftPending = false;
    }
  }

  async function executeIdentity(execute, payload) {
    const decode = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)), char => char.charCodeAt(0));
    let number;
    try {
      const key = await crypto.subtle.importKey('raw', decode(pairing.identityKey), 'AES-GCM', false, ['decrypt']);
      const clear = await crypto.subtle.decrypt({
        name: 'AES-GCM', iv: decode(payload.nonce),
        additionalData: new TextEncoder().encode('hbys-kumanda:registration:tc-fill:v1'),
      }, key, decode(payload.ciphertext));
      number = new TextDecoder().decode(clear);
    } catch {
      return { ok: false, message: 'Kimlik No doğrulanamadı. Eşleştirme QR kodunu yeniden okut.' };
    }
    return execute({ cmd: 'tc_fill', payload: { identityNumber: number } });
  }

  async function runKumanda(execute) {
    const { receiver, identityKey } = pairing;
    const identity = identityKey && execute.supportsIdentityFill && globalThis.crypto?.subtle;
    const pollPath = '/api/poll?wait=10&receiver=' + receiver + (identity ? '&identity=1' : '');
    const label = receiver === 'registration' ? 'Hasta Kabul' : 'Poliklinik';
    connectionStatus = label + ': Railway bağlantısı bekleniyor.';
    while (true) {
      try {
        const { command } = await kumandaRequest('GET', pollPath);
        connectionStatus = label + ': Railway bağlantısı çalışıyor.';
        if (!command) continue;
        let result;
        try {
          result = command.cmd === 'tc_fill' ? await executeIdentity(execute, command.payload) : await execute(command);
        } catch (error) {
          result = { ok: false, message: error?.message || 'Komut çalıştırılamadı.' };
        }
        await kumandaRequest('POST', '/api/complete', {
          id: command.id,
          receiver,
          ok: Boolean(result?.ok),
          message: result?.message || 'Komut sonucu alınamadı.'
        });
      } catch (error) {
        const status = error?.message === 'HTTP 401' ? 'Eşleştirme kodu geçersiz.' : 'Railway bağlantısı yanıt vermedi.';
        connectionStatus = label + ': ' + status;
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
  }

  const status = document.createElement('button');
  status.id = 'a101-form-loader';
  status.type = 'button';
  status.textContent = 'Form Doldur yükleniyor…';
  status.disabled = true;
  status.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:2147483647;background:#000;color:#fff;border:0;border-radius:10px;padding:14px 20px;font:bold 16px Arial,sans-serif';
  document.body.appendChild(status);

  function githubSource(url, accept) {
    return new Promise((resolve, reject) => {
      let finished = false;
      let request;
      const finish = (callback, value) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        callback(value);
      };
      const timeout = () => finish(reject, { message: 'GitHub bağlantısı zaman aşımına uğradı.', retry: true });
      const timer = setTimeout(() => {
        timeout();
        request?.abort?.();
      }, 8000);
      try {
        request = GM_xmlhttpRequest({
          method: 'GET', url,
          headers: { Accept: accept, 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
          nocache: true, revalidate: true, timeout: 8000, anonymous: true,
          onload: response => {
            if (response.status === 200) {
              const source = response.responseText;
              const version = typeof source === 'string' && source.match(/^\/\/ Form Doldur uygulaması — sürüm ([0-9.]+)\r?\n/);
              if (version) finish(resolve, { source, version: version[1] });
              else finish(reject, { message: 'GitHub beklenen Form Doldur kodunu döndürmedi.', retry: false });
              return;
            }
            const rateLimited = response.status === 429 || (response.status === 403 &&
              /^x-ratelimit-remaining:\s*0\s*$/im.test(response.responseHeaders || ''));
            finish(reject, { message: 'GitHub kodu alınamadı. HTTP ' + response.status, retry: rateLimited || response.status >= 500 });
          },
          onerror: () => finish(reject, { message: 'GitHub bağlantısı kurulamadı.', retry: true }),
          ontimeout: timeout,
          onabort: () => finish(reject, { message: 'GitHub isteği iptal edildi.', retry: false })
        });
      } catch (error) {
        finish(reject, { message: error.message, retry: false });
      }
    });
  }

  async function loadApp() {
    const start = Date.now();
    const apiUrl = 'https://api.github.com/repos/oneraltintop/tampermonkey-formlar/contents/form-doldur.app.js?ref=main&t=' + start;
    const rawUrl = 'https://raw.githubusercontent.com/oneraltintop/tampermonkey-formlar/main/form-doldur.app.js?t=' + start;
    status.disabled = true;
    status.textContent = 'Form Doldur yükleniyor…';
    connectionStatus = status.textContent;
    let loaded;
    try {
      try {
        loaded = await githubSource(apiUrl, 'application/vnd.github.raw+json');
      } catch (error) {
        if (!error.retry) throw error;
        status.textContent = 'Form Doldur: GitHub yeniden deneniyor…';
        connectionStatus = status.textContent;
        loaded = await githubSource(rawUrl, 'text/plain');
      }
    } catch (error) {
      connectionStatus = error.message;
      status.textContent = 'Yüklenemedi · Yeniden dene';
      status.title = connectionStatus;
      status.disabled = false;
      return;
    }
    try {
      const execute = new Function('formDoldurSettings', 'requestOutpatientShift',
        loaded.source + '\nreturn window.hbysKumandaExecute;\n//# sourceURL=form-doldur.app.js'
      )(doctorSettings, pairing?.receiver === 'registration' ? requestOutpatientShift : null);
      const marker = document.getElementById('a101-form-doldur');
      if (!marker) throw new Error('Bu sayfa için Form Doldur başlatılamadı.');
      marker.title = 'Yükleyici 3.5.2 · Uygulama ' + loaded.version +
        ' · ' + ((Date.now() - start) / 1000).toFixed(1) + ' sn';
      status.remove();
      if (pairing && typeof execute === 'function') void runKumanda(execute);
      else connectionStatus = pairing ? 'Form Doldur kumanda işlevini yüklemedi.' : 'Bu Chrome profili henüz eşleştirilmedi.';
    } catch (error) {
      connectionStatus = error.message;
      status.textContent = 'Form Doldur başlatılamadı.';
      status.title = connectionStatus;
      console.error('[Form Doldur]', connectionStatus);
    }
  }

  status.addEventListener('click', loadApp);
  void loadApp();
})();
