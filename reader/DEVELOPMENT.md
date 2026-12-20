# Geliştirici kılavuzu

Sadece okumak istiyorsan [başlangıç sayfasına](../README.md) dön. Bu bölüm kendi kopyanı derlemek içindir.

## Web

Node 22 veya 24 ve pnpm 11 kullan. `reader/web` dizininde `pnpm install --frozen-lockfile` ile kilitli bağımlılıkları kur. `pnpm exec playwright install chromium` test tarayıcısını yükler. Sistem Chromium’u için `CHROMIUM_PATH` da tanımlanabilir.

| Çalışma dizini | Komut | Sonuç |
| --- | --- | --- |
| `reader/web` | `pnpm run build` | Android için web arayüzünü denetler ve `dist` dizinine derler. |
| `reader/web` | `pnpm test` | Kapak, hareketler, okuma, ayarlar, sayfalama ve tahta testlerini çalıştırır. |
| Depo kökü | `node reader/web/export.mjs --out web-export/Satranc-Okur-Web.html` | Tek dosyalık çevrimdışı HTML paketini oluşturur. |
| Depo kökü | `node reader/web/tests/portable.mjs web-export/Satranc-Okur-Web.html` | HTML’yi internet kapalıyken sınar. `FULL_CATALOG=1` ile her yazı ve oyun açılır. |

Tarayıcı çıktısı için sadece depodaki dosyalar kullanılır. Çıktıdaki betik bir içerik güvenlik ilkesiyle doğrulandığı için HTML’yi elle düzenlemek yerine kaynağı değiştirip yeniden derle.

## Kapak ve hareket kontrolleri

[ReaderNavigation.tsx](web/src/ReaderNavigation.tsx) kaydırma yönünü ve kısa rehberi, [QuickContents.tsx](web/src/QuickContents.tsx) yan panelleri ve alttaki `ArticleNav` çubuğunu yönetir. [App.tsx](web/src/App.tsx) kayıtlı bir okuma biçimi bulamazsa `scroll` seçer. Sayfa çevirme hareketleri [Magazine.tsx](web/src/Magazine.tsx) içinde kalır.

1. `reader/web` içinde derlemeden sonra `node tests/cover.mjs` komutunu çalıştır. Bu test, depolamaya okuma biçimi yazmadan 320, 390 ve 430 piksel genişliklerde başlar.
2. [Ortak hareket testi](web/tests/cover-flow.mjs) yan panelleri, ters yönde kaydırarak kapatmayı, sıra numarasını, ilk ve son yazıdaki okları, bölüm geçişlerini ve rehberi denetler. [Tek dosya testi](web/tests/portable.mjs) aynı akışı üretilen HTML üzerinde çevrimdışı çalıştırır.
3. Gerçek telefonda sağa kaydırınca içindekilerin soldan, okurken sola kaydırınca diğer yazıların sağdan açıldığını kontrol et. Paneli geldiği tarafa kaydırarak kapatınca aynı paragrafta kalmalısın. Sistem hareketleri azaltıyorsa panel geçişi animasyonsuz olmalı. Tahta üzerinde hamle yaparken liste açılmamalı. **Ayarlar → Dergi** seçildiğinde yatay hareketler sayfa çevirmeli.
4. Akış 0.9.0 kurulu test cihazında bir yer imi ve okuma biçimi kaydet. 0.9.1 APK’sını **Güncelle** ile kurup bu tercihleri doğrula.
5. 0.8.0 kurulu bir test cihazında bir yer imi ve tema seç. **Satranç Okur Akış**’ı ayrıca kur. İki uygulamanın da açıldığını, birindeki yer imlerinin ve temanın diğerine yansımadığını doğrula.

## Android

**Satranç Okur Akış 0.9.1** Android 8 ve üzerinde çalışır. Uygulama kimliği `app.satrancvs.okur.akis`, sürüm kodu 13, dağıtım dosyası `Satranc-Okur-Akis-0.9.1.apk`. Ayrı kimliği sayesinde [Satranç Okur 0.8.0](https://github.com/talha252/satranc-okur/releases/download/v0.8.0/Satranc-Okur-0.8.0-Public.apk) ile aynı cihazda bağımsız olarak kullanılabilir. Akış 0.9.0 ile aynı uygulama kimliği ve imza sertifikası kullanılır. 0.9.0 üzerinde **Güncelle**, ilk kurulumda **Yükle** seçilir.

JDK 17, Python 3, Android SDK Platform 35 ve Build Tools 35.0.0 gerekir. `ANDROID_HOME` SDK dizinini göstermeli. Yukarıdaki Android web derlemesinden sonra `reader` dizininde `python3 build.py --web-built` çalıştır. Derleyici APK’nın imzasını, izinlerini ve paketlediği dosyaları denetler.

Geliştirici derlemelerini ayrı bir test profilinde dene. Kurulu bir uygulamanın verilerini korumak için onu kaldırma.

Akış için [sürüm bilgileri](release/akis/latest.json) ve [imza sertifikasının SHA-256 değeri](../downloads/AKIS-CERT-SHA256.txt) ayrı tutulur. [Önceki uygulamanın kaydı](release/latest.json) yalnızca `app.satrancvs.okur` içindir. İki uygulama aynı Java sınıflarını kullanır. Android uygulama kimliğini manifest belirler. Derleyici `--custom-package` ile kaynakları Java sınıflarının ad alanında üretir.

## Bileşenler

- [Mobil kaynak](android/src/app/satrancvs/okur/) dergi yenileme, sayfa geri bildirimi ve PGN kaydını yürütür. Yeni sürüm dağıtımı GitHub üzerinden yapılır.
- [Arşiv aracı](../database/) kendi verileriyle çalışanlar içindir. Okumak için kurulması gerekmez. `pnpm run test:archive` ayrı bir deneysel derlemeyi örnek verilerle sınar.
- [Yayın denetimleri](../.github/workflows/verify.yml) Android derlemesini ve çevrimdışı HTML dosyasını sınar.

## Okur ve Studio birlikte nasıl sınanır?

[Studio kurulumu](../studio/README.md) depodaki imzalı Android paketini kullanmaz. `studio/prepare.py` herkese açık çevrimdışı HTML, müzik ve örnek fotoğrafın dosya özetlerini denetler. Okur değiştiğinde önce tek dosyalık sürümü sınayın. Sonra Studio’nun onaylı dosya özetlerini ve gömülü okuyucu betiğinin içerik güvenlik ilkesini birlikte gözden geçirin. Kapak, kısa rehber, iki yan panel, alt çubuk, oyun listesi ve tahta görüntülerini yeniden doğrulayın. Örnek bir hesapla notun doğru yazıya ve görüntüye bağlandığını kontrol edin.

[Katkı kılavuzu](../CONTRIBUTING.md) · [Özel bildirim](../SECURITY.md)
