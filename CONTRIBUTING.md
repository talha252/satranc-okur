# Nasıl katkıda bulunabilirim?

[İlk notum](EKIP.md) · [Ekip ilkeleri](CODE_OF_CONDUCT.md) · [Yayın kontrolü](docs/EDITOR.md)

**İlk katkın bir cümle olabilir.** Sorunu çözmen beklenmiyor. Anladığın şeyi, takıldığın yeri veya geliştirme fikrini anlat.

[Ekip için başlangıç](docs/PROJE.md) sayfasını yeni katılan biriyle paylaşabilirsin. [Telefonda bir deneme seç](docs/DENEME.md) ve yalnızca o adımı anlat. Davet bağlantını, taslakları ve kişisel hesap bilgilerini kendine sakla.

| Katkı | Küçük bir örnek | Nereye iletebilirim? |
| --- | --- | --- |
| Okuma deneyimi | “Yazıyı büyütünce diyagramın açıklaması sonraki sayfada kaldı.” | Studio’daki sayfada **Not bırak** |
| İçerik düzeltmesi | “İkinci paragraftaki tarih, kaynağın 4. sayfasındaki tarihten farklı.” | Editöre özelden, kaynak ve sayfa numarasıyla |
| Video kontrolü | “İkinci sahnede son kelimeyi okuyamadım.” | Studio’da doğru saniyeyi durdurup **Not bırak** |
| Yeni konu | “Pat ile mat arasındaki farkı iki diyagramla anlatalım mı?” | Ekip rehberindeki fikir formundan metni kopyalayıp editöre ilet |
| Erişilebilirlik | “Telefonda yazıyı büyüttüm, geri düğmesi görünmedi.” | İlgili ekranın notu veya davet edene özel mesaj |
| Herkese açık Okur sorunu | Genel cihaz türü, sürüm, izlediğin adımlar, beklediğin ve gördüğün sonuç | [GitHub bildirimleri](https://github.com/talha252/satranc-okur/issues/new/choose) |

GitHub bildirimleri herkese açıktır. Özel taslakları, davetleri, kullanıcı adlarını ve ekran görüntülerini ekleme. Güvenlikle ilgili bir konuyu [özel bildirim yoluyla](SECURITY.md) ilet.

## Studio’da bir işi birlikte bitirmek

İlk notunu yazmadan önce Studio’da **İlk adımlar ve yardım**’a dokun. Açılan **Ekip rehberi**’ndeki örnekle alıştırma yapabilirsin. Gönderdiğin gerçek notun devamı için aynı konuşmayı aç. Örneğin “İkinci sürümde artık başlığın tamamını okuyabildim” yaz. Belirli bir yoruma karşılık verirken **Yanıtla**’yı kullan. Birini etiketlemek ona yeni erişim sağlamaz.

Bir görev üstlendiysen **Görevler** bölümünden beklenen sonucu ve son tarihi kontrol et. Tarih uymuyorsa görevi veren kişiye haber ver. Bir düzeltmenin bittiğini göstermek için ilgili içerik sürümünü ve neyi kontrol ettiğini belirt. [Görev ve onay akışı](docs/EDITOR.md)

## İçerik önerisi

Konu, ilk cümle, neden önemli olduğu ve varsa kaynak bağlantısını paylaş. Görsel veya ses gönderiyorsan kaynağını ve kullanım iznini de belirt. Ekip arkadaşın sesli önerini yazıya dökerse kayda almadan önce metni sana doğrulatsın. İsminin yazılmasını istemiyorsan bunu söyleyebilirsin.

## Kod ve belge değişiklikleri

1. [Okur](reader/DEVELOPMENT.md), [Studio](studio/README.md), [oyun arşivi](database/README.md) veya [medya](media/README.md) rehberinden ilgili bölümü seç.
2. Ayrı bir dalda tek amaca odaklan. Örnek veri kullan. Gerçek hesaplarla, özel ekran görüntüleriyle ya da canlı veritabanıyla test yapma.
3. İlgili kontrolleri çalıştır. Bir düğmenin adını veya davranışını değiştirdiysen Türkçe kılavuzu ve gerekirse [telefon rehberinin kaynağını](docs/card.py) da güncelle.
4. Değişiklik isteğinde neyi düzelttiğini, nasıl denediğini ve denemediğin alanları belirt. Özel bilgi içermeyen örnekler ekle.

**Bir özellik ne zaman hazır?** Yeni biri ilk görevi telefondan deneyebilmeli, takıldığında nereye yazacağını ve sonucu nerede göreceğini bulabilmeli. Otomatik test ve gerçek kullanıcı denemesinin sonuçlarını ayrı kaydet.
