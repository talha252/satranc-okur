# Satranç vs. | Arama ve oyun analizi

**18 Aralık 2026 · Yayın öncesi inceleme**

Bu paket [satrancvs/satrancvs.github.io](https://github.com/satrancvs/satrancvs.github.io/tree/efd19ff8ddfa5bfc245e2803e8d44a16cc78c757) deposu için hazırlandı. Canlı sitede değişiklik yapılmadı.

## Okurun göreceği değişiklikler

| Alan | Yerel sürümdeki davranış |
| --- | --- |
| Google görünürlüğü | Ana sayfa, 9 yazı ve 32 oyun sayfası ilk HTML yanıtında okunabiliyor. Her adresin kendi başlığı, açıklaması, kalıcı adresi ve yapılandırılmış verisi var. Site haritasında 42 adres yer alıyor. |
| Arşiv | Metin, başlık, yazar, köşe, oyuncu ve turnuva aranabiliyor. Türkçe harfler için klavye farkları dikkate alınıyor. Örneğin `Dogan` ile `Doğan` eşleşiyor. Arama tarayıcıda çalışıyor. |
| Analiz | `Timman Karpov` aramasında beşinci turdaki oyun doğrudan açılıyor. Sayfanın üstündeki yazı adı okuru kaynak yazıda aynı oyuna götürüyor. Çarpı işareti aramaya döndürüyor. |
| Bağlantı | Oyun veya uygun ana hat hamlesi kopyalanabiliyor. Bulmacalar ve yan varyantlar için oyun bağlantısı kullanılıyor. Eski yazı içi bağlantılar korunuyor. |

Aynı oyunun metin ve oynatıcı sürümleri ile eşli bulmaca kayıtları tek sayfada toplandı. Sitedeki 36 oyun başlığından 32 ayrı sayfa üretildi. Analizlerde yazarın mevcut yorumları, varyantları ve ChessPublica tahtası kullanılıyor.

## Editör için ilk örnek

Aronian–Keymer yazısında **4. hamledeki notla** ifadesi bağlantıya dönüştürüldü. Okur bu bağlantıya bastığında ayrı analiz sayfasında beyaz fil d3 karesinde olmalı. Yazıda sözcükler ve hamleler korundu. Yeni adresin yolu aşağıda.

`/oyun/aronian-degismeli-caro-kann-dersi/oyun-2-izle/#hamle-7`

1. Editörde yazıyı açın. Başka bir yazıdan da bağlantı verecekseniz **Dosya → Yazı bilgisi → Adres** alanına yayındaki yazı adresinin son bölümünü girin.
2. İmleci ilgili oyuna getirin. **Tahta** sekmesinden ana hattaki hamleyi seçin.
3. **Hamle bağlantısını kopyala** veya **Oyun bağlantısını kopyala** düğmesini kullanın. Markdown bağlantısını metne ya da PGN yorumuna yapıştırın. Kopyalama kendi başına metni değiştirmez.
4. Adres alanı boşsa editör aynı yazıda kullanılmak üzere `[4. hamledeki notla](#oyun-2-izle-hamle-7)` biçiminde bir bağlantı verir. Yayın sırasında bağlantı ayrı oyun adresine çevrilir. Hamle sayacı oyunun kayıtlı başlangıcından itibaren her beyaz ve siyah hamlesini ayrı sayar. Başlangıç konumundan oynanan bir oyunda 4.Bd3 yedinci yarım hamledir.

Tur bilgisi olmayan oyunların kimliği sıralarına göre belirlenir. Yayımlanmış oyunların sırası veya yazı adresi değiştirilirse bağlantıları yeniden kontrol edin.

## Teknik uygulama

Yama dosyasını temiz bir depo kopyasının bir üst dizinine çıkarın. Komutları depo kökünde çalıştırın. Başlangıç sürümü `efd19ff8ddfa5bfc245e2803e8d44a16cc78c757`. Bağımlılık ve kilit dosyalarında değişiklik yok.

| Sıra | Komut | Amaç |
| --- | --- | --- |
| 1 | `git switch -c seo-arama-oyun` | İnceleme için ayrı bir dal oluşturur. |
| 2 | `git apply --check ../satrancvs.patch` | Dosyaları değiştirmeden uyumluluğu sınar. Hata olursa güncel dal ile başlangıç sürümü arasındaki farkları inceleyin. |
| 3 | `git apply --index ../satrancvs.patch` | Değişiklikleri yerel dala uygular ve inceleme için hazırlar. |
| 4 | `git diff --cached --stat` | Etkilenen dosyaları listeler. İçeriği incelemek için `git diff --cached` kullanılabilir. |
| 5 | `pnpm install --frozen-lockfile` | Depodaki sabit bağımlılık sürümlerini kurar. |
| 6 | `pnpm test` | Arama, adresler, üst veriler ve mevcut birim testlerini çalıştırır. |
| 7 | `pnpm lint` ve `pnpm exec tsc -p tsconfig.app.json --noEmit` | Kod ve uygulama türlerini denetler. |
| 8 | `pnpm build` | PGN denetimini yapar ve statik sayfaları üretir. |
| 9 | `node scripts/check-publication.mjs` | Site haritasını, yönlendirmeleri, oyun bağlantılarını, liste dışı sayfaları ve üst verileri denetler. |
| 10 | `node scripts/check-discovery.mjs` | Yerel önizleme sunucusunu başlatır ve Chromium ile okur ve editör akışlarını sınar. Tarayıcı kurulu değilse `pnpm exec playwright install chromium` ile kurulabilir. |
| 11 | `pnpm preview` | Sonucu tarayıcıda elle incelemek için geçici bir yerel sunucu açar. |

Uzun PGN satırının tamamını pakete kopyalamamak için tek metin değişikliği Git ikili farkı biçiminde saklandı. Git uyguladığında dosya düz Markdown olarak kalır.

## Doğrulama ve yayın

- Yama temiz bir kaynak kopyasına uygulandı. İlgili 234 dosyanın başlangıç içerikleri GitHub sürümündeki dosya kimlikleriyle karşılaştırıldı. Yerel kopya herkese açık sayfalar için gereken görsellerle sınırlandırıldı. Toplu görsel işleme araçları dahil edilmedi.
- 27 birim testi geçti. Derleme, uygulama tür denetimi ve lint başarılı. Sayfa denetimi 42 adresi, 21 dışlanan kaydı ve 12 eski adresi kapsıyor. PGN denetimi sıfır hata, 45 mevcut uyarı ve işaret veya yorumla bitmeyen 80 varyant bildirdi.
- Tarayıcı denetiminde 1280 ve 390 piksel genişliklerde arama, geri dönüş, hamleye gitme ve bağlantı kopyalama sınandı. Tüm oyun tahtaları 390 piksel genişlikte açıldı. Bu simülasyon fiziksel telefon denemesinin yerini tutmaz.
- Yerel ortam Node 24.24.0 ve pnpm 11.25.0 kullandı. Depodaki Actions iş akışı Node 20 ve pnpm 10 kullanıyor. Özel Chromium yolu gerekirse `CHROMIUM_PATH` ile verilir. Yerel başsız tarayıcıda yalnızca editör testi için `CHECK_EDITOR_FONT=1` ile farklı bir yazı tipi kullanıldı. Okur sayfalarının yazı tipleri değiştirilmedi.
- Mevcut GitHub Pages iş akışı ana dala yapılan değişiklikleri yayımlıyor. İncelemeden sonra depo yetkilisi birleştirmeyi yapabilir. Yama, dağıtımdan önce yayın denetimini çalıştırır. Taslaklar, liste dışı içerik ve editör site haritasına alınmaz. Önceden bulunan site haritası ve sosyal paylaşım önizlemeleri korunur. Yayın tarihi yalnızca doğrulanmış tarih alanları varsa eklenir.

Yayından sonra [Google Search Console](https://search.google.com/search-console/) üzerinden [site haritasını](https://satrancvs.com/sitemap.xml) kontrol edin. Ana sayfayı, Aronian yazısını ve oyun sayfasını ayrı ayrı URL Denetimi ile inceleyin. Oyun sayfasını denetlerken adresin sonundaki `#hamle-7` bölümünü çıkarın. Yerel testler Google dizin durumunu veya sıralamayı doğrulamaz.

[Google’ın yeniden tarama rehberi](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl?hl=tr)

## İnceleme sınırı

Bu klasör dergi sitesi için hazırlanan öneriyi içerir. Studio giriş adresi, hesap kayıtları veya özel taslaklar bu yamaya eklenmez. Site sahibiyle ayrıca kararlaştırılmadan öneriyi yayımlanmış bir özellik olarak duyurmayın. [Katkı ve bildirim yolları](../CONTRIBUTING.md)
