# Gizlilik · Okur ve Studio

**21 Aralık 2026** · [Başlangıç](README.md) · [İlk videom](docs/VIDEO.md) · [İnceleyici rehberi](EKIP.md) · [Özel bildirim](SECURITY.md)

## Herkese açık Satranç Okur 0.9.1

**Hesap açman gerekmez.** Yer imleri, okuma konumu ve ayarlar cihazında, uygulamanın veya tarayıcının kendi depolama alanında kalır. Okur, **Kısa rehber**’i açtığını cihazında hatırlar. Bu bilgi kapaktaki rehber bağlantısını gizlemek için kullanılır. Okuyucuda reklam, kullanım analizi veya hesaplar arasında eşitleme yoktur.

Akış 0.9.1, 0.9.0 ile aynı yerel depolama alanını kullanır. Kayıtlarını korumak için uygulamayı kaldırmadan güncelle.

Android’de **Satranç Okur Akış** (`app.satrancvs.okur.akis`) ile **Satranç Okur 0.8.0** aynı telefonda bulunabilir. İki uygulama ayrı depolama alanları kullanır. Eski uygulamadaki yer imleri, okuma konumu ve ayarlar Akış’a aktarılmaz.

| Nereden açtım? | Ne zaman bağlantı kurulur? |
| --- | --- |
| İndirdiğim HTML dosyası | İçerik dosyada yer alır. Dış kaynakları açmayı seçersen ilgili siteye gidersin. |
| Android · Satranç Okur Akış | Uygulama yeni dergi içeriğini kontrol etmek için GitHub’a ve satrancvs.com’a bağlanır. Arka plan kontrolü ağ bağlantısı gerektirir. Yeni sayıyı alamazsa kayıtlı içerik kullanılabilir. |

Lichess’te analiz açmayı seçtiğinde ekrandaki konum bağlantıya eklenir. Dış sitelerin kendi gizlilik kuralları geçerlidir. PGN kaydettiğinde dosyanın yerini sen seçersin.

Bir kaydı kaldırmak için aynı yer imi simgesine tekrar dokun. Tüm yerel kayıtları silmek istersen tarayıcının site verilerini veya Android ayarlarından uygulama verilerini temizleyebilirsin. Bu işlem yer imlerini, okuma konumunu ve ayarlarını da siler. Ayrı kaydettiğin dosyalar kalır.

Bu açıklama herkese açık 0.9.1 paketi içindir. Önceki sürümler farklı ağ özellikleri içerebilir.

## Herkese açık Video Studio

