# Hisarlar · Vezire karşı kale ve piyon

Bu bağımsız oyunsonu çalışması [1. sayı koleksiyonuna](https://github.com/talha252/satranc-okur/releases/tag/issue-01) eşlik eder. Derginin içindekiler listesinde yer almaz.

[Hisarlar.html dosyasını indir](https://github.com/talha252/satranc-okur/releases/download/issue-01/Hisarlar.html) · [Hamleleri PGN olarak indir](https://github.com/talha252/satranc-okur/releases/download/issue-01/Hisarlar-Ornek.pgn)

## İlk deneme

1. İndirdiğiniz HTML dosyasını tarayıcıda açın. Kurulum, hesap veya internet bağlantısı gerekmez.
2. Tahta **7.Qf5+** sonrasında açılır. Siyahın **Ke8** ve **e6** hamlelerine sırayla dokunun. Hangi durumda piyon hem d6 hem f6 karesini koruyor?
3. **Konuma dön** ile denemeyi geri alın. **İleri** ve **Geri** ile örneği izleyin. Tamamını oynatmak için **Konum seç** menüsünden **Başlangıç** seçeneğini, ardından **Oynat** düğmesini seçin.

![7.Qf5+ sonrasında siyahın beş seçeneği](preview.jpg)

## Neyi doğruladık?

Klipte kare adları görünmediği için hamlelerden yola çıkarak siyahların altta olduğunu varsaydık. [PGN kaydı](Hisarlar-Ornek.pgn) bu yoruma dayanıyor. Oyuncular, tarih ve gerçek sonuç bilinmiyor. PGN’deki `*` sonucu açık bırakır.

Bu dizideki 43 yarım hamlenin tümü yasal. Başlangıç dahil 44 adımda, en iyi oyunla beraberlik mümkün. [Syzygy WDL](https://python-chess.readthedocs.io/en/stable/syzygy.html) tablolarıyla her adımda bir sonraki yasal hamlelerin tamamını kontrol ettik. Toplam 749 seçeneğin 473’ü beraberliği koruyor. **7.Qf5+** sonrası **Ke8**, **Kd8** ve **Kc7** beraberliği korurken **e6** ve **Re6** kaybediyor.

Çalışma tek örnekle sınırlı. Bir konumun beraberlik olması, tek başına hisar olduğunu göstermez. [Oyun arşivinde](../README.md) otomatik hisar taraması bu çalışmanın kapsamı dışında.

## Geliştiriciler için doğrulama

Komutları `database/hisarlar` dizininde, ayrı bir Python ortamında çalıştırın.

1. `python -m pip install -r requirements.txt` ile bağımlılıkları kurun.
2. `python -m playwright install chromium` ile test tarayıcısını kurun. Mevcut Chromium’u kullanmak için `CHROMIUM_PATH` ortam değişkenine çalıştırılabilir dosyanın yolunu verebilirsiniz.
3. `python -m unittest -v test_study` ile çevrimdışı oynatmayı, hamleleri, PGN indirmeyi ve dört ekran genişliğini sınayın. Bu testler için Syzygy dosyaları gerekmez.

**Sonuçları yeniden hesaplamak için** yerel bir klasöre `KPvK.rtbw`, `KRvK.rtbw`, `KQvKP.rtbw`, `KQvKR.rtbw`, `KRPvK.rtbw` ve `KRPvKQ.rtbw` dosyalarını koyun. Bu tablolar depoya dahil değildir.

`python study.py --wdl WDL_DIZINI --check` komutunda `WDL_DIZINI` yerine klasörün yolunu yazın. Komut, [şablon](study.template) ve PGN’den ürettiği HTML’yi depodaki dosyayla karşılaştırır. `--check` olmadan çalıştırırsanız `Hisarlar.html` yeniden yazılır. Betik, bu örneğin 44 adımını ve başlangıç alıştırmasını bekler.

Varsayılan [Okur taşları](../../reader/web/public/chesspublica/pieces) Colin M. L. Burnett’in [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.tr) lisanslı çalışmasıdır. Başka bir yerel kopya için `--pieces TAS_DIZINI` ekleyebilirsiniz.
