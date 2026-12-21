"""Build an editable copy from the same text, photographs and cuts as Issue 01."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CUTS = (0, 2.48, 8.56, 11.88, 16.07, 20.48, 24.02, 29.43, 33.32, 36.87, 39.48, 44.1)
ART = ('jan-timman-1973', 'jan-timman-amsterdam-1978-a', 'editor', 'salon',
       'at-fil', 'levon-aronian-2023', 'mugla', 'three-zebras-drinking',
       'Tokatliyan', 'lucena-1497', 'jan-timman-1973')
LAYOUT = 'cover split paper split cover split paper paper split paper cover'.split()


def issue01():
    entries = json.loads((ROOT/'media/issue-01/issue.json').read_text(encoding='utf8'))
    assert [a['id'] for a in entries] == 'kapak giris karlsruhe atfil aronian mugla zebra palavan ilk-adim'.split()
    clips = ['', entries[0]['excerpt'], entries[1]['dek'], entries[2]['dek'].split('. ')[1]+'.',
             entries[3]['dek'], entries[4]['dek'].split('. ')[1], entries[5]['dek'].split('?')[0]+'?',
             entries[6]['dek'].split(': ')[1], entries[7]['note'], entries[8]['dek'], '']
    scenes = []
    for i, (start, stop) in enumerate(zip(CUTS, CUTS[1:])):
        item = entries[i-1] if 1 <= i <= 9 else {}
        byline = item.get('author', '')
        if 'translator' in item:
            byline += ' · Türkçesi ' + item['translator']
        scenes.append(dict(text=item.get('title', 'satrancvs.com' if i==10 else 'Satranç vs.'),
                     duration=round(stop-start, 2), image='issue01-'+ART[i]+'.jpg',
                     eyebrow=item.get('cat') or item.get('listLabel') or 'Sayı 01 · Ekim–Kasım–Aralık 2026',
                     byline=byline, subtitle=clips[i], color='#f6b66f' if i!=6 else '#94e3c4',
                     layout=LAYOUT[i], transition='slide' if i in (2,4,7) else 'fade',
                     x=50, y=69, fx=58 if i in (0,10) else 50, fy=[30,14,50,70,44,23,50,50,50,50,30][i],
                     scale=100))
    return dict(title='Sayı 01 · Satranç vs.', design='film', format='reel', aspect='9:16',
                caption='Satranç vs. · Sayı 01 · Ekim–Kasım–Aralık 2026\nsatrancvs.com',
                source='https://satrancvs.com/', music=True, musicStart=15, volume=85, scenes=scenes,
                credits='Satranç vs. · Sayı 01. Metin, fotoğraf, müzik ve lisanslar\n'
                        'https://github.com/talha252/satranc-okur/releases/download/issue-01/Satranc-vs-Sayi-01-Kunye.txt\n'
                        'Görseller kadraj ve hareket için uyarlandı. Levon Aronian fotoğrafı · Frans Peeters / CC BY-SA 2.0. '
                        'Taşlar · Colin M. L. Burnett / CC BY-SA 3.0. Muğla diyagramı 6...Qe8 sonrasını gösterir. '
                        'https://creativecommons.org/licenses/by-sa/3.0/\nMüzik · Satranç Okur.')
