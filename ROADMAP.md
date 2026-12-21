# Proje durumu ve çalışma planı

**21 Aralık 2026** · [Ekip için başlangıç](docs/PROJE.md) · [İlk videom](docs/VIDEO.md) · [Telefonda bir deneme seç](docs/DENEME.md) · [Sürüm notları](CHANGELOG.md)

## Bugün kullanılabilenler

| Alan | Durum | Deneme |
| --- | --- | --- |
| Satranç Okur 0.9.1 | Android ve çevrimdışı HTML, iki yan panel ve yazı geçiş okları | [İlk adımlar](reader/README.md) → kapakta **Kısa rehber** |
| Herkese açık Video Studio | Hesapsız düzenleme, bu tarayıcıda taslak ve sürüm saklama, dikey, kare veya yatay MP4 | [Editörü aç](https://video-satranc.021c3e6c.nip.io/) → [İlk videom](docs/VIDEO.md) |
| Davetli Satranç Studio 0.3.0 | Ekip taslakları, müzikli ön izleme, inceleme ve editör onayı | [Ekip için video hazırla](docs/EDITOR.md) |
| İnceleme | Davetli inceleme, örnekle alıştırma, yorumlar ve uygulama içi bildirimler | [Bir not bırak](EKIP.md) → telefonda **Gelenler** |
| Ekip çalışması | Dört rol, inceleme özeti, görev panosu, sorumlu ve son tarih takibi | [Roller ve görevler](docs/EDITOR.md) |
| Sunucu | İşlem geçmişi, günlük yedekleme ve ayrı dizinde geri yükleme | [Kurtarma rehberi](studio/RECOVERY.md) |
| İçerik üretimi | Reels, Instagram ve X taslakları, MP4, SRT ve görsel çıktıları | [Yayın kontrolü](docs/EDITOR.md) |
| Sayı 01 | Dokuz başlıklı, müzikli ve seslendirmesiz tanıtım ile künye | [Koleksiyon](docs/issue-01/README.md) → videoyu telefonda izle |
| Hisarlar | Tek bir oyunsonunda 44 konum ve 749 yasal seçenek, çevrimdışı tahta ve PGN | [Çalışmayı aç](database/hisarlar/README.md) → **Ke8** ile **e6** hamlelerini karşılaştır |
| Geliştirme | İki örnek içerikle yerel Studio kurulumu | [Bilgisayarda dene](studio/README.md) |
| Oyun arşivi | Ayrı hizmette oyuncu ve yıl araması ile PGN indirme denendi. Okur’da 57 oyun çevrimdışı açılıyor. | [Arşiv rehberi](database/README.md) |
| Dergi sitesi | İncelenebilen değişiklik önerisi | [Site önerisi](website/README.md) |

**Okur’u telefonda dene.** Kapakta sağa kaydır. Soldan gelen **İçindekiler** panelini sola kaydırarak kapat. İlk yazıya geç ve sola kaydır. Sağdan gelen **Diğer yazılar** panelini sağa kaydırarak kapat. Alttaki oklarla yazı değiştir. Ortadaki sayıya dokunarak kitap bölümlerine git. Akış 0.9.0’dan güncellediysen yer imlerini ve temayı kontrol et. Satranç Okur 0.8.0’ın kayıtları ayrı kalır.

**Davetli ekibin iş akışı** · Yönetici bir sürümü incelemeye açar. İnceleyici not bırakır. Editör yanıtlar, düzeltme için görev verir ve sonucu kontrol eder. Yönetici yeni sürümü gerektiğinde yeniden incelemeye açar. Onaydan sonra yetkili kişi sosyal medya paylaşımını kendisi yapar.

## Neyi doğruladık?

- [Okur 0.9.1 sürüm denetimleri](https://github.com/talha252/satranc-okur/actions/runs/50579259362) geçti. Android imzası ve sürüm kodu kontrol edildi. İndirilen iki Okur dosyasının ve dört Sayı 01 dosyasının SHA-256 değerleri [Okur](downloads/SHA256SUMS.txt) ve [Sayı 01](docs/issue-01/SHA256SUMS.txt) listeleriyle eşleşti.
- Studio’daki Okur ile indirilen HTML aynı sürümde. Oturum açmadan inceleme içeriğine erişilemiyor. Örnek verilerle not gönderme, ekran görüntüsü ve görev akışı denendi.
- **Sahada doğrulanacaklar** · Gerçek bir telefonda Video Studio’yu oturum açmadan kullan. Bir başlığı değiştir, kaydet, tarayıcıyı kapatıp aç. **Projelerim** bölümünden taslağı bul ve MP4’ü telefonda izle. Okur güncellemesi, yer imleri, tema, son satır ve ilk inceleme için [telefon kontrol listesine](docs/DENEME.md) bak.

## Sıradaki işler

Sıralama öneridir. Tarihler ve sonraki sürüm numaraları kesinleşmedi.

| Öncelik | Sorumluluk | Tamamlandığını nasıl anlarız? |
| --- | --- | --- |
| 1 · İlk gerçek inceleme | İçerik sorumlusu ve inceleyici | Yeni biri telefondan tek not gönderir ve yanıtını bulur. Ardından okuyucuyu ve davetli olduğu her taslağı ayrı ayrı kontrol eder. |
| 2 · İlk video düzeltmesi | Editör ve katkıcı | Yeni bir katkıcı tek bir başlığın süresini yardım almadan değiştirir. Editör yeni MP4’ü indirir. Yönetici incelemeyi yeniden açar ve inceleyici sonucu aynı konuşmada doğrular. |
| 3 · Sayı 01 incelemesi | Editör ve medya ekibi | Dokuz başlık, yazarlar ve sıralama dergiyle karşılaştırılır. Telefon ekranında okunabilirlik ve ses düzeyi kontrol edilir. Kaynaklar ve izinler doğrulanır. |
| 4 · Arşivi ekiple deneme | Veri ekibi ve editör | Yetkili bir kullanıcı küçük bir seçkiden bir oyunu arar, yazıyla eşleştirir ve kaynak bilgileriyle indirir. Yetkisiz erişim reddedilir. |
| 5 · Yeni sayıdan tanıtım üretme | Studio ekibi | Yeni bir sayıdan elle kod değiştirmeden, aşağıdaki denetimlerle ikinci bir video ve künye üretilir. |
| 6 · Okur’a tarayıcıdan erişim | Okur ekibi | Barındırma kararı verildiğinde iPhone ve Android’de tek bağlantıdan açma, ana ekrana ekleme ve çevrimdışı yeniden açma sınanır. |
| 7 · Dağıtım | Yayın sorumlusu | Editör onayından sonra yetkili kişi paylaşımı gerçekleştirir. Hatalı sürümü geri çekme adımları sınanır. |

### Oyun arşivinden hisar adaylarına

Bugün [arama aracı](database/README.md) ve [Hisarlar örneği](database/hisarlar/README.md) ayrı çalışıyor. Studio hesabı bu arşive erişim vermiyor. İlk ekip denemesi için önerimiz şu adımlardan oluşuyor.

1. Arşivden izinleri uygun küçük bir seçki ayır. Kaynak ve lisans etiketlerini koru. Studio’da bu seçkiyi yalnızca yetkili hesaplara aç. Oyuncu puanına (Elo) göre süzme ekle. Eksik puanları ve yinelenen oyunları raporla.
2. Oyunları yasal hamlelerle yeniden oynat. Oyuncu, hamle dizisi veya konum (FEN) üzerinden oyuna git. Dergiyle belirsiz eşleşmeleri editöre göster. Okur’un çevrimdışı çalışmasını koru.
3. Vezire karşı kale ve piyon bulunan konumları çıkar. Desteklenen konumlarda oyunsonu tablolarıyla kazanma, beraberlik ve kayıp sonuçlarını doğrula. Kapsam dışındakileri açıkça işaretle.
4. Beraberlik tek başına hisarı kanıtlamaz. Savunma düzenini editör incelesin. **7.Qf5+** örneğinde **Ke8** ile **e6** ayrımını göster. Onaylanan örneğin kaynak oyunu ve konumu PGN ile birlikte açılabilsin.

### Yeni sayıdan tanıtıma

**Bugün** [Sayı 01’in ilk videosu](media/issue-01/README.md) yayımlanmış bir dosya olarak korunuyor. [Studio’daki şablonu](docs/VIDEO.md) açarak 11 sahneyi tek tek değiştirebilir, izleyebilir ve yeni bir MP4 oluşturabilirsin. Yeni bir sayı için metinleri ve görselleri elle değiştirmen gerekiyor.

**Bir sonraki hedef** yeni bir sayı seçildiğinde başlıkları, yazarları ve onaylı kısa alıntıları dergi sırasıyla sahnelere aktarmak. Eksik başlık, taşan metin veya künyesiz görsel varsa editöre gösterelim. Video ve künyeyi aynı sürümden üretelim. Tanıtımda yalnızca müzik kullanalım. Son sürümü ekip inceleyip onayladıktan sonra yetkili kişi paylaşsın.

## Resmî yayın öncesi

- [ ] Marka kullanımı, metinler, çeviriler, görseller, ses ve oyun kaynakları için yetkileri doğrula.
- [ ] Özel hesaplar, veri saklama ve kaldırma talepleri için sorumluları belirle.
- [ ] Şifreli bir yedeği sunucu dışında sakla ve [yalıtılmış bir dizinde geri yüklemeyi](studio/RECOVERY.md) dene. Akış imzalama anahtarının çevrimdışı kurtarma kopyasını ve aynı imzayla güncelleme yapılabildiğini doğrula. Sürüm geri alma denemesini kaydet.
- [ ] Gerçek cihazlarda yeni kurulum, güncelleme, çevrimdışı okuma ve erişilebilirlik kontrollerini kaydet.
- [ ] Yeni bir katılımcı rehberden ilk görevini yardım almadan tamamlayabilsin.

**Her hafta** yanıtsız notları, artık gerekmeyen erişimleri ve sık sorulan soruları gözden geçir. Teknik kontrolün geçmesi ile yeni bir katılımcının görevi rahatça tamamlamasını ayrı değerlendir.
