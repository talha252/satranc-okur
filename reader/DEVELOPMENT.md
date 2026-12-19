# Geliştirici kılavuzu

Sadece okumak istiyorsan [başlangıç sayfasına](../README.md) dön. Bu bölüm kendi kopyanı derlemek içindir.

## Web

Node 22 veya 24 ve pnpm 11 kullan. `reader/web` dizininde `pnpm install --frozen-lockfile` ile kilitli bağımlılıkları kur. `pnpm exec playwright install chromium` test tarayıcısını yükler. Sistem Chromium’u için `CHROMIUM_PATH` da tanımlanabilir.

| Çalışma dizini | Komut | Sonuç |
| --- | --- | --- |
| `reader/web` | `pnpm run build` | Android için web arayüzünü denetler ve `dist` dizinine derler. |
| `reader/web` | `pnpm test` | Okuma, ayarlar, sayfalama ve tahta testlerini çalıştırır. |
| Depo kökü | `node reader/web/export.mjs --out web-export/Satranc-Okur-Web.html` | Tek dosyalık çevrimdışı HTML paketini oluşturur. |
| Depo kökü | `node reader/web/tests/portable.mjs web-export/Satranc-Okur-Web.html` | HTML’yi internet kapalıyken sınar. `FULL_CATALOG=1` ile her yazı ve oyun açılır. |

Tarayıcı çıktısı için sadece depodaki dosyalar kullanılır. Çıktıdaki betik bir içerik güvenlik ilkesiyle doğrulandığı için HTML’yi elle düzenlemek yerine kaynağı değiştirip yeniden derle.

## Android

JDK 17, Python 3, Android SDK Platform 35 ve Build Tools 35.0.0 gerekir. `ANDROID_HOME` SDK dizinini göstermeli. Yukarıdaki Android web derlemesinden sonra `reader` dizininde `python3 build.py --web-built` çalıştır. Derleyici APK’nın imzasını, izinlerini ve paketlediği dosyaları denetler.

İlk yerel derleme, kullanıcı dizininde ayrı bir imza oluşturur. Anahtar ve parolalar Git’e konulmaz. Kendi derlemeni yayımlanmış paket üzerine yükleyemezsin. Denemeler için ayrı cihaz profili kullan. Derleme iş akışındaki geçici imza yalnız test içindir.

## Bileşenler

- [Mobil kaynak](android/src/app/satrancvs/okur/) dergi yenileme, sayfa geri bildirimi ve PGN kaydını yürütür. Yeni sürüm dağıtımı GitHub üzerinden yapılır.
- [Arşiv aracı](../database/) kendi verileriyle çalışanlar içindir. Okumak için kurulması gerekmez. `pnpm run test:archive` ayrı bir deneysel derlemeyi örnek verilerle sınar.
- [Yayın denetimleri](../.github/workflows/verify.yml) her değişiklikte geçici anahtarla Android derlemesi yapar. İmzalı indirmeyi üretmez.

## Okur ve Studio birlikte nasıl sınanır?

[Studio kurulumu](../studio/README.md) depodaki imzalı Android paketini kullanmaz. `studio/prepare.py` herkese açık çevrimdışı HTML, müzik ve örnek fotoğrafın dosya özetlerini denetler. Okur değiştiğinde önce tek dosyalık sürümü sınayın. Sonra Studio’nun onaylı dosya özetlerini ve gömülü okuyucu betiğinin içerik güvenlik ilkesini birlikte gözden geçirin. Kapak, yazı, oyun listesi ve tahta görüntülerini yeniden doğrulayın.

[Katkı kılavuzu](../CONTRIBUTING.md) · [Özel bildirim](../SECURITY.md)
