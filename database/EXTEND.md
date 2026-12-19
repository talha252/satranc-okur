# Arşive 2008–2019 oyunlarını eklemek

[Temel arşivi oluşturduktan](README.md#kendi-arşivinizi-oluşturun) sonra bu isteğe bağlı adımla üçüncü ve dördüncü koleksiyonu ekleyebilirsiniz. [extend.py](extend.py) eski veritabanının bir kopyasında çalışır. Eksik bir veritabanını uygulamanıza bağlamaz ve asıl dosyanın üzerine yazmaz.

## Hazırlık

[Derleme ve testleri](README.md#önce-küçük-bir-deneme-yapın) tamamlayın. `test_append` örnek oyunlarla çalışır. Tam aktarım için aşağıdaki iki ZIP dosyasını ve Scid biçiminden PGN üreten dönüştürücüyü ayrıca edinmeniz gerekir. Dosyaları `database/data/` altında saklayabilirsiniz.

Araç 12 Kasım 2026 tarihli Gaby dosyalarını bekler. Yayıncı dosyaları yenilerse SHA-256 özetleri değişebilir. İki ZIP dosyasının özetini araç otomatik doğrular. Dönüştürücünün sıkıştırılmış arşivini açmadan önce `sha256sum` ile kontrol edin.

| Girdi | SHA-256 |
| --- | --- |
| [Gaby B · gaby_autres.zip](https://gaby.tribychess.org/gaby_autres.zip) | `31cd20b917e0c73949766bc5f5b16dadc5ecb94101f17ea87fd00387caa7dd97` |
| [Gaby A · gaby_lichess.zip](https://gaby.tribychess.org/gaby_lichess.zip) | `b9c4c0a3fe902b9f67e96ed3bc98ff3e548d048932fe22f37a6e9c6fea5a62ce` |
| [scidtopgn 0.2.0 · Linux x86-64 GNU](https://github.com/intermezzo-chess/scidtopgn/releases/download/v0.2.0/scidtopgn-v0.2.0-x86_64-unknown-linux-gnu.tar.gz) | `d3e0822a7d546e125e145d93f7f44c8eee7b34a92bddc4b22211025015fc9d5c` |

Diğer platformlar için [dönüştürücü sürümlerine](https://github.com/intermezzo-chess/scidtopgn/releases/tag/v0.2.0) bakın. Yeni veritabanı, açılan arşivler ve geçici SQLite dosyaları için yeterli disk alanı gerekir. Çıktı dizini sabit bağlantıları desteklemelidir.

## İçe aktarma

1. Arşiv sunucusunu kapatın. İki kaynaklı temel dosya `data/games.db` olmalı. Daha önce genişletilmiş bir veritabanıyla başlamayın.
2. Aşağıdaki komutu `database` klasöründe çalıştırın. Son parametreyi dönüştürücünün gerçek konumuna göre değiştirin.

```text
python3 -B extend.py data/games.db data/gaby_autres.zip data/expanded.db --lichess-part data/gaby_lichess.zip --indexer ./indexer --scidtopgn data/scidtopgn
```

İlk üç parametre sırasıyla temel arşiv, Gaby B dosyası ve yeni çıktı dosyasıdır. `--lichess-part` Gaby A şampiyona seçkisini ekler. Yalnızca Gaby B için bu seçeneği ve onu izleyen dosya adını çıkarın. `--indexer` yerel dizinleyiciyi, `--scidtopgn` dönüştürücüyü seçer.

## Sonucu kontrol edin

Araç yalnızca beklenen `.si4`, `.sg4` ve `.sn4` dosyalarını çıkarır. Kaynak künyelerini, yıl aralığını, eski kimlikleri ve SQLite bütünlüğünü doğruladıktan sonra yeni dosyayı salt okunur olarak kaydeder.

- **Gaby B** için 4.185.906 aday kaydı denetler. Beyaz ve siyah oyuncular, tarih, hamleler ve sonuç aynıysa yinelenen kaydı atlar. Farklı yazımlarla kaydedilen bir oyun birden çok kez görünebilir.
- **Gaby A** için yalnızca kaynağı Lichess olan ve etkinlik adında “World Championship” geçen 120 oyunu ekler. Geriye kalan 283 kaydı atlar.
- Başarılı aktarımın ardından `OKUR_DB` değerini `data/expanded.db` olarak ayarlayıp [yerel arşivi açın](README.md#yerel-kullanım). `/api/v1/stats` yanıtındaki `parent` değeri temel arşivin `updated` değeriyle aynı olmalıdır. Gaby A dahilse Carlsen ve Anand için 2013 tarihli Chennai oyunlarını aratın. PGN içindeki kaynak bilgilerini kontrol edin.
- Bir dosya özeti veya kayıt sayısı uyuşmazsa kullandığınız sürümleri gözden geçirin. Yeni denemede daha önce kullanılmamış bir çıktı adı seçin. `-wal`, `-shm` veya `-journal` dosyaları varsa önce veritabanını kullanan işlemleri denetleyin.

## Kaynaklar

**Gaby B** · Based on Gaby © Yosha Iglesias, gaby.tribychess.org · [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Bu koleksiyonda Michael Jansen’ın Lumbra’s Gigabase ve Wojciech Bartelski’nin [OlimpBase](https://www.olimpbase.org/utils/copyright.html) kaynakları da yer alır.

**Gaby A** · Based on Gaby © Yosha Iglesias, gaby.tribychess.org · Lichess · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

[Derleme yöntemleri](https://gaby.tribychess.org/methods/) ve [temel kaynakların lisansları](README.md#kaynaklar) her koleksiyonun kapsamını açıklar. PGN dosyalarında kaynağı, lisansı, değişiklik açıklamasını ve `OriginalSource` alanını koruyun.

## Devir kaydı

Denemenin tarihini, hangi koleksiyonu kullandığınızı, eklenen oyun sayısını ve doğrulama sonucunu yerel kayıtlarınıza ekleyin. Ham arşivi veya veritabanını kod deposuna eklemeyin. Kaynak ve lisans bilgilerini her aktarımda koruyun. [Yerel arşiv kılavuzu](README.md) · [Proje durumu](../ROADMAP.md)
