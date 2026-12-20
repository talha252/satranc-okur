# Oyun arşivi

**Dergiyi okumak için bu klasörü kurmanıza gerek yok.** [Satranç Okur’u açmak veya yüklemek için ana sayfaya dönün.](../README.md)

Kendi bilgisayarında satranç oyunları aramak isteyen geliştiriciler bu araçlarla bir SQLite veritabanı oluşturabilir. Web arayüzü, oyunları tahtada oynatır ve hamleleri PGN dosyası olarak kaydeder. Arşiv araçları Satranç Okur’dan ayrı çalışır. Depoda gerçek oyun veritabanı yoktur.

![İki kaynaklı örnek arşivde arama ekranı ve bir partinin hamleleri](preview.png)

## Kurulum yapmadan bir konum deneyin

[Sayı 01 koleksiyonunda](../docs/issue-01/README.md) **Hisarlar.html** dosyasını indirin. **7.Qf5+** sonrasında siyahın yanıtlarını karşılaştırın. [Açıklamalar ve testler](hisarlar/README.md) 44 konumda 749 yasal seçeneği kapsıyor. Bu örnek, bir beraberlik konumunun hisar sayılıp sayılmayacağını incelemek için başlangıç noktası. Arşivde otomatik hisar araması henüz yok.

## Önce küçük bir deneme yapın

Aşağıdaki adımları Linux’ta `database` klasöründe uygulayın. Python 3.11 veya üzeri, C++17 derleyicisi ve FTS5 destekli SQLite geliştirme dosyaları gerekir. Ubuntu’da SQLite paketinin adı `libsqlite3-dev`.

1. `g++ -std=c++17 -O2 indexer.cpp -lsqlite3 -o indexer` komutu oyunları dizine ekleyen aracı derler.
2. `python3 -B -m unittest -v test_extend test_api` geçici örneklerle içe aktarma, arama ve dışa aktarma işlemlerini sınar. İnternet veya oyun arşivi gerekmez. Derleme başarılıysa `test_append` dahil 10 test çalışır.
3. Node.js kuruluysa `node --check static/app.js` ve `node --check static/game.js` komutları tarayıcı kodunun sözdizimini denetler.

## Kendi arşivinizi oluşturun

