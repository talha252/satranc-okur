# Satranç belgeleri

[Proje ana sayfası](../README.md) · [Dergi](https://satrancvs.com/) · [Sürümler](../CHANGELOG.md) · [Çalışma planı](../ROADMAP.md)

**Ekibe tek bir bağlantı göndereceksen** [Ekip için başlangıç](PROJE.md) sayfasını paylaş. Burada altı dosyayı, ilk görevi ve rolleri bulabilirsin. [Telefonda bir deneme seç](DENEME.md) sayfasını kod yazmadan kullanabilirsin. Kişisel daveti ayrıca ilet.

## Bir işi seç

| İhtiyacın | Başlangıç |
| --- | --- |
| Telefonda okumak | [Satranç Okur Akış · Android 8 ve üzeri](https://github.com/talha252/satranc-okur/releases/download/v0.9.1/Satranc-Okur-Akis-0.9.1.apk) · [Kurulum ve yardım](../reader/README.md) |
| Tarayıcıda okumak | [Tek dosyalık Okur](https://github.com/talha252/satranc-okur/releases/download/v0.9.1/Satranc-Okur-Web.html) · [Çevrimdışı kullanım](../reader/web/PORTABLE.md) |
| Kaydırma hareketlerini öğrenmek | [Akışta gezinme](../reader/README.md#akışta-gezinme) · [Kısa rehber](guide-reader.png) · [İçindekiler](contents-drawer.png) · [Diğer yazılar](other-articles.png) |
| İlk sayının videosunu izlemek veya Hisarlar’ı denemek | [Sayı 01 · Video, künye, tahta ve PGN](issue-01/README.md) |
| Hesap açmadan video hazırlamak | [Video Studio’yu aç](https://video-satranc.021c3e6c.nip.io/) · [Bir sahnenin süresini değiştir, izle ve MP4 indir](VIDEO.md) |
| Bir sayfayı veya videoyu incelemek | [İlk notum, yanıtlar ve bildirimler](../EKIP.md) · [Telefona kaydet · PDF](Satranc-Ilk-Adim.pdf) |
| Kaynak, düzeltme veya fikir paylaşmak | [Örnek katkılar](../CONTRIBUTING.md) · [Davranış kuralları](../CODE_OF_CONDUCT.md) |
| İçerik hazırlamak, görev vermek veya onaylamak | [Roller, görev panosu ve yayın kontrolü](EDITOR.md) · [Medya kaynakları](../media/README.md) |
| Gizlilik ve yardım | [Bilgi paylaşımı](../PRIVACY.md) · [Özel bildirim](../SECURITY.md) |
| Geliştirme | [Okur](../reader/DEVELOPMENT.md) · [Studio](../studio/README.md) · [Veri araçları](../database/README.md) · [Site önerisi](../website/README.md) |
| Studio’yu yedeklemek veya geri yüklemek | [Sunucu sorumlusu için kurtarma rehberi](../studio/RECOVERY.md) |

Video Studio bağlantısını herkesle paylaşabilirsin. Taslaklar kaydedildiği tarayıcıda kalır. Davetli Studio’daki ekip çalışmaları için sana özel gönderilen giriş adresini kullan.

## Hangi dosya ne işe yarar?

| Uzantı | Ne yapabilirsin? |
| --- | --- |
| `.apk` | [Satranç Okur Akış 0.9.1](https://github.com/talha252/satranc-okur/releases/tag/v0.9.1) için Akış 0.9.0 kuruluysa **Güncelle**, ilk kurulumda **Yükle** seçilir. Sürüm kodu 13’tür. [Eski uygulama](https://github.com/talha252/satranc-okur/releases/download/v0.8.0/Satranc-Okur-0.8.0-Public.apk) telefonda kalabilir. Yer imleri ve ayarlar ayrıdır. |
| `.html` | Okur veya Hisarlar dosyasını tarayıcıda aç. Ekibin özel inceleme dosyası farklıdır, içindeki notlar sekmede kalır. |
| `.pdf` ve `.md` | PDF telefona kaydedilebilir. Markdown kılavuzları doğrudan GitHub’da okunabilir. |
| `.pgn` | Oyunu hamleleriyle birlikte başka bir satranç aracına taşır. |
| `.mp4` ve `.srt` | MP4 videoyu, SRT varsa zaman kodlu altyazıları içerir. |
| `.txt` | Video künyesini ya da dosya doğrulama değerlerini bir metin okuyucuda aç. |
| `.jpg`, `.png`, `.webp` | Görsel girdileri. Çevrimdışı inceleme notu JPG olarak indirilebilir. |
| `.flac` | Kayıpsız müzik kaynağı. Sesin kullanım koşullarını kontrol et. |
| `.json`, `.sqlite` | Örnek içerik ve yerel veri. Canlı veritabanı ekip dışında paylaşılmaz. |
| `.py`, `.js`, `.css` | Sunucu ve üretim araçları, tarayıcı davranışı ve görünüm. |
| `.service`, `.timer` | Sunucudaki hizmeti ve çalışma zamanını tanımlayan systemd dosyaları. İnceleme yapan kişiler bunları kurmaz. |
| `.zip` | Kaynak arşivi. Okumak için APK veya HTML yeterli. Özel yedeği dağıtma. |

## Belgeleri güncel tutma

Bir işlem değiştiğinde ilgili rehberi, [başlangıç sayfasını](guide.html) ve [sürüm notlarını](../CHANGELOG.md) birlikte gözden geçir. Telefon kartını yeniden üretmek için Open Sans ve Noto Serif Display yazı tipleri ile ReportLab gerekir. Depo kökünde `python3 docs/card.py` komutu iki sayfalık PDF’yi yeniler. Her iki sayfayı küçük ekranda kontrol et. Kişisel davet bağlantılarını, parolaları ve özel örnekleri dokümana ekleme.
