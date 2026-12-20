# Satranç vs. · Sayı 01 tanıtım videosu

[Reel’i indir (MP4)](https://github.com/talha252/satranc-okur/releases/download/issue-01/Satranc-vs-Sayi-01.mp4) · [Künyeyi indir (TXT)](https://github.com/talha252/satranc-okur/releases/download/issue-01/Satranc-vs-Sayi-01-Kunye.txt) · [Sayı 01 koleksiyonu](https://github.com/talha252/satranc-okur/releases/tag/issue-01)

**44,1 saniye · 1080 × 1920 · 30 kare/sn**  
İlk sayının sekiz yazısı ve *Satranca ilk adım* eki, dergideki başlıklar, kısa alıntılar ve yazar adlarıyla sırayla ekrana gelir. Ses kanalında yalnızca enstrümantal müzik var. Görsel kaynaklarını ve lisansları [künyede](Satranc-vs-Sayi-01-Kunye.txt) bulabilirsiniz.

![Açılış, dokuz içerik ve kapanıştan seçilen on iki kare](preview.jpg)

## İlk inceleme

Videoyu telefonda bir kez izleyin. Bir başlığı okumaya süre yetmediyse [ilk inceleme rehberini](../../EKIP.md) izleyerek saniyeyi ve başlığı not edin. Örneğin “00:13’te Karlsruhe başlığını okudum ama alıntıyı bitiremedim.”

## Kaynaktan üretim

Python 3.11 veya 3.12, FFmpeg (libx264 ve AAC), ffprobe ve Chromium gerekir. Depo kökünden bir sanal ortamda çalıştırın.

```sh
python3 -m pip install -r media/issue-01/requirements.txt
python3 -m playwright install chromium
python3 media/issue-01/build.py check
```

`check`, [Okur](../../web-export/Satranc-Okur-Web.html) içindeki metinleri [içerik listesiyle](issue.json) karşılaştırır. Aynı dosyadaki yazı tiplerini, fotoğrafları ve taşları kullanarak [kurgunun](motion.js) 11 sahnesini ve 10 geçişini sınar. [Müziğin](../reel/score/full.flac) 15. saniyesinden başlayan bölüm kullanılır. Kurulumdan sonra internet bağlantısı gerekmez.

İndirdiğiniz videoyu depo köküne koyduysanız aşağıdaki komut dosyayı baştan sona çözer, görüntü ve ses biçimlerini denetler, müziği kaynak kayıtla karşılaştırır.

```sh
python3 media/issue-01/build.py verify Satranc-vs-Sayi-01.mp4
```

Yeni bir kopya üretip otomatik doğrulamak için kullanılmayan bir dosya adı seçin.

```sh
python3 media/issue-01/build.py render Sayi-01-yerel.mp4
```

Tarayıcı ve kodlayıcı sürümlerine göre çıktı değişebilir. Yayımlanan MP4’ün SHA-256 değeri `59374bfd927c76870464fc452016be158e6804985d09b0b31254b99836a12321`.
