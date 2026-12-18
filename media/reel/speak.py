import os, sys, json, wave
from pathlib import Path
from piper_tts import PiperVoice
from piper_tts.config import SynthesisConfig
import numpy as np
os.chdir(Path(__file__).resolve().parent)
lines=[
    ('Dünya şampiyonu,\nbu hamleden sonra pes etti.', 'Dünya şampiyonu, bu hamleden sonra pes etti.', 0.96, 0.56),
    ('Oysa dört gün önce,\nher şey ters gidiyordu.', 'Oysa dört gün önce, her şey ters gidiyordu.', 0.99, 0.66),
    ('Mar del Plata, 1982.', 'Mar del Plata. Bin dokuz yüz seksen iki.', 1.01, 0.42),
    ('Jan Timman, Arjantin’e gelirken\nhastaydı.', 'Yan Timman, Arjantine gelirken hastaydı.', 1.03, 0.31),
    ('İlk turda kaybetti.', 'İlk turda kaybetti.', 1.04, 0.25),
    ('İkinci turda berabere kaldı.', 'İkinci turda berabere kaldı.', 1, 0.53),
    ('İki oyunda\nyalnızca yarım puan.', 'İki oyunda, yalnızca yarım puan.', 1.04, 0.7),
    ('Üçüncü tur.', 'Üçüncü tur.', 1, 0.13),
    ('Timman, 71 yaşındaki\nNajdorf’u yendi.', 'Timman, yetmiş bir yaşındaki Naydorfu yendi.', 0.98, 0.2),
    ('Ardından Panno’yu\n41. hamlede mat etti.', 'Ardından Pannoyu, kırk birinci hamlede mat etti.', 1, 0.55),
    ('Beşinci turda karşısında\nAnatoli Karpov vardı.', 'Beşinci turda karşısında Anatoli Karpov vardı.', 1.03, 0.49),
    ('Dünyanın bir ve iki numarası\nkarşı karşıyaydı.', 'Dünyanın bir ve iki numarası karşı karşıyaydı.', 0.97, 0.35),
    ('Timman siyahlarla oynuyordu.', 'Timman siyahlarla oynuyordu.', 1.01, 0.31),
    ('51. hamlede', 'Elli birinci hamlede,', 1.045, 0.13),
    ('kalesiyle şah çekti.', 'kalesiyle şah çekti.', 1.045, 0.75),
    ('Karpov oyunu terk etti.', 'Karpov oyunu terk etti.', 1.05, 0.59),
    ('Bu, Timman’ın\nüst üste üçüncü zaferiydi.', 'Bu, Timmanın üst üste üçüncü zaferiydi.', 0.99, 0.28),
    ('Ardından beş galibiyet daha.', 'Ardından beş galibiyet daha.', 1, 0.24),
    ('Üst üste sekiz galibiyet.', 'Üst üste, sekiz galibiyet.', 1.025, 0.54),
    ('Timman turnuvayı\ndokuz buçuk puanla kazandı.', 'Timman turnuvayı, dokuz buçuk puanla kazandı.', 0.986, 0.28),
    ('Karpov’un tam iki puan önünde.', 'Karpovun tam iki puan önünde.', 1.01, 1.87),
]
v=PiperVoice.load("voices/dfki-tr_TR-dfki-medium.onnx")
Path('wav').mkdir(exist_ok=True)
meta=[]; cur=.50
for i,(title,phrase,rate,pause) in enumerate(lines):
 f=Path(f'wav/{i:02d}.wav')
 if not f.exists() or 'all' in sys.argv or str(i) in sys.argv:
  chunks=list(v.synthesize(phrase,syn_config=SynthesisConfig(length_scale=rate,noise_scale=.45,noise_w_scale=.28)))
  x=np.concatenate([np.pad(c.audio_float_array,(0,3000 if j<len(chunks)-1 else 0)) for j,c in enumerate(chunks)])
  sr=chunks[0].sample_rate; nz=np.where(abs(x)>.009)[0]
  x=x[max(0,nz[0]-1100):nz[-1]+1600]
  with wave.open(str(f),'wb') as w:
   w.setparams((1,2,sr,0,'NONE',''));w.writeframes((np.clip(x,-1,1)*31500).astype('<i2').tobytes())
 with wave.open(str(f)) as w: dur=w.getnframes()/w.getframerate()
 print('%02d %5.2f %5.2f'%(i,cur,dur),title.replace('\n',' '))
 meta.append(dict(i=i,s=cur,d=dur,end=cur+dur,t=title,f=f.as_posix(),p=pause))
 cur+=dur+pause
print('Total',cur)
Path('time.json').write_text(json.dumps(meta,ensure_ascii=False,indent=1),encoding='utf-8')

