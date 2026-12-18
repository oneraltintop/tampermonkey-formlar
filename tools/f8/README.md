# HBYS F8 • Windows 10/11 x64

1. Form Doldur yüklü Hasta Kabul sayfasını kaydedilmemiş iş kalmadığında yenileyin. Ayrı Chrome penceresinde Hasta Kabul sekmesi seçili ve Kimlik No alanı görünür kalsın. Yardımcı pencereyi sekme başlığındaki görünmez karakterlerle tanır.
2. ZIP dosyasını açıp HBYS-F8.exe dosyasını bir kez çalıştırın. Kurulum, yönetici izni, yerel sunucu veya bağlantı anahtarı gerekmez. Dosya imzasızdır. Kurumunuzun yazılım kurallarına uyun.
3. F8 ile pencereyi öne getirin. Form Doldur 3.6.70 ile Yeni Kayıt [F7] bir kez çalıştırılır. Kimlik No alanına HBYS odaklanır. Kaydedilmemiş bir form varken F8 kullanmayın. Yazmadan önce imleci kontrol edin. Enter veya Kaydet gönderilmez.
4. Saat yanındaki simgeye sağ tıklayarak kapatın. Windows yeniden açıldığında tekrar çalıştırın.

Yardımcı açıkken F8 genel kısayoldur. Tek bir işaretli pencere gerekir. Pencere küçük simge durumuna getirilebilir. Başka sekme seçiliyse veya sayfa kapalıysa yardımcı açamaz. Windows odağı engellerse veya tarayıcı adres çubuğu odaktaysa sayfanın içine tıklayıp tekrar deneyin. Yardımcı, işaretli pencereye F24 tuşunu iletir. Tarayıcı betiği bunu yalnızca Hasta Kabul ekranında işler.

## Derleme

    GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -H=windowsgui" -o HBYS-F8.exe tools/f8/main_windows.go
