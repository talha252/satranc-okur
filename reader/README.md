# Satranç Okur 0.9.0

[Android ve çevrimdışı HTML](https://github.com/talha252/satranc-okur/releases/tag/v0.9.0) · [Tarayıcı sürümü](web/PORTABLE.md) · [Geliştirme](DEVELOPMENT.md)

## İlk kez kullanıyorsan

İlk açılışta kapağı görürsün. **Kısa rehber**’i açabilir veya doğrudan okumaya başlayabilirsin. Rehbere daha sonra **Ayarlar → Kısa rehber** yoluyla dönebilirsin.

### Akışta gezinme

Yeni kurulumlarda **Akış** seçilidir. Okuma biçimini değiştirdiysen **Ayarlar → Akış** ile bu hareketleri deneyebilirsin.

| Parmak hareketi | Sonuç |
| --- | --- |
| Yukarı veya aşağı kaydır | Yazıyı dikey olarak oku. Kapak yazısı fotoğrafın hemen altında başlar. |
| Soldan sağa kaydır → | **İçindekiler** açılır. Tüm başlıkları ve kitap bölümlerini görebilir, yazılarda arama yapabilirsin. |
| Kapakta sağdan sola kaydır ← | Kapak yazısına geç. Aynı yere **Oku** düğmesiyle de ulaşabilirsin. |
| Okurken sağdan sola kaydır ← | **Diğer yazılar** açılır. İlk sayıda, okuduğun başlık dışındaki sekiz içerikten birini seçebilirsin. |

**Dokunarak da gezebilirsin.** Kapak yazısının üstünde **Diğer yazılar**, ayrı açtığın yazılarda **Yazılar** düğmesini kullan. Listenin üstündeki **İçindekiler** düğmesi seni bütün sayıya götürür. Listeyi kapattığında okuduğun yer ekranda kalır.

<p align="center">
  <img src="../docs/reader.png" alt="Dergi kapağı ve sağ üstteki Ayarlar düğmesi" width="30%">
  <img src="../docs/guide-reader.png" alt="Kısa rehberde kaydırma hareketleri" width="30%">
  <img src="../docs/other-articles.png" alt="Diğer yazılar ve İçindekiler düğmesi" width="30%">
</p>

## Bir oyunu incele

1. **Akış** modunda sağa kaydır. “Palavan” ara ve **1944 yılından: Selim Palavan kimdir?** başlıklı söyleşiyi aç.
2. Söyleşide **Hamleyi bul**’a dokun. Siyah kalenin gideceği kareyi seç. Gerektiğinde **İpucu** alabilirsin.
3. Başka bir oyuna geçmek için **Oyunlar** sekmesinde bir soyadı ara. Yazıdaki bir diyagrama ya da vurgulu hamleye de dokunabilirsin. Oklarla konumu adım adım incele.
4. Bir yazıya ya da oyuna yer imi koyarsan onu **Kayıtlı** sekmesinde bulabilirsin.

## Sayfayı kendine göre ayarla

**Ayarlar**’ı aç. Yazı boyutunu **−** ve **+** düğmeleriyle değiştir. Satır aralığını ve temayı aynı ekranda seç.

- **Akış** dikey kaydırarak okuma içindir.
- **Dergi** modunda sola kaydırarak sonraki, sağa kaydırarak önceki sayfaya geç. İçindekiler için yukarı kaydır. Yazı boyutu ve satır aralığı değiştiğinde sayfa numaraları da değişebilir.
- **Analiz** okurken konumu ekranda tutarak hamleleri izlemeyi kolaylaştırır.

**Açılış → Kaldığım yer** seçeneği son okuduğun bölümü açar. Her seferinde kapağı görmek için **Açılış → Kapak** seçeneğini kullan.

## Android kurulumu

**Satranç Okur Akış**, Android 8 ve üzeri için ayrı bir uygulamadır. [Satranç Okur 0.8.0](https://github.com/talha252/satranc-okur/releases/download/v0.8.0/Satranc-Okur-0.8.0-Public.apk) kuruluysa onu kaldırmana gerek yok. İkisi aynı telefonda çalışabilir. Eski yer imlerin, okuma konumun ve ayarların 0.8.0’da kalır. Akış kendi kayıtlarıyla başlar.

1. [Satranc-Okur-Akis-0.9.0.apk](https://github.com/talha252/satranc-okur/releases/download/v0.9.0/Satranc-Okur-Akis-0.9.0.apk) dosyasını indir. **İndirilenler** klasöründen aç.
2. Kurulum ekranında **Satranç Okur Akış** adını kontrol et. İlk kurulum için **Yükle**’ye dokun. Telefon izin isterse yalnızca dosyayı açtığın uygulamaya bu kurulum için izin ver. Kurulumdan sonra bu izni kapatabilirsin.
3. **Aç**’a dokun. Kapaktan **Oku** ile ilk yazıya geç. Eski kayıtlarına bakmak istersen telefonunun uygulama listesinden **Satranç Okur**’u aç.

Android paket kimliği `app.satrancvs.okur.akis`, sürüm kodu 12’dir.

Android’de yeni yazıları kontrol etmek için **Ayarlar → Dergiyi yenile** yolunu izle. Uygulamanın yeni sürümleri GitHub’dan ayrıca indirilir. Herkese açık pakette ek sunucu kurulumu gerekmez.

## Sorun yaşarsan

| Ne oldu? | Ne yapabilirim? |
| --- | --- |
| Sağa kaydırınca sayfa değişiyor | **Dergi** modundasın. **Ayarlar → Akış**’ı seç. |
| Ekranı kaydırınca liste açılmıyor | Parmağını bir tahta veya düğme yerine yazının üzerinde yatay kaydır. Yukarıda anlatılan düğmeleri de kullanabilirsin. |
| HTML yerine kod görüyorum | Dosyayı indirip JavaScript çalıştırabilen bir tarayıcıda aç. |
| Bir internet bağlantısı açılmıyor | Yazılar ve 57 oyun cihazda. Kaynak siteleri ve Lichess için internet gerekiyor. |
| Yenileme başarısız oldu | Son kayıtlı sayıyı okuyabilirsin. Bağlantın düzelince tekrar dene. |
| Bir oyun aramada çıkmıyor | **Oyunlar** yalnızca bu sayıda yer alan oyunları arar. Oyuncunun soyadını tek başına dene. |
| Yer imlerimi göremiyorum | 0.8.0 kayıtlarına **Satranç Okur**’dan, yeni kayıtlarına **Satranç Okur Akış**’tan ulaş. Tarayıcıdaki kayıtlar da ayrıdır. |

[Hata bildir](https://github.com/talha252/satranc-okur/issues/new/choose). Cihaz türü, tarayıcı adı, sürüm ve sorun yaşadığın adım yeterli. Ekran görüntüsünde kişisel bilgileri gizle.

## Davetle not bırakma

APK ve tek dosyalık HTML kendi başlarına çalışır. Arkadaşın senden çizimli geri bildirim istediyse kişisel Studio davetini tarayıcıda aç. **Okuyucuyu aç → Not bırak → Gönder** yolunu izle. Notla birlikte görüntü de kaydedilir. [İlk notum](../EKIP.md) · [Gizlilik](../PRIVACY.md)