[Video Studio](https://video-satranc.021c3e6c.nip.io/) hesap açmadan kullanılabilir. Bağlantı herkese aynı başlangıç şablonunu açar. Bu adresi paylaşmak taslaklarına veya davetli ekibin çalışma alanına erişim vermez.

| İşlem | Bilgiler nerede kalır? |
| --- | --- |
| Düzenleme ve ön izleme | Şablon, müzik ve örnek görseller siteden yüklenir. Yazdığın metinler ve seçtiğin fotoğraflar düzenleme sırasında tarayıcında kalır. |
| **Kaydet** | Tarayıcının yerel veritabanında (IndexedDB) taslağın güncel sürümü ve en fazla 20 önceki sürümü saklanır. Cihazlar arasında eşitleme yapılmaz. Aynı tarayıcı profilini kullanan kişiler **Projelerim** bölümünü açabilir. |
| **MP4 oluştur** | Onay verdiğinde ayrı bir hizmet sahne metinlerini, video ayarlarını ve kullanılan görselleri işler. Diğer projelerin ve sürüm geçmişin gönderilmez. İşlem tamamlandığında hizmet, yüklediğin görsellerin geçici kopyalarını siler. Saatlik kullanım sınırı için IP adresinden türetilen bir değeri geçici olarak bellekte tutar. |
| **MP4 indir** | Tarayıcı, indirme bilgisini bu sekmede tutar. Sunucu hazır videoyu 15 dakika sonra kaldırır. İndirdiğin kopya cihazında kalır. Herkese açık bir video bağlantısı oluşmaz. |

**Ortak cihaz kullanıyorsan** işin bitince **Projelerim** bölümünden taslağını sil. Fotoğraflar, kaydetmediğin çalışmalarda bile bu tarayıcıda kalabilir. Tüm yerel görselleri ve taslakları kaldırmak için Video Studio’nun site verilerini temizle. Bu işlem diğer yerel projelerini de siler. Gizli sekmeyi kapattığında o sekmede kaydettiğin taslakları kaybedebilirsin.

## Davetli Satranç Studio 0.3.0

**Yönetici ve tüm editörler, okuyucuda ve taslaklarda gönderilen eski ve yeni notları, görselleri ve konuşmaları görebilir.** İnceleyiciler ve katkıcılar yalnızca kendi notlarını ve bu notlardaki konuşmaları görür. Özel bir durumu bildirmek için [davetindeki destek kişisine](CODE_OF_CONDUCT.md) doğrudan yaz.

| İşlem | Ne kaydedilir veya iletilir? |
| --- | --- |
| Hesap oluşturma ve oturum | Sunucuda kullanıcı adı, rol, parola doğrulama verisi, hesap durumu ve oturum kayıtları bulunur. Tarayıcı oturum bilgisini sekmede tutar. Ortak cihazda işin bitince **Çıkış yap** düğmesini kullan. |
| İçerik ve atamalar | Okuyucuyu tüm etkin hesaplar açabilir. Yönetici ve editörler bütün içerikleri, katkıcılar oluşturdukları veya kendilerine atanan taslakları erişimleri sürdükçe, inceleyiciler ise kendilerine açılan sürümleri görür. Görev verebilmeleri için yönetici ve editörlere etkin üyelerin kullanıcı adları ve rolleri gösterilir. |
| Video sürümleri | Ekip taslaklarının önceki kayıtları sunucuda saklanır. Yönetici ve editörler sürüm geçmişini görebilir. Katkıcılar yalnızca kendilerine atanmış ve görsellerine hâlâ erişebildikleri eski sürümleri açabilir. |
| **Not bırak → Gönder** | Kullanıcı adı, not, görüntü, varsa çizim, görüntü boyutu ve zaman kaydedilir. Sayfa, başlık, içerik sürümü veya video saniyesi bağlama göre eklenir. |
| Yorumlar ve etiketler | Yazarın kullanıcı adı, metin, zaman ve hangi yoruma yanıt verildiği saklanır. Konuşmadaki adlar ve etiketlenebilen kişilerin kullanıcı adları o notu görebilenlere gösterilir. |
| Görevler | İlgili çalışma, başlık, sorumlu, varsa son tarih, durum ve değişiklik zamanları tutulur. Yönetici ve editörler tüm görevleri görebilir. Diğer üyeler yalnızca erişimleri süren ve kendilerine atanan görevleri görür. |
| Bildirimler | Sunucu, bildirimin kime ait olduğunu, hangi işlemle ilişkili olduğunu ve okunup okunmadığını saklar. Bildirimler yalnızca Studio içinde görünür. |
| Son hareketler | İşlemi yapan kişi, işlem türü, zaman ve ilgili kayıtlar tutulur. İçeriğe bağlı hareketler erişime göre gösterilir. Yönetici hesap ve oturum işlemlerini de görebilir. |
| Rehberdeki alıştırma | Örnek üzerinde yazdığın deneme notu sunucuya gönderilmez. |
| Fikir / kontrol formu | **Mesajı kopyala** metni kopyalamana yardım eder. Özel mesajı kendin gönderirsin. |
| Özel çevrimdışı inceleme dosyası | **Kaydet** notu açık sekmede tutar. Yenileme veya kapatma ile kaybolur. İndirilen JPG cihazında kalır. Metni veya dosyayı kendin iletirsin. |

**Çizim yapmasan bile gönderilen nota görüntü eklenir.** Görüntü yanlışsa göndermeden kapat. Kendi ekran görüntünü yüklerken bildirimleri, adları ve diğer kişisel bilgileri önce kırp. Yalnız metin göndermek için davet edene özelden yaz.

## Saklama ve kaldırma

Oturumun kapatılması, hesabın devre dışı bırakılması veya yeni bir sürüm oluşturulması eski notları silmez. Davetli Studio’da notlar, yorumlar ve işlem geçmişi için otomatik silme süresi yoktur. Erişimini kapatmak, yanlış paylaşılan bir görseli kaldırmak veya kayıtlarını düzeltmek için davetindeki sorumluya özelden ulaş. İlgili içeriğin adını ve yaklaşık tarihi belirt. Parolanı gönderme.

[Yedekler](studio/RECOVERY.md) veritabanını, yüklenen görselleri ve üretilen dosyaları içerir. Varsayılan düzen aynı sunucuda yedi günlük ve dört haftalık geri yükleme noktası tutar. Canlı kayıttan kaldırılan bilgi, eski yedekler yenilendikçe bu kopyalardan da çıkar. Geri yükleme sırasında silme ve erişim taleplerinin yeniden kontrol edilmesi gerekir.

GitHub’daki bildirimler herkese açıktır. Özel notları, davet bağlantılarını, taslakları ve kişisel iletişim bilgilerini orada paylaşma.
