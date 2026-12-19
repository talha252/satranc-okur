# Satranç Studio 0.1.1

**Davetle mi geldin?** Sana gelen bağlantıyı telefondan aç. Kendi hesabınla giriş yap. Bir sayfa veya video seç, **Not bırak** ile bir cümle yaz ve **Gönder**’e dokun. Yanıtı **Notlarım** bölümünde bulabilirsin. Telefonda bu bölümün adı **Notlar**. İnceleyici olarak bu sayfadaki kurulum adımlarını atlayabilirsin.

## Bilgisayarında dene

Bu dizin Studio’nun yerel geliştirme sürümünü içerir. İki örnek çalışma hazır gelir. **Bir hamle önce** dokuz saniyelik bir video taslağı, **Fotoğrafa bak** ise bir Instagram kartıdır. Yerel veritabanı ilk açılışta oluşturulur. Canlı hesaplar, geri bildirimler ve editörlerin çalışma dosyaları bu kopyada yer almaz.

Tüm depoyu indir. Terminalde bu README’nin bulunduğu `studio/` dizinini aç. Linux üzerinde Python 3.12, sanal ortam desteği, FFmpeg (libx264 ve AAC), ffprobe ve DejaVu yazı tiplerini kullan. Görsel üretici yazı tiplerini `/usr/share/fonts/truetype/dejavu/` altında arar.

| Sıra | Komut | İşlev |
| --- | --- | --- |
| 1 | `python3 -m venv .venv` | Projeye özel Python ortamı oluşturur. |
| 2 | `.venv/bin/python -m pip install -r requirements.txt` | Web sunucusu ve görsel işleme paketlerini kurar. |
| 3 | `.venv/bin/python prepare.py` | Depodaki Okur 0.8.0, fotoğraf ve müzik dosyalarını doğrular ve yerel kopyalarını hazırlar. |
| 4 | `.venv/bin/python local.py` | Yönetici ve inceleyici ekranlarını yalnızca bu bilgisayarda açar. |

Terminali açık tut. Yönetici için her başlatmada yeni bir parola üretilir. Bu parolayı ve terminal görüntülerini paylaşma. Sunucuyu durdurmak için terminalde Ctrl+C kullan.

## İki ayrı tarayıcı penceresinde deneme

