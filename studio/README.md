# Satranç Studio 0.2.0

**Davetle mi geldin?** Sana gelen bağlantıyı tarayıcıda aç. Kendi hesabınla giriş yap. Bir sayfa veya video seç, **Not bırak** ile bir cümle yaz ve **Gönder**’e dokun. Yanıt için telefonda **Gelenler**, bilgisayarda **Bildirimler** bölümüne bak. İnceleyici olarak bu sayfadaki kurulumu atlayabilirsin.

[Ekip için başlangıç](../docs/PROJE.md) · [İlk notum](../EKIP.md) · [Telefon kontrol listesi](../docs/DENEME.md) · [Roller ve görevler](../docs/EDITOR.md) · [Gizlilik](../PRIVACY.md) · [Yedekleme ve kurtarma](RECOVERY.md)

## Bilgisayarında dene

Bu dizin Studio’nun yerel geliştirme sürümünü içerir. İki örnek çalışma hazır gelir. **Bir hamle önce** dokuz saniyelik bir video taslağı, **Fotoğrafa bak** ise bir Instagram kartıdır. Yerel veritabanı ilk açılışta oluşturulur. Canlı hesaplar, geri bildirimler ve editörlerin çalışma dosyaları bu kopyada yer almaz.

Tüm depoyu indir. Terminalde bu README’nin bulunduğu `studio/` dizinini aç. Linux üzerinde Python 3.12, sanal ortam desteği, FFmpeg (libx264 ve AAC), ffprobe ve DejaVu yazı tiplerini kullan. Görsel üretici yazı tiplerini `/usr/share/fonts/truetype/dejavu/` altında arar.

| Sıra | Komut | İşlev |
| --- | --- | --- |
| 1 | `python3 -m venv .venv` | Projeye özel Python ortamı oluşturur. |
| 2 | `.venv/bin/python -m pip install -r requirements.txt` | Web sunucusu ve görsel işleme paketlerini kurar. |
| 3 | `.venv/bin/python prepare.py` | Depodaki Okur 0.9.1, fotoğraf ve müzik dosyalarını doğrular ve yerel kopyalarını hazırlar. |
| 4 | `.venv/bin/python local.py` | Yönetici ve davetli ekip ekranlarını yalnızca bu bilgisayarda açar. |

Terminali açık tut. Yönetici için her başlatmada yeni bir parola üretilir. Bu parolayı ve terminal görüntülerini paylaşma. Sunucuyu durdurmak için terminalde Ctrl+C kullan.

## İki ayrı tarayıcı penceresinde deneme

