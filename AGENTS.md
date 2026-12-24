# Tampermonkey Formlar — Ajan Çalışma ve Bulut Devir Kuralları

## İletişim ve Hitap
- Her zaman **Türkçe** yanıt ver ve kullanıcıya **Öner abiciğim** diye hitap et.
- Kısa, doğrudan ve gerçek bilgi odaklı ol.

## Proje Sınırı ve Kardeş Depo
- Bu depo (`oneraltintop/tampermonkey-formlar`) HBYS (`hbys.aydinism.gov.tr/hbys-web/desktop/desktop.html`) üzerinde çalışan:
  - `form-doldur.user.js` (yükleyici + yerleşik Railway alıcısı, güncel sürüm **`3.5.1`**)
  - `form-doldur.app.js` (uygulama mantığı, güncel sürüm **`3.6.91`**)
  dosyalarını içerir.
- Mobil kumanda kardeş reposu: `oneraltintop/hbys-kumanda` (canlı: `https://hbys-kumanda-production.up.railway.app`).
- **ONERSPORTS'tan tamamen bağımsızdır.**

## Güvenlik ve Davranış Sınırları
- HBYS giriş/oturum açma ekranını otomatik veya uzaktan geçme kodu eklenmeyecektir.
- Eşleştirme kodları (`H.` Hasta Kabul / `P.` Poliklinik) ve şifreleme anahtarları yalnız yerel `GM_setValue` içinde saklanır; asla GitHub reposuna veya commit mesajlarına yazılmaz.
- Mevcut güvenlik kontrolleri (`shortcutBusy`, `outpatientRunning`, `macroBatchActive`, hasta satırı doğrulaması, 2+ tanıda otomatik değiştirme yasağı) korunacaktır.
- `PROJE-DURUMU-2026-11-11.md` gibi eski yerel durum dosyalarına istenmedikçe dokunulmaz.

## Planlı Sıradaki İş — 24 Saatlik Nöbet Modu (Öner Nöbette İsteyince Uygula)
- **Gerekçe:** İş bilgisayarı 7 gün 24 saat açık duruyor, Öner ise yalnız nöbetçi olduğu günlerde HBYS Kumanda kullanıyor. Railway kotasını korumak için:
  - Varsayılan **KAPALI** olacak (nöbet dışı günlerde Railway'e 0 istek gider, Railway uykuda kalır).
  - Tampermonkey menüsünden **"HBYS Kumanda’yı Başlat (24 saat)"** seçeneğiyle açılacak; bitiş zamanı (`Date.now() + 24*60*60*1000`) `GM_setValue` ile saklanacak (sayfa yenilenince de nöbet boyunca sürer).
  - Menüde **"HBYS Kumanda’yı Durdur"** seçeneği bulunacak.
  - Kullanıcı kapatmayı unutsa bile 24 saat dolduğunda poll döngüsü otomatik duracak ve ~10 dk içinde Railway uykuya geçecek.
- **Önemli:** Öner nöbete gidip açıkça *"Nöbet Modunu ekle"* diyene kadar koda uygulanmayacaktır.

## Sürüm ve Doğrulama Kuralları
- Başlamadan önce `git pull --ff-only origin main` ile senkronize ol (Antigravity Remote Agents ve Codex Bulut aynı `main` dalını paylaşır).
- `form-doldur.app.js` satır 1 biçimi korunmalıdır: `// Form Doldur uygulaması — sürüm X.Y.Z` (yükleyici regex'i bunu doğrular). Değişiklikte sürüm numarasını artır.
- `form-doldur.user.js` değiştiğinde `@version` başlığını artır.
- Push öncesinde her iki dosya için sözdizimi kontrolü temiz geçmelidir:
  - `node --check form-doldur.app.js`
  - `node --check form-doldur.user.js`