1. [Yerel yönetici](http://127.0.0.1:8070/) ekranını aç. Tarayıcının sorduğu kullanıcı adına `admin`, parola alanına terminalde üretilen değeri gir.
2. **İnceleyiciler → Hesap ekle** ile deneme hesabı oluştur. Bu hesabın geçici parolasını kendi denemen için hazır tut. Geçici parola 24 saat geçerlidir.
3. **Bir hamle önce** taslağını aç. **Videoyu oluştur** ile ilk MP4’ü üret. **İncelemeye gönder**’e bas, deneme hesabını seç ve **İncelemeye aç**’ı kullan.
4. İkinci pencerede [yerel inceleyici](http://127.0.0.1:8071/) ekranını aç. Deneme hesabıyla gir. İlk girişte en az 12 karakterlik kişisel parolanı iki kez yaz. Yalnızca atanan taslağın göründüğünü kontrol et. **Okuyucuyu aç** ile dergiye de erişebilirsin.
5. Videoda **Not bırak**’a dokun. Ekrana bir ok çiz ve “İlk cümleyi bitiremeden ikinci sahneye geçtim” gibi bir gözlem yaz. Görüntüde özel bilgi olmadığını kontrol et ve **Gönder**’e bas.
6. Yönetici penceresinde **Geri bildirim**’i aç. Notun durumunu değiştir, yanıt yaz ve **Yanıtı kaydet**’e bas. İnceleyici penceresinde **Notlarım**’ı yeniden aç ve yanıtı kontrol et.

Yeni bir sürüm kaydettiğinde veya **Onayla**’ya bastığında taslağın inceleme erişimi kapanır. Yeni sürüm için inceleyiciyi tekrar seç. Eski geri bildirimler korunur. Yerel bağlantılar yalnızca kendi bilgisayarında çalışır. **Davet hazırla** kişisel bağlantı üretmek için HTTPS adresi bekler. Yerel örnekte **Hesapsız** mesajını deneyebilirsin.

## Dosyalar ve veriler

| Konum | İçerik |
| --- | --- |
| [studio/app.py](studio/app.py) | FastAPI, yetki kontrolleri, hesaplar, sürümler, inceleme ve SQLite işlemleri |
| [studio/render.py](studio/render.py) | Pillow ile kareler, FFmpeg ile MP4 ve SRT altyazılar |
| [studio/static/](studio/static/) | Web arayüzü, ekran yakalama, çizim araçları ve ekip rehberi |
| [studio/seed.json](studio/seed.json) | İlk kurulumda yüklenen iki örnek |
| `studio/assets/` ve `studio/private/` | Hazırlık sırasında oluşturulan yerel medya ve Okur kopyası |
| `local-data/` | Yerel veritabanı, yüklenen görseller ve oluşturulan dosyalar |
| `tmp/` | Tarayıcı testlerinin ekran görüntüleri |

`prepare.py` internetten dosya indirmez. Kaynağın SHA-256 özeti beklenenden farklıysa veya hedefte başka bir dosya varsa durur. Bu durumda önce indirilen depo sürümünü kontrol et. Okur güncellendiğinde gömülü betiğin içerik güvenliği ilkesiyle uyumunu da test et. İnceleyicilerden gelen HTML’yi okuyucu dosyası olarak kullanma.

Yerel veri klasörlerini, ekran görüntülerini, kimlik bilgilerini ve ortam dosyalarını sürüm kontrolüne ekleme. Gerçek bir kurulumda yönetici hizmetine özel erişim gerekir. İnceleyici portalı kişisel hesap kullanır. Otomatik sosyal medya paylaşımı ve bildirim gönderimi yoktur.

## Doğrulama

Başlamadan önce `local.py` çalışıyorsa durdur. Testler geçici veritabanları kullanır. Kurulumun ilk üç adımından sonra aynı dizinde ilerle.

| Komut | Kontrol |
| --- | --- |
| `.venv/bin/python -m pip install -r requirements-test.txt` | Uygulama ve test bağımlılıklarını kurar. |
| `.venv/bin/python -m playwright install chromium` | Tarayıcı testleri için Chromium’u kurar. |
| `.venv/bin/python -m unittest discover -s tests -v` | Yetkiler, parola yenileme, notlar, sürümler ve medya çıktıları |
| `.venv/bin/python tests/test_capture.py` | Mobil kapak, yazı, oyun listesi ve tahta görüntülerini tarayıcı çıktısıyla karşılaştırır. |
| `.venv/bin/python tests/flow.py` | İlk giriş, atama, not, yanıt ve video oluşturma adımlarını iki rolle dener. |

Sisteminde Chromium zaten kuruluysa tarayıcı testlerine `CHROMIUM_PATH` ortam değişkeniyle çalıştırılabilir dosyanın tam yolunu verebilirsin. `flow.py` için 8070 ve 8071 numaralı yerel portlar boş olmalı.

## Kaynaklar

- [Satranç Okur 0.8.0](../web-export/Satranc-Okur-Web.html) ve [Okur bildirimleri](../reader/web/src/notices.txt).
- [Amsterdam arşiv fotoğrafı](../reader/web/public/images/jan-timman-amsterdam-1978-a.jpg) · Koen Suyk, 1978, Anefo / Hollanda Ulusal Arşivi, Wikimedia Commons, CC0 1.0.
- [Satranç Okur müziği](../media/reel/score/full.flac) ve [medya kayıtları](../media/). Yeniden yayımlamadan önce her içeriğin kullanım koşullarını kontrol et.
- [html2canvas 1.4.1](studio/html2canvas-LICENSE.txt) · Niklas von Hertzen, MIT.
