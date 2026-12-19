"""Build the public Turkish quick-start PDF next to this script.

Requires ReportLab and the Open Sans and Noto Serif Display TTF families.
Set STUDIO_FONT_DIR to a directory containing the font files, if needed.
No user records, network connections or editorial files are used.
"""
import os
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

FONTS = Path(os.getenv("STUDIO_FONT_DIR", "/usr/share/fonts/truetype"))
for family, file in {
    "Body": "OpenSans-Regular.ttf",
    "Strong": "OpenSans-Bold.ttf",
    "Title": "NotoSerifDisplay-Bold.ttf",
    "Quote": "NotoSerifDisplay-Regular.ttf",
}.items():
    path = next(FONTS.rglob(file), None)
    if not path:
        raise FileNotFoundError(f"Install {file} or set STUDIO_FONT_DIR.")
    pdfmetrics.registerFont(TTFont(family, str(path)))

W, H, M = 390, 735, 24
GREEN, DARK, MINT = '#113B31', '#0D3028', '#97ECC4'
INK, PAPER, SOFT = '#142F28', '#FAF8EF', '#B7D4C6'
ACCENT, RULE = '#1B7159', '#B9C9BE'
dest = Path(__file__).resolve().with_name('Satranc-Ilk-Adim.pdf')
c = Canvas(str(dest), pagesize=(W, H), pageCompression=1, lang='tr-TR', invariant=1)
c.setTitle('Satranç Studio · İlk notun')
c.setAuthor('Satranç Studio')
c.setSubject('İlk giriş, bir sayfaya veya videoya not bırakma ve yanıtı bulma')

def rect(x, y, width, height, color):
    c.setFillColor(HexColor(color))
    c.rect(x, H-y-height, width, height, stroke=0, fill=1)

def text(x, y, s, face='Body', size=16, color=INK):
    width = pdfmetrics.stringWidth(s, face, size)
    assert x + width <= W - M + 1, (s, x + width)
    c.setFont(face, size)
    c.setFillColor(HexColor(color))
    c.drawString(x, H-y, s)
    return x + width

def body(x, y, strings, size=16, color=INK, lead=23):
    for i, line in enumerate(strings):
        assert line.count('*') % 2 == 0
        xx = x
        for j, s in enumerate(line.split('*')):
            if s:
                xx = text(xx, y + lead*i, s, 'Strong' if j % 2 else 'Body', size, color)

def masthead(n, height):
    rect(0,0,W,H,PAPER)
    rect(0,0,W,height,GREEN)
    c.saveState()
    c.translate(M-4, H-15)
    c.scale(.98,-.98)
    c.setFillColor(HexColor(MINT))
    p = c.beginPath()
    p.moveTo(8,23)
    p.curveTo(8,19,11,17,14,14)
    for point in [(8,16),(5,13),(11,6),(12,2),(17,5)]:
        p.lineTo(*point)
    p.curveTo(24,6,26,14,25,23)
    p.close()
    c.drawPath(p,fill=1,stroke=0)
    c.rect(7,25,18,3,fill=1,stroke=0)
    c.setFillColor(HexColor(GREEN))
    c.circle(12,9,1.25,fill=1,stroke=0)
    c.restoreState()
    text(51,35,'Satranç', 'Strong', 15, PAPER)
    text(114,35,'Studio', 'Body', 15, MINT)
    text(331,34,'0'+str(n)+' / 02', 'Strong', 10, SOFT)
    rect(M,56,W-2*M,.6,'#53776A')

def step(n, y, title, lines):
    text(M,y,n,'Title',22,ACCENT)
    text(63,y,title,'Strong',18)
    body(63,y+28,lines)

def closing(title, lines):
    rect(0,616,W,H-616,GREEN)
    text(M,641,title, 'Strong', 17, MINT)
    body(M,669,lines,color=PAPER,lead=22)

masthead(1,164)
text(M,99,'İlk notunu bırak', 'Title', 31, PAPER)
body(M,127,[
    'Bir sayfa ya da kısa bir video seç.',
    'Gördüğünü bir cümleyle anlatman yeter.'
],color=PAPER,lead=21)
step('01',202,'Hesabına giriş yap',[
    'Davet bağlantısını tarayıcıda aç.',
    'Kullanıcı adını ve geçici parolanı',
    'yazıp *Giriş yap* düğmesine dokun.',
    'İlk *24 saat* içinde en az *12 karakterli*',
    'yeni parolanı iki kez yaz. Ardından',
    '*Kaydet ve devam et*’e dokun.'
])
rect(M,364,W-2*M,.75,RULE)
step('02',394,'Bir bölümü incele',[
    '*Okuyucuyu aç* ile bir paragraf oku',
    'veya bir videonun ilk 5 saniyesini',
    'izle. Yazıyı rahatça okuyabildin mi?'
])
rect(M,488,W-2*M,.75,RULE)
step('03',519,'Notunu gönder',[
    '*Not bırak* ile ekranı durdur. Bir',
    'cümle yaz. İstersen bir ok çiz.',
    'Hazırsan *Gönder*’e dokun.'
])
closing('Göndermeden önce',[
    'Notunla birlikte ekran görüntüsü de',
    'yöneticiye gider. Görüntüde özel bilgi',
    'olmadığını kontrol et. Parolanı paylaşma.'
])
c.showPage()

masthead(2,252)
text(M,99,'Nerede takıldın?', 'Title', 31, PAPER)
text(M,133,'ÖRNEK VİDEO NOTU', 'Strong', 11, MINT)
rect(M,150,2,65,MINT)
text(M+15,175,'“Beşinci saniyede başlığı', 'Quote', 22, PAPER)
text(M+15,204,'bitiremeden görüntü değişti.”', 'Quote', 22, PAPER)
text(M,234,'Çözüm önermen gerekmiyor.', 'Body', 16, SOFT)
text(M,294,'Yanıtı nerede bulursun?', 'Strong', 18)
body(M,322,[
    'Telefonda *Notlar*, bilgisayarda *Notlarım*',
    'bölümünü aç. Notuna dokun. Yönetici',
    'yanıt verdiğinde *Yönetici yanıtı* başlığını',
    'görürsün. Bildirim gelmez. Daha sonra',
    'aynı bölümü yeniden açıp kontrol et.'
])
rect(M,440,W-2*M,.75,RULE)
text(M,468,'Hesabın yoksa', 'Strong', 18)
body(M,496,[
    'Seni davet eden kişiden bir hesap iste.',
    'İstersen davete özelden bir cümleyle',
    'veya sesli mesajla yanıt ver. Örneğin',
    '“Son paragrafta kimin hamle yaptığını',
    'anlayamadım.”'
])
closing('Yardıma mı ihtiyacın var?',[
    'Parolanın süresi dolduysa veya taslağı',
    'göremiyorsan seni davet edene özelden',
    'yaz. Taslakları ve notları gruba gönderme.'
])
c.showPage()
c.save()
