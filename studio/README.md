# Satranç Studio 0.3.0

**Hesapsız video düzenleme** · [Video Studio’yu aç](https://video-satranc.021c3e6c.nip.io/) veya [açık sürümün kurulumunu](public/README.md) incele. Bu sürümde MP4 için editör rolü gerekmez. Aşağıdaki hesap ve rol bilgileri ekip çalışma alanı içindir.

**Özel ekip alanındaki ilk videon için** [bir sahneyi adım adım düzenle](../docs/VIDEO.md). Kişisel hesabınla **Video oluştur** düğmesine dokun. Sayı 01’in bir kopyası açılır. **Boş başla** seçeneğiyle tek sahneden de başlayabilirsin. Kurulum adımları kendi bilgisayarında Studio çalıştıracak geliştiriciler içindir.

**Davetle mi geldin?** Sana gelen bağlantıyı tarayıcıda aç. Kendi hesabınla giriş yap. Bir sayfa veya video seç, **Not bırak** ile bir cümle yaz ve **Gönder**’e dokun. Yanıt için telefonda **Gelenler**, bilgisayarda **Bildirimler** bölümüne bak. İnceleyici olarak bu sayfadaki kurulumu atlayabilirsin.

[Ekip için başlangıç](../docs/PROJE.md) · [İlk notum](../EKIP.md) · [Telefon kontrol listesi](../docs/DENEME.md) · [Roller ve görevler](../docs/EDITOR.md) · [Gizlilik](../PRIVACY.md) · [Yedekleme ve kurtarma](RECOVERY.md)

## Bilgisayarında dene

Bu dizin Studio’nun yerel geliştirme sürümünü içerir. İki örnek çalışma hazır gelir. **Bir hamle önce** dokuz saniyelik bir video taslağı, **Fotoğrafa bak** ise bir Instagram kartıdır. Yerel veritabanı ilk açılışta oluşturulur. Canlı hesaplar, geri bildirimler ve editörlerin çalışma dosyaları bu kopyada yer almaz.

Tüm depoyu indir. Terminalde bu README’nin bulunduğu `studio/` dizinini aç. Linux üzerinde Python 3.12, sanal ortam desteği, FFmpeg (libx264 ve AAC), ffprobe ve DejaVu yazı tiplerini kullan. Görsel üretici yazı tiplerini `/usr/share/fonts/truetype/dejavu/` altında arar.

| Sıra | Komut | İşlev |
| --- | --- | --- |
| 1 | `python3 -m venv .venv` | Projeye özel Python ortamı oluşturur. |
| 2 | `.venv/bin/python -m pip install -r requirements.txt` | Web sunucusu, görsel işleme paketleri ve Playwright’ı kurar. |
| 3 | `.venv/bin/python -m playwright install chromium --only-shell` | HTML ve CSS sahnelerini MP4 için işleyen Chromium’u kurar. |
| 4 | `.venv/bin/python prepare.py` | Depodaki Okur 0.9.1 dosyasını ve şablonun medya dosyalarını hazırlar. |
| 5 | `.venv/bin/python local.py` | Yönetici ve davetli ekip ekranlarını yalnızca bu bilgisayarda açar. |

Chromium zaten kuruluysa 3. adımı atlayıp `STUDIO_CHROMIUM` ortam değişkenine çalıştırılabilir dosyanın tam yolunu verebilirsin. Sunucuda dosyaya video oluşturan yönetici hizmetinin kullanıcısı erişebilmelidir. Ekibin telefonuna Playwright veya FFmpeg kurmak gerekmez.

Tam Sayı 01 denemesinde 1.323 kare ve 44,1 saniyelik ses üretildi. Tek dışa aktarma işlemi yaklaşık 1 GiB belleğe ulaştı. Uygulama, Chromium ve FFmpeg için işlem ve bellek sınırlarını birlikte değerlendir. Aynı anda tek video üreten yönetici hizmetini tek çalışanla başlat. İnceleme hizmetinde video işçisi çalışmaz.

Terminali açık tut. Yönetici için her başlatmada yeni bir parola üretilir. Bu parolayı ve terminal görüntülerini paylaşma. Sunucuyu durdurmak için terminalde Ctrl+C kullan.

## İlk MP4 denemesi

1. [Yerel yönetici](http://127.0.0.1:8070/) ekranında kullanıcı adı olarak `admin`, parola olarak terminalde üretilen değeri kullan.
2. **Video oluştur** ile Sayı 01 şablonunu aç. Dokuz başlığı, açılışı ve kapanışı kontrol et. Üçüncü sahne olan **İlk sayı, ilk hamle** başlığına bir saniye ekle.
3. **Oynat** ile yazıyı ve müziği denetle. **Kaydet → MP4 oluştur → MP4 indir** adımlarıyla videoyu al. İndirdiğin dosyanın yaklaşık 45 saniye sürdüğünü, dikey açıldığını ve müziğin duyulduğunu kontrol et.
4. Taslakta başka bir değişiklik kaydet. **Sürümler** bölümünde önceki kaydı bulup **Yeni sürüm olarak kaydet** düğmesini dene. Bir önceki MP4 dosyasının değişmediğini doğrula.

Bir video en çok 25 sahne ve toplam 180 saniye içerebilir. Her sahne 1–30 saniye sürer. Başlık alanı 200 karakterle sınırlıdır.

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
| [issue_template.py](issue_template.py) | Sayı 01’in özgün başlıklarıyla 44,1 saniyelik düzenlenebilir başlangıç projesi |
| [studio/static/video-editor.js](studio/static/video-editor.js) ve [film-review.js](studio/static/film-review.js) | Sahne düzenleme, sürüm seçimi ve MP4 hazır olmadan oynatılabilen inceleme ekranı |
| [studio/static/film.js](studio/static/film.js) ve [film.css](studio/static/film.css) | Tarayıcı ön izlemesi ve MP4 için ortak HTML ve CSS sahneleri |
| [studio/film_export.py](studio/film_export.py) | Chromium ile kareler, FFmpeg ile MP4, kapak ve zaman kodlu SRT altyazılar |
| [studio/render.py](studio/render.py) | Klasik taslaklar için Pillow ve FFmpeg ile görsel ve video üretimi |
| [studio/static/](studio/static/) | Web arayüzü, ekran yakalama, çizim araçları ve ekip rehberi |
| [studio/seed.json](studio/seed.json) | İlk kurulumda yüklenen iki örnek |
| `studio/assets/`, `studio/static/fonts/` ve `studio/private/` | Hazırlık sırasında oluşturulan yerel medya, yazı tipleri, Sayı 01 şablonu ve Okur kopyası |
| `local-data/` | Yerel veritabanı, yüklenen görseller ve oluşturulan dosyalar |
| `tmp/` | Tarayıcı testlerinin ekran görüntüleri |

`prepare.py` Python’un standart kitaplığıyla çalışır. İnternetten dosya indirmez. Şablon için depodaki Okur görsellerini, [Tokatlıyan kartpostalını](../media/palavan/Tokatliyan.jpg) ve [Muğla diyagramını](template/mugla.jpg) kullanır. Her çalıştırmada `studio/private/issue01.json` dosyasını yeniler. Kaydettiğin çalışmalar veritabanında ayrı tutulur.

Kaynak doğrulaması başarısız olursa önce indirilen depo sürümünü kontrol et. Okur güncellendiğinde gömülü betiğin içerik güvenliği ilkesiyle uyumunu da test et. İnceleyicilerden gelen HTML’yi okuyucu dosyası olarak kullanma.

Yerel veri klasörlerini, yedekleri, ekran görüntülerini, kimlik bilgilerini ve ortam dosyalarını sürüm kontrolüne ekleme. Gerçek bir kurulumda yönetici hizmetine özel erişim gerekir. Ekip portalı kişisel hesap kullanır. Bildirimler Studio içinde görünür. Davetleri ve sosyal medya gönderilerini yetkili kişi kendisi iletir.

## Okur 0.9.1 ile inceleme

**Okuyucuyu aç** ile kapağa gel. Sağa kaydırınca **İçindekiler** soldan açılır. Sola kaydırarak paneli kapat ve kapakta **Oku**’ya dokun. Yazıda sola kaydırınca **Diğer yazılar** sağdan açılır. Sağa kaydırarak kapat. Alttaki oklarla yazı değiştir. Ortadaki sayıya dokunarak içindekilere dön. Bir panel açıkken veya yazıyı okurken **Not bırak** ile görüntü al. Notun başlığını ve çizimini gönderirken kontrol et. **Ayarlar → Kısa rehber** hareketleri gösterir. Sayfa çevirmek için **Dergi** modunu seç.

Yerel kurulumunu yenilerken önce çalışan Studio’yu durdur. Eski `studio/private/reader.html` dosyasını depo dışına yedekle ve hedef dizinden taşı. Yeni sürümün `prepare.py` komutunu yeniden çalıştır. Okur dosyası, sunucunun içerik güvenliği ilkesi ve Studio arayüzü aynı sürümden gelmeli. Sonra aşağıdaki görüntü ve not testlerini çalıştır. Önceki notların sürüm bilgisi korunur.

## 0.2.0’dan geçiş

1. [Kurtarma rehberindeki](RECOVERY.md) adımlarla yedek al ve ayrı dizinde doğrula. Geçişten önce devam eden video işlerinin bitmesini bekle.
2. İki hizmeti durdur. Uygulamayı ve statik dosyaları birlikte güncelle. Mevcut çalışma dizinini, özel dosyaları ve hesapları koru. Yeni bağımlılıkları, Chromium’u ve şablon dosyalarını yukarıdaki 2–4. adımlarla hazırla.
3. Yönetici hizmetini, ardından ekip hizmetini başlat. Eski bir taslağın başlığını, sürümünü, notlarını ve atamalarını kontrol et. Sürüm geçmişi güncelleme sırasında elde bulunan kayıttan başlar. Geçmişte üzerine yazılmış kayıtlar oluşturulamaz.
4. Yeni bir deneme taslağında kaydetmeyi, MP4 oluşturmayı ve atanmış bir inceleyicinin not göndermesini sına. Yönetici yeniden incelemeye açana kadar yeni sürümün inceleyiciye görünmediğini doğrula.

## 0.1.1’den geçiş

1. Çalışan sürümü, özel dosyaları ve hizmet ayarlarını koru. [Yedekleme ve kurtarma](RECOVERY.md) adımlarını izle. Geçiş öncesi yedeği günlük döngünün dışında tut. Önce ayrı bir dizine geri yükleyerek doğrula.
2. İki hizmeti de durdur. Yeni uygulama ve statik dosyaları aynı sürümden yükle. Mevcut veriyi, dergi dosyasını ve özel örnekleri koru. Yerel deneme örneklerini canlı ortama taşımadan devam et.
3. Önce yönetici hizmetini başlat. Veritabanı açılırken roller, yorumlar, görevler, bildirimler ve işlem geçmişi eklenir. Önceki hesaplar inceleyici olarak devam eder. Mevcut notlar ve görüntüler korunur. Eski sürüm yanıt zamanını ayrı saklamadığı için önceki yanıtlar konuşmaya **Eski yanıt** olarak tarihsiz aktarılır.
4. Hesap ve proje sayılarını, atamaları ve varsa eski bir konuşmayı kontrol et. Ekip hizmetini başlat. İlk bildirimleri ve işlem kayıtlarını yeni işlemlerle doğrula. Eski işlemler için toplu bildirim üretilmez.
5. Zamanlayıcıyı ve ayrı dizine kurtarma denemesini [sunucu rehberine](RECOVERY.md) göre doğrula. Varsayılan yedekler aynı sunucudadır. Ayrı bir konuma otomatik kopyalama yapılmaz. Yerel `local.py` komutu sunucuya hizmet veya zamanlayıcı kurmaz.

Geri dönüş gerekirse iki hizmeti durdur. Yeni sürümde oluşan verileri ayrıca koru. Eski uygulamaya, **geçiş öncesi uyumlu yedeğiyle birlikte** dön. Yedek anından sonraki değişiklikleri tekrar uygulamak gerekebilir.

## Doğrulama

Başlamadan önce `local.py` çalışıyorsa durdur. Testler geçici veritabanları kullanır. Kurulumun ilk dört adımından sonra aynı dizinde ilerle.

| Komut | Kontrol |
| --- | --- |
| `.venv/bin/python -m pip install -r requirements-test.txt` | Uygulama ve test bağımlılıklarını kurar. |
| `.venv/bin/python -m playwright install chromium` | Tarayıcı testleri için Chromium’u kurar. |
| `.venv/bin/python -m unittest discover -s tests -v` | Önceki sürümden geçiş, rol ve erişim sınırları, sürüm geçmişi, yorumlar, görevler, bildirimler, parola yenileme, medya çıktıları ve yedekten dönüş |
| `.venv/bin/python -m unittest discover -s tests -p 'test_film_*.py' -v` | Yalnızca video ile ilgili API ve dışa aktarma testlerini yineler. |
| `.venv/bin/python tests/test_capture.py` | Mobil kapak, kaydırılan yazı, yan paneller, oyun listesi ve tahta görüntülerini tarayıcı çıktısıyla karşılaştırır. |
| `.venv/bin/python tests/flow.py` | İlk giriş, atama, not, yanıt ve video oluşturma adımlarını iki rolle dener. |
| `.venv/bin/python tests/video_editor_flow.py` | Telefon görünümünde düzenleme ve sürüm geri yükleme, masaüstünde kısa MP4 üretimi ve indirme adımlarını dener. |
| `.venv/bin/python tests/film_review_flow.py` | İnceleyici hesabıyla henüz dışa aktarılmamış videoda oynatma, saniye seçme ve çizimli not gönderme adımlarını sınar. |
| `.venv/bin/python tests/workspace_flow.py` | Yönetici, editör, katkıcı ve inceleyici ekranlarını tarayıcıda dener. |

Sisteminde Chromium zaten kuruluysa tarayıcı testlerine `CHROMIUM_PATH` ortam değişkeniyle çalıştırılabilir dosyanın tam yolunu verebilirsin. `flow.py` için 8070 ve 8071 numaralı yerel portlar boş olmalı.

## Kaynaklar

- [Satranç Okur 0.9.1](../web-export/Satranc-Okur-Web.html) ve [Okur bildirimleri](../reader/web/src/notices.txt).
- [Sayı 01 başlıkları ve yazarları](../media/issue-01/issue.json) ve [ilk tanıtımın künyesi](../media/issue-01/Satranc-vs-Sayi-01-Kunye.txt). Şablonda bir görseli değiştirirsen kaynak ve izin kayıtlarını da güncelle.
- [Muğla diyagramı](template/board.py) · Okan İnci – Ahmad Al-Khatib, 2022, 6... Qe8!? sonrası. Colin M. L. Burnett’ın taşları ölçeklenip konuma dizildi. Taşlar ve diyagram [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- [DM Sans](../reader/web/public/type/OFL-dm-sans.txt) ve [Fraunces](../reader/web/public/type/OFL-fraunces.txt) yazı tipleri · SIL Open Font License.
- [Amsterdam arşiv fotoğrafı](../reader/web/public/images/jan-timman-amsterdam-1978-a.jpg) · Koen Suyk, 1978, Anefo / Hollanda Ulusal Arşivi, Wikimedia Commons, CC0 1.0.
- [Satranç Okur müziği](../media/reel/score/full.flac) ve [medya kayıtları](../media/). Yeniden yayımlamadan önce her içeriğin kullanım koşullarını kontrol et.
- [html2canvas 1.4.1](studio/html2canvas-LICENSE.txt) · Niklas von Hertzen, MIT.
