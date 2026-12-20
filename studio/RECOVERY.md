# Studio yedekleme ve kurtarma

Bu işlemleri sunucu yöneticisi yapar. Tarayıcıdan yedek alınamaz ve indirilemez. İlk denemede yeni bir klasöre kurtarma yap. Çalışan hizmetleri bu deneme için durdurman gerekmez.

## Neler korunur?

- [backup.py](studio/backup.py), SQLite’ın çevrimiçi yedekleme arayüzüyle veritabanının tutarlı bir kopyasını alır. Hesaplar, roller, projeler, notlar, ekran görüntüleri, görevler ve etkinlik kayıtları bu kopyaya girer.
- Ardından `assets/` ve `output/` klasörlerindeki medyayı kopyalar. İşlenmekte olan videoların geçici klasörlerini atlar. Veritabanında çalışıyor görünen işler yönetici hizmeti başladığında yeniden sıraya alınır.
- Her kopyanın dosyalarını SHA-256 özetleriyle karşılaştırır. SQLite bütünlüğünü, dış anahtar ilişkilerini, taslakların kullandığı görselleri ve hazır sürümlerin çıktılarını denetler. Kontrollerden sonra yedeği görünür kılar ve eski kopyaları ayıklar.
- Kurtarma sırasında yalnızca kurtarılan kopyanın oturumlarını siler. Hesaplar korunur ve herkes yeniden giriş yapar.

**Gizlilik.** Yedekler aynı sunucuda, yalnızca hizmet hesabının erişimine açık bir dizinde tutulur. Dosyalar uygulama tarafından şifrelenmez. Özetler bozulmayı saptar ancak kaynağın güvenilirliğini kanıtlamaz. Yalnızca kendi güvenilir yedeklerini kullan. İçerikleri Git’e, herkese açık bir klasöre veya destek talebine ekleme.

**Sınırlar.** Uygulama sürümünü, özel Okur dosyasını, servis yapılandırmasını ve erişim ayarlarını ayrıca koru. Aynı diskteki kopyalar sunucu veya disk kaybına karşı yeterli olmaz. Bu risk için ayrı bir hedefe şifreli kopya ve bağımsız bir kurtarma denemesi planla.

## Yerel deneme

[Studio kurulumunu](README.md) tamamla ve uygulamayı bir kez başlat. Aşağıdaki komutları deponun `studio/` klasöründen çalıştır. `YEDEK` yerine ilk komutun döndürdüğü klasör yolunu yaz.

| Komut | Sonuç |
| --- | --- |
| `python3 studio/backup.py create --data local-data --backups backups` | Yerel veriyi kopyalar ve doğrulanmış yedeğin yolunu verir. |
| `python3 studio/backup.py verify YEDEK` | Kaynak dosyaları değiştirmeden tüm denetimleri yineler. |
| `python3 studio/backup.py restore YEDEK tmp/prova` | Önceden oluşturduğun özel `tmp/` klasöründe yeni bir `prova/` dizini hazırlar. Dolu hedefe yazmaz. |
| `python3 -m unittest discover -s tests -p test_backup.py -v` | Geçici deneme verisiyle kurtarmayı, bozuk kopyayı, izinleri ve saklama süresini sınar. |

Özel veriyi yerel örneğe taşıma. Gerçek bir yedeği yalnızca sunucudaki korumalı bir konumda dene.

## Otomatik yedekleri kurma

[Hizmet](studio/satranc-studio-backup.service) ve [zamanlayıcı](studio/satranc-studio-backup.timer) Linux ve systemd için örnektir. Şablonlarda uygulama dizini `/opt/satranc-studio`, veri dizini `/var/lib/satranc-studio`, hizmet hesabı `satrancstudio` olarak seçilmiştir. Farklı konumlar için hizmetin yollarını ve `create` komutunun `--data` ve `--backups` seçeneklerini birlikte ayarla.

1. `backup.py` dosyasını uygulama dizinine yükle. Hizmet hesabına okuma izni ver. Aynı dizinde `.venv/bin/python` bulunmalı.
2. Sistem yöneticisi olarak `install -d -o satrancstudio -g satrancstudio -m 0700 /var/backups/satranc-studio` ile yedek klasörünü hazırla.
3. İki birim dosyasını `/etc/systemd/system/` dizinine yerleştir. `systemctl daemon-reload` ile birimleri yeniden okut. `systemctl start satranc-studio-backup.service` ile bir deneme başlat.
4. `journalctl -u satranc-studio-backup.service -n 12` ile sonucu ve doğrulanmış klasör yolunu kontrol et. Başarısızlıkta hizmet hesabının izinlerini ve disk alanını incele. Kopyalama için gereken alana ek olarak en az 1 GiB boş alan kalmalı. Başarısız doğrulama eski yedekleri silmez.
5. Aşağıdaki kurtarma provasını tamamla. Sonra `systemctl enable --now satranc-studio-backup.timer` ile zamanlayıcıyı aç. `systemctl list-timers satranc-studio-backup.timer` bir sonraki çalışmayı gösterir. Sonucun başarılı olduğunu ayrıca hizmet günlüğünden takip et.

Zamanlayıcı her gün 03.15 UTC’de (Türkiye saatiyle 06.15) çalışır. Makine kapalıyken atlanan çalışmayı açılışta telafi eder. Son yedi farklı UTC gününün her biri için en yeni kopyayı, daha eski dört farklı ISO haftasının her biri için birer kopyayı saklar. Aynı gün tekrar çalıştırırsan önceki günlük kopyanın yerini yenisi alır. Sürüm değişikliğinden önce ayrıca saklanacak kopyalar için `--backups` ile farklı bir özel dizin seç.

## Sunucuda kurtarma provası ve geçiş

1. Hizmet hesabıyla uygulama dizininde `.venv/bin/python -B backup.py verify YEDEK` çalıştır. Yedekle uygulama sürümünün uyumlu olduğunu doğrula.
2. `.venv/bin/python -B backup.py restore YEDEK HEDEF` çalıştır. `HEDEF` henüz bulunmayan veya boş bir dizin olmalı. Üst dizin hizmet hesabına yazılabilir, özel ve yedek klasörünün dışında olmalı. Canlı veri dizinini hedef gösterme.
3. Kurtarılan veritabanında beklenen proje, kullanıcı ve not sayılarını doğrula. Temsili bir medya dosyasını denetle. Prova burada biter. Prova kopyasının da özel veri içerdiğini unutma.
4. **Gerçek kurtarmada** yedek anından sonraki değişikliklerin geri alınacağını hesaba kat. Zamanlayıcıyı ve iki Studio hizmetini durdur. Devam eden yedek işinin bitmesini bekle. Canlı dizini ayrı, erişimi kısıtlı bir konumda koru. Kurtarılan dizini tüm içeriğiyle birlikte etkin veri yoluna taşı. Eski `-wal` ve `-shm` dosyalarını yeni veritabanına karıştırma.
5. Önce özel yönetici hizmetini aç. Sonradan kapatılmış hesapları, parola değişikliklerini ve erişim atamalarını gözden geçir. Bir not, bir taslak ve bir görseli kontrol et. Ardından inceleme hizmetini ve zamanlayıcıyı başlat. Sorun çıkarsa hizmetleri durdurup koruduğun dizine ve uyumlu uygulama sürümüne dön.