1. [Yerel yönetici](http://127.0.0.1:8070/) ekranını aç. Tarayıcının sorduğu kullanıcı adına `admin`, parola alanına terminalde üretilen değeri gir.
2. **Ekip → Hesap ekle** ile inceleyici rolünde deneme hesabı oluştur. Bu hesabın geçici parolasını kendi denemen için hazır tut. Geçici parola 24 saat geçerlidir.
3. **Bir hamle önce** taslağını aç. **Videoyu oluştur** ile ilk MP4’ü üret. **İncelemeye gönder**’e bas, deneme hesabını seç ve **İncelemeye aç**’ı kullan.
4. İkinci pencerede [yerel ekip girişi](http://127.0.0.1:8071/) ekranını aç. Deneme hesabıyla gir. İlk girişte en az 12 karakterlik kişisel parolanı iki kez yaz. Yalnızca atanan taslağın göründüğünü kontrol et. **İlk adımlar ve yardım** içinde alıştırmayı tamamla ve “görev” sözcüğünü ara. Alıştırma, gerçek bir not oluşturmaz.
5. Videoda **Not bırak**’a dokun. Ekrana bir ok çiz ve “İlk cümleyi bitiremeden ikinci sahneye geçtim” gibi bir gözlem yaz. Görüntüde özel bilgi olmadığını kontrol et ve **Gönder**’e bas.
6. Yönetici penceresinde **Geri bildirim**’i aç. Notun durumunu değiştir, yanıt yaz ve **Yanıtı kaydet**’e bas. İnceleyici penceresinde **Bildirimler**’i aç. Yanıtı bul, **Yanıtla** ile `@admin` etiketini kullan ve yorumu gönder. Yönetici penceresinden konuşmayı kontrol et.
7. **Görevler → Yeni görev** ile videonun kontrolünü inceleyiciye ver. Bir tarih seç. İnceleyici penceresinde kartı **Devam ediyor**, ardından **Tamamlandı** sütununa taşı. Ana sayfadaki açık görev sayısını ve **Son hareketler** bölümünü kontrol et.
8. Deneme hesabının rolünü **Ekip → Rolü değiştir** ile katkıcı yap. Yeniden girişten sonra atanan içeriği düzenle ve diğer örneğe erişimin olmadığını doğrula. Editör rolünü denediğinde her iki içeriği ve tüm notları görebilmelisin. Hesap ve erişim yönetimi özel yönetici penceresinde kalır.

Yeni bir sürüm kaydettiğinde veya **Onayla**’ya bastığında inceleyici erişimi kapanır. Atanmış katkıcılar çalışmaya devam eder. Yeni sürüm için yönetici inceleyicileri tekrar seçer. Eski geri bildirimler korunur. Yerel bağlantılar yalnızca kendi bilgisayarında çalışır. **Davet hazırla** kişisel bağlantı üretmek için HTTPS adresi bekler. Yerel örnekte **Hesapsız** mesajını deneyebilirsin.

## Dosyalar ve veriler

| Konum | İçerik |
| --- | --- |
| [studio/app.py](studio/app.py) | FastAPI, yetki kontrolleri, hesaplar, sürümler, inceleme ve SQLite işlemleri |
| [studio/collaboration.py](studio/collaboration.py) | Bir nota bağlı yorumlar, etiketler, bildirimler, görevler ve işlem geçmişi |
| [studio/backup.py](studio/backup.py) | Özel yedek oluşturma, doğrulama ve ayrı dizine geri yükleme |
| [studio/render.py](studio/render.py) | Pillow ile kareler, FFmpeg ile MP4 ve SRT altyazılar |
| [studio/static/](studio/static/) | Web arayüzü, ekran yakalama, çizim araçları ve ekip rehberi |
| [studio/seed.json](studio/seed.json) | İlk kurulumda yüklenen iki örnek |
| `studio/assets/` ve `studio/private/` | Hazırlık sırasında oluşturulan yerel medya ve Okur kopyası |
| `local-data/` | Yerel veritabanı, yüklenen görseller ve oluşturulan dosyalar |
| `tmp/` | Tarayıcı testlerinin ekran görüntüleri |

`prepare.py` internetten dosya indirmez. Kaynağın SHA-256 özeti beklenenden farklıysa veya hedefte başka bir dosya varsa durur. Bu durumda önce indirilen depo sürümünü kontrol et. Okur güncellendiğinde gömülü betiğin içerik güvenliği ilkesiyle uyumunu da test et. İnceleyicilerden gelen HTML’yi okuyucu dosyası olarak kullanma.

Yerel veri klasörlerini, yedekleri, ekran görüntülerini, kimlik bilgilerini ve ortam dosyalarını sürüm kontrolüne ekleme. Gerçek bir kurulumda yönetici hizmetine özel erişim gerekir. Ekip portalı kişisel hesap kullanır. Bildirimler Studio içinde görünür. Davetleri ve sosyal medya gönderilerini yetkili kişi kendisi iletir.

## Okur 0.9.1 ile inceleme

**Okuyucuyu aç** ile kapağa gel. Sağa kaydırınca **İçindekiler** soldan açılır. Sola kaydırarak paneli kapat ve kapakta **Oku**’ya dokun. Yazıda sola kaydırınca **Diğer yazılar** sağdan açılır. Sağa kaydırarak kapat. Alttaki oklarla yazı değiştir. Ortadaki sayıya dokunarak içindekilere dön. Bir panel açıkken veya yazıyı okurken **Not bırak** ile görüntü al. Notun başlığını ve çizimini gönderirken kontrol et. **Ayarlar → Kısa rehber** hareketleri gösterir. Sayfa çevirmek için **Dergi** modunu seç.

Yerel kurulumunu yenilerken önce çalışan Studio’yu durdur. Eski `studio/private/reader.html` dosyasını depo dışına yedekle ve hedef dizinden taşı. Yeni sürümün `prepare.py` komutunu yeniden çalıştır. Okur dosyası, sunucunun içerik güvenliği ilkesi ve Studio arayüzü aynı sürümden gelmeli. Sonra aşağıdaki görüntü ve not testlerini çalıştır. Önceki notların sürüm bilgisi korunur.

## 0.1.1’den geçiş

1. Çalışan sürümü, özel dosyaları ve hizmet ayarlarını koru. [Yedekleme ve kurtarma](RECOVERY.md) adımlarını izle. Geçiş öncesi yedeği günlük döngünün dışında tut. Önce ayrı bir dizine geri yükleyerek doğrula.
2. İki hizmeti de durdur. Yeni uygulama ve statik dosyaları aynı sürümden yükle. Mevcut veriyi, dergi dosyasını ve özel örnekleri koru. Yerel deneme örneklerini canlı ortama taşımadan devam et.
3. Önce yönetici hizmetini başlat. Veritabanı açılırken roller, yorumlar, görevler, bildirimler ve işlem geçmişi eklenir. Önceki hesaplar inceleyici olarak devam eder. Mevcut notlar ve görüntüler korunur. Eski sürüm yanıt zamanını ayrı saklamadığı için önceki yanıtlar konuşmaya **Eski yanıt** olarak tarihsiz aktarılır.
4. Hesap ve proje sayılarını, atamaları ve varsa eski bir konuşmayı kontrol et. Ekip hizmetini başlat. İlk bildirimleri ve işlem kayıtlarını yeni işlemlerle doğrula. Eski işlemler için toplu bildirim üretilmez.
5. Zamanlayıcıyı ve ayrı dizine kurtarma denemesini [sunucu rehberine](RECOVERY.md) göre doğrula. Varsayılan yedekler aynı sunucudadır. Ayrı bir konuma otomatik kopyalama yapılmaz. Yerel `local.py` komutu sunucuya hizmet veya zamanlayıcı kurmaz.

Geri dönüş gerekirse iki hizmeti durdur. Yeni sürümde oluşan verileri ayrıca koru. Eski uygulamaya, **geçiş öncesi uyumlu yedeğiyle birlikte** dön. Yedek anından sonraki değişiklikleri tekrar uygulamak gerekebilir.

## Doğrulama

Başlamadan önce `local.py` çalışıyorsa durdur. Testler geçici veritabanları kullanır. Kurulumun ilk üç adımından sonra aynı dizinde ilerle.

| Komut | Kontrol |
| --- | --- |
| `.venv/bin/python -m pip install -r requirements-test.txt` | Uygulama ve test bağımlılıklarını kurar. |
| `.venv/bin/python -m playwright install chromium` | Tarayıcı testleri için Chromium’u kurar. |
| `.venv/bin/python -m unittest discover -s tests -v` | Önceki sürümden geçiş, rol ve erişim sınırları, yorumlar, görevler, bildirimler, parola yenileme, medya çıktıları ve yedekten dönüş |
| `.venv/bin/python tests/test_capture.py` | Mobil kapak, kaydırılan yazı, yan paneller, oyun listesi ve tahta görüntülerini tarayıcı çıktısıyla karşılaştırır. |
| `.venv/bin/python tests/flow.py` | İlk giriş, atama, not, yanıt ve video oluşturma adımlarını iki rolle dener. |
| `.venv/bin/python tests/workspace_flow.py` | Yönetici, editör, katkıcı ve inceleyici ekranlarını tarayıcıda dener. |

Sisteminde Chromium zaten kuruluysa tarayıcı testlerine `CHROMIUM_PATH` ortam değişkeniyle çalıştırılabilir dosyanın tam yolunu verebilirsin. `flow.py` için 8070 ve 8071 numaralı yerel portlar boş olmalı.

## Kaynaklar

- [Satranç Okur 0.9.1](../web-export/Satranc-Okur-Web.html) ve [Okur bildirimleri](../reader/web/src/notices.txt).
- [Amsterdam arşiv fotoğrafı](../reader/web/public/images/jan-timman-amsterdam-1978-a.jpg) · Koen Suyk, 1978, Anefo / Hollanda Ulusal Arşivi, Wikimedia Commons, CC0 1.0.
- [Satranç Okur müziği](../media/reel/score/full.flac) ve [medya kayıtları](../media/). Yeniden yayımlamadan önce her içeriğin kullanım koşullarını kontrol et.
- [html2canvas 1.4.1](studio/html2canvas-LICENSE.txt) · Niklas von Hertzen, MIT.