**Bu adım büyük dosyalar indirir.** Çıktı diskinizde en az 8 GiB boş alan ve ham arşivler için ek yer ayırın. Bilgisayarınızda bu araçlarla önceden oluşturduğunuz uyumlu bir veritabanı varsa doğrudan [tarayıcıda açma](#yerel-kullanım) adımına geçin.

1. `python3 -B rebuild.py data/raw data/games.db` iki temel koleksiyonu indirir, dosya özetlerini doğrular ve yeni bir veritabanı oluşturur. Arşivleri açmak için `unzip` ve `zstd` gerekir. `data/` klasörü Git dışında kalır.
2. İsteğe bağlı [2008–2019 ek koleksiyonları](EXTEND.md) yeni bir dosyaya eklenir. Eski dosyadaki oyun kimlikleri korunur.
3. [Kaynak ve lisans bilgilerini](#kaynaklar) inceleyin. Her koleksiyon ayrı koşullarla sunulur.

[İçe aktarma aracı](rebuild.py) tarihî oyunlar için [all.pgn.zip](https://ndownloader.figshare.com/files/6971717) dosyasını, yayın oyunları için ise Kasım 2026 dahil 83 aylık Lichess arşivini bekler. Otomatik indirme başarısız olursa tarihî ZIP dosyasını `data/raw/` içine koyabilirsiniz. İndirme aracı tarihî dosyanın yayıncı tarafından verilen MD5 özetini, aylık dosyaların ise SHA-256 özetlerini karşılaştırır.

Çıktı adı daha önce kullanılmamış olmalı. Araç kayıt sayılarını ve SQLite bütünlüğünü doğruladıktan sonra geçici dosyayı yeniden adlandırır. Yarım kalmış bir `.partial` dosyasıyla sunucuyu başlatmayın. Yeniden denemek için yeni bir çıktı adı seçin.

## Yerel kullanım

Python ortamınıza Uvicorn kurun. `python3 -m uvicorn app:app --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers --lifespan off --ws none` komutu arşivi yalnızca kendi bilgisayarınızda açar. Tarayıcıda [yerel arşive gidin](http://127.0.0.1:8000/). Varsayılan dosya `data/games.db`. Başka bir dosya için `OKUR_DB` ortam değişkenini o dosyanın yoluna ayarlayın.

**Oyuncu** alanına *Karpov*, **Rakip** alanına *Timman*, **Yıl** alanına *1993* yazıp **Oyun ara** düğmesine basın. Bir sonucu açarak ok tuşlarıyla hamleleri takip edin. **PGN** tek oyunu, **Sayfayı indir · PGN** listedeki sonuçları kaydeder. Konum bağlantısı aynı arşive erişim gerektirir.

Sunucu veritabanını salt okunur açar. Çalışırken dosyayı değiştirmeyin. Ağ üzerinden erişim için kimlik doğrulama içermez. [İsteğe bağlı systemd örneği](okurdb.service) ayrı bir hizmet hesabı ve yerel dosya yolları kullanır. Kullanmadan önce yolları kendi kurulumunuza göre ayarlayın.

## API

İsteklerde `GET` veya `HEAD` kullanın. PGN dışındaki yanıtlar UTF-8 JSON biçimindedir.

| Adres | İçerik |
| --- | --- |
| `/api/v1/` | Desteklenen yollar ve filtreler |
| `/api/v1/stats` veya `/healthz` | Kayıt sayısı, kaynaklar ve sürüm bilgisi |
| `/api/v1/search?player=Karpov&opponent=Timman&year=1993` | Oyun özetleri ve sayfalama alanları |
| `/api/v1/games/1` | Birinci oyunun hamleleri, kaynağı ve lisansı |
| `/api/v1/games/1.pgn` | Tek oyun için PGN indirme |
| `/api/v1/export.pgn?player=Timman&year=1982&limit=24` | En fazla 24 oyun içeren PGN |

- En az bir filtre girin. `player` ve `opponent` her iki rengi de tarar. `white` ve `black` renk belirtir.
- `event` turnuva ve yer adında arar. `year` dört basamaklı bir yıl, `eco` ise A00 ile E99 arasında bir açılış kodudur. Birden fazla sözcüğün her biri tam olarak eşleşmelidir.
- `limit` 1–100 arasında olabilir. Varsayılan değer 16’dır. `offset` 0’dan başlar ve en çok 50.000 olabilir. `more` doğruysa sonraki sayfa için `offset` değerine `limit` ekleyin.
- Sonuç bulunmazsa arama boş bir liste döndürür. Boş bir PGN isteği 404, geçersiz filtre 400, çok sık istek 429 döndürür. 503 görürseniz veritabanı yolunu kontrol edin veya aramayı daraltın.
- Ek koleksiyon yüklendiğinde `parent` önceki `updated` zamanını, `first_new` ise ilk yeni kimliği belirtir. Eski istemciler için `Satranc-Okur` kullanıcı aracısı temel iki koleksiyonla sınırlı kalır. Bu uyumluluk kuralı erişim izni vermez.

## Kaynaklar

| Koleksiyon | Kaynak | Lisans |
| --- | --- | --- |
| Tarihî oyunlar | [Ana Schaigorodsky, Chess Database (2016)](https://doi.org/10.6084/m9.figshare.4276523) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Turnuva yayınları | [© Lichess](https://database.lichess.org/#broadcasts) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Gaby B | [Based on Gaby © Yosha Iglesias, gaby.tribychess.org](https://gaby.tribychess.org/) | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
| Gaby A şampiyona seçkisi | [Based on Gaby © Yosha Iglesias, gaby.tribychess.org · Lichess](https://gaby.tribychess.org/methods/) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

Dizinleyici standart başlangıç konumundan oynanmış ve sonucu belirlenmiş oyunların ana hamlelerini saklar. Başlıkları düzenler, açıklamaları ve yan varyantları çıkarır. Bir oyunun farklı kayıtları veya eksik tarih bilgileri olabilir. PGN paylaşırken `Source`, `SourceURL`, `License`, `Changes` ve varsa `OriginalSource` alanlarını koruyun. Gaby B yalnızca ticari olmayan kullanım içindir.

Bu klasördeki özgün kod [MIT](LICENSE), chess.js [BSD-2-Clause](static/vendor/LICENSE.txt), Colin M. L. Burnett’ın [taş görselleri](static/pieces/CREDITS.txt) ise CC BY-SA 3.0 lisanslıdır.

## Okur ve Studio ile ilişkisi

Herkese açık Okur’da bu sayıya ekli 57 oyun çevrimdışı aranabilir. Daha geniş arşiv ayrı bir hizmet olarak çalışır. Arşiv verileri bu depoda dağıtılmaz. Studio hesabı arşiv erişimi sağlamaz.

**20 Aralık 2026 denemesi.** Ayrı arşivde Karpov ile Timman’ın 1993 oyunlarını iki kayıtla sınırlayarak aradık. İki oyun döndü. PGN çıktısında her iki oyunun kaynak ve lisans bilgilerini kontrol ettik. Bu sonuç, tüm kayıtların benzersiz olduğunu veya yeniden dağıtılabileceğini göstermez.

[Hisarlar örneği](hisarlar/README.md) özel bir başlangıç konumu ve belirsiz sonuç (`*`) kullanır. Standart başlangıç ve kesin sonuç isteyen dizinleyiciyi sınamak için koleksiyondan tamamlanmış bir oyun seçin. Hisarlar’ı doğrudan çalışma sayfasında veya FEN destekli bir PGN görüntüleyicisinde açın.

[Çalışma planında](../ROADMAP.md#oyun-arşivinden-hisar-adaylarına) ekip için sınırlı bir seçki, konum araması ve Okur’daki yazıyla güvenilir eşleştirme adımları var.

[2008–2019 kapsamını genişletme](EXTEND.md) · [Okur kılavuzu](../reader/README.md)
