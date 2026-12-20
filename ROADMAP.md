# Proje durumu ve çalışma planı

**20 Aralık 2026** · [Ekip için başlangıç](docs/PROJE.md) · [Telefonda bir deneme seç](docs/DENEME.md) · [Sürüm notları](CHANGELOG.md) · [Nasıl katkı veririm?](CONTRIBUTING.md)

## Bugün kullanılabilenler

| Alan | Durum | Deneme |
| --- | --- | --- |
| Satranç Okur 0.9.1 | Android ve çevrimdışı HTML, iki yan panel ve yazı geçiş okları | [İlk adımlar](reader/README.md) → kapakta **Kısa rehber** |
| Satranç Studio 0.2.0 | Davetli inceleme, örnekle alıştırma, yorumlar ve uygulama içi bildirimler | [Bir not bırak](EKIP.md) → telefonda **Gelenler** |
| Ekip çalışması | Dört rol, inceleme özeti, görev panosu, sorumlu ve son tarih takibi | [Roller ve görevler](docs/EDITOR.md) |
| Sunucu | İşlem geçmişi, günlük yedekleme ve ayrı dizinde geri yükleme | [Kurtarma rehberi](studio/RECOVERY.md) |
| İçerik üretimi | Reels, Instagram ve X taslakları, MP4, SRT ve görsel çıktıları | [Yayın kontrolü](docs/EDITOR.md) |
| Sayı 01 | Dokuz başlıklı, müzikli ve seslendirmesiz tanıtım ile künye | [Koleksiyon](docs/issue-01/README.md) → videoyu telefonda izle |
| Hisarlar | Tek bir oyunsonunda 44 konum ve 749 yasal seçenek, çevrimdışı tahta ve PGN | [Çalışmayı aç](database/hisarlar/README.md) → **Ke8** ile **e6** hamlelerini karşılaştır |
| Geliştirme | İki örnek içerikle yerel Studio kurulumu | [Bilgisayarda dene](studio/README.md) |
| Oyun arşivi | Ayrı hizmette oyuncu ve yıl araması ile PGN indirme denendi. Okur’da 57 oyun çevrimdışı açılıyor. | [Arşiv rehberi](database/README.md) |
| Dergi sitesi | İncelenebilen değişiklik önerisi | [Site önerisi](website/README.md) |

**Okur’u telefonda dene.** Kapakta sağa kaydır. Soldan gelen **İçindekiler** panelini sola kaydırarak kapat. İlk yazıya geç ve sola kaydır. Sağdan gelen **Diğer yazılar** panelini sağa kaydırarak kapat. Alttaki oklarla yazı değiştir. Ortadaki sayıya dokunarak kitap bölümlerine git. Akış 0.9.0’dan güncellediysen yer imlerini ve temayı kontrol et. Satranç Okur 0.8.0’ın kayıtları ayrı kalır.

**Çalışan akış** · Yönetici bir sürümü incelemeye açar. İnceleyici not bırakır. Editör yanıtlar, düzeltme için görev verir ve sonucu kontrol eder. Yönetici yeni sürümü gerektiğinde yeniden incelemeye açar. Onaydan sonra yetkili kişi sosyal medya paylaşımını kendisi yapar.

## Neyi doğruladık?

