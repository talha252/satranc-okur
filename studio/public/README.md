# Herkese açık Video Studio

[Video Studio’yu aç](https://video-satranc.021c3e6c.nip.io/) · [İlk videom](../../docs/VIDEO.md) · [Gizlilik](../../PRIVACY.md)

Bu sürümde giriş ekranı yok. Şablon ve düzenleyici herkese açık. **Kaydet** bu tarayıcıda bir taslak oluşturur. **MP4 oluştur** için hangi verilerin gönderileceğini okuyup onayla. Yayıma hazırlanan dosyalar, ekip hesapları ve inceleme notları ayrı sistemde kalır.

## Geliştirici için yerel deneme

Depoyu indirdikten sonra [Studio kurulumunu](../README.md#bilgisayarında-dene) tamamla. Komutları depo içindeki `studio` dizininde çalıştır.

1. `.venv/bin/python prepare.py` yayınlanmış medya ve yazı tiplerini doğrular.
2. `.venv/bin/python -m unittest discover -s tests -p 'test_public_export.py'` kuyruk, boyut, geçici dosyalar ve indirme denetimlerini sınar.
3. `.venv/bin/python tests/public_flow.py` geçici bir yerel web sunucusu açar. İki ayrı tarayıcıda taslak ayrımını ve onaydan sonra bir saniyelik MP4 indirmeyi dener. Chromium için gerekirse hem `CHROMIUM_PATH` hem `STUDIO_CHROMIUM` ayarlanır.
4. `.venv/bin/python public/build.py /tmp/video-studio-build` yalnızca seçilmiş dosyaları yeni bir dizine kopyalar. Çıktı dizini daha önce oluşturulmamış olmalı.

## Yayın düzeni

Yalnızca `web/` klasörü statik dosya sunucusunun kökü olabilir. `worker/` içinde `export_api:app` tek bir Uvicorn çalışanıyla başlar. Bu hizmete ekip verilerine erişemeyen ayrı bir sistem kullanıcısı ver. Dosya yazma erişimini geçici iş diziniyle sınırla. Dış ağ bağlantılarını kapat ve işlemci, bellek ve dosya boyutuna sınır koy.

| Ayar | Anlamı |
| --- | --- |
| `VIDEO_ORIGIN` | Sondaki eğik çizgi olmadan HTTPS adresi |
| `VIDEO_ASSETS` | `worker/assets` dizininin tam yolu |
| `VIDEO_SPOOL` | Sadece bu hizmetin eriştiği 0700 izinli geçici dizin |
| `PLAYWRIGHT_BROWSERS_PATH` | Chromium kurulumunun bulunduğu dizin |

HTTPS sunucusu sadece `POST /export/new`, `POST /export/status` ve `POST /export/file` isteklerini çalışana iletir. Sunucu, gelen `X-Video-IP` alanını bağlantının kaynak adresiyle değiştirir ve istek gövdesini 32 MiB ile sınırlar. İstek ve yanıt gövdelerini günlüklere yazma. İş makbuzu sadece bu sekmede kullanılır. Dosya bağlantıları dizinde listelenmez.

Bir iş yürütülür, en fazla iki iş sıraya alınır. Aynı IP adresinden bir saatte dört iş kabul edilir. Hazır dosyalar 15 dakika sonra silinir. Hizmeti yeniden başlatınca önceki işlere erişim sona erer. Önce kuyruğun boşaldığını kontrol et.