- [Okur 0.9.1 sürüm denetimleri](https://github.com/talha252/satranc-okur/actions/runs/50579259362) geçti. Android imzası ve sürüm kodu kontrol edildi. İndirilen iki Okur dosyasının ve dört Sayı 01 dosyasının SHA-256 değerleri [Okur](downloads/SHA256SUMS.txt) ve [Sayı 01](docs/issue-01/SHA256SUMS.txt) listeleriyle eşleşti.
- Studio’daki Okur ile indirilen HTML aynı sürümde. Oturum açmadan inceleme içeriğine erişilemiyor. Örnek verilerle not gönderme, ekran görüntüsü ve görev akışı denendi.
- **Sahada doğrulanacaklar** · Gerçek telefonda Akış güncellemesi, yer imleri ve tema, küçük ekranda son satırın görünmesi ve yeni katılan birinin ilk notuna verilen yanıtı bulabilmesi. [Telefon kontrol listesi](docs/DENEME.md)

## Sıradaki işler

Sıralama öneridir. Tarihler ve sonraki sürüm numaraları kesinleşmedi.

| Öncelik | Sorumluluk | Tamamlandığını nasıl anlarız? |
| --- | --- | --- |
| 1 · İlk gerçek inceleme | İçerik sorumlusu ve inceleyici | Yeni biri telefondan tek not gönderir ve yanıtını bulur. Ardından okuyucuyu ve davetli olduğu her taslağı ayrı ayrı kontrol eder. |
| 2 · Görevden sonuca | Editör ve katkıcı | Bir not için sorumlu ve son tarih belirlenir. İlk düzeltme yeni sürümde yeniden incelenir. İnceleyici sonucu aynı konuşmada doğrular. |
| 3 · Sayı 01 incelemesi | Editör ve medya ekibi | Dokuz başlık, yazarlar ve sıralama dergiyle karşılaştırılır. Telefon ekranında okunabilirlik ve ses düzeyi kontrol edilir. Kaynaklar ve izinler doğrulanır. |
| 4 · Arşivi ekiple deneme | Veri ekibi ve editör | Yetkili bir kullanıcı küçük bir seçkiden bir oyunu arar, yazıyla eşleştirir ve kaynak bilgileriyle indirir. Yetkisiz erişim reddedilir. |
| 5 · Yeni sayıdan tanıtım üretme | Studio ekibi | Yeni bir sayıdan elle kod değiştirmeden, aşağıdaki denetimlerle ikinci bir video ve künye üretilir. |
| 6 · Tarayıcıdan erişim | Okur ekibi | Barındırma kararı verildiğinde iPhone ve Android’de tek bağlantıdan açma, ana ekrana ekleme ve çevrimdışı yeniden açma sınanır. |
| 7 · Dağıtım | Yayın sorumlusu | Editör onayından sonra yetkili kişi paylaşımı gerçekleştirir. Hatalı sürümü geri çekme adımları sınanır. |

### Oyun arşivinden hisar adaylarına

Bugün [arama aracı](database/README.md) ve [Hisarlar örneği](database/hisarlar/README.md) ayrı çalışıyor. Studio hesabı bu arşive erişim vermiyor. İlk ekip denemesi için önerimiz şu adımlardan oluşuyor.

1. Arşivden izinleri uygun küçük bir seçki ayır. Kaynak ve lisans etiketlerini koru. Studio’da bu seçkiyi yalnızca yetkili hesaplara aç. Oyuncu puanına (Elo) göre süzme ekle. Eksik puanları ve yinelenen oyunları raporla.
2. Oyunları yasal hamlelerle yeniden oynat. Oyuncu, hamle dizisi veya konum (FEN) üzerinden oyuna git. Dergiyle belirsiz eşleşmeleri editöre göster. Okur’un çevrimdışı çalışmasını koru.
3. Vezire karşı kale ve piyon bulunan konumları çıkar. Desteklenen konumlarda oyunsonu tablolarıyla kazanma, beraberlik ve kayıp sonuçlarını doğrula. Kapsam dışındakileri açıkça işaretle.
4. Beraberlik tek başına hisarı kanıtlamaz. Savunma düzenini editör incelesin. **7.Qf5+** örneğinde **Ke8** ile **e6** ayrımını göster. Onaylanan örneğin kaynak oyunu ve konumu PGN ile birlikte açılabilsin.

### Yeni sayıdan tanıtıma

İlk videonun [üretim aracı](media/issue-01/README.md) komut satırından çalışıyor. Studio’ya ekleyeceğimiz akışta editör sayıyı seçer ve içerik listesini önizler. Başlıklar, yazarlar ve onaylı kısa alıntılar özgün sırada korunur. Varsayılan sürümde yalnızca müzik kullanılır. Yeni anlatı veya seslendirme eklenmez.

Eksik başlık, taşan metin veya künyesiz görsel varsa editöre gösterilir. Video ve künye aynı taslak sürümünde oluşturulur. Ekip bir saniyeye not bırakabilir. Değişiklikten sonra son dosyalar yeniden incelenir. Paylaşım için insan onayı gerekir.

## Resmî yayın öncesi

- [ ] Marka kullanımı, metinler, çeviriler, görseller, ses ve oyun kaynakları için yetkileri doğrula.
- [ ] Özel hesaplar, veri saklama ve kaldırma talepleri için sorumluları belirle.
- [ ] Şifreli bir yedeği sunucu dışında sakla ve [yalıtılmış bir dizinde geri yüklemeyi](studio/RECOVERY.md) dene. Akış imzalama anahtarının çevrimdışı kurtarma kopyasını ve aynı imzayla güncelleme yapılabildiğini doğrula. Sürüm geri alma denemesini kaydet.
- [ ] Gerçek cihazlarda yeni kurulum, güncelleme, çevrimdışı okuma ve erişilebilirlik kontrollerini kaydet.
- [ ] Yeni bir katılımcı rehberden ilk görevini yardım almadan tamamlayabilsin.

**Her hafta** yanıtsız notları, artık gerekmeyen erişimleri ve sık sorulan soruları gözden geçir. Teknik kontrolün geçmesi ile yeni bir katılımcının görevi rahatça tamamlamasını ayrı değerlendir.
