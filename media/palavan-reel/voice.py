"""Optional Turkish narration. Supply an external model. Generated audio stays in output/."""
from pathlib import Path
import argparse, json, wave
import numpy as np
from piper_tts import PiperVoice
from piper_tts.config import SynthesisConfig
import subprocess

base=Path(__file__).resolve().parent
out=base/'output'
out.mkdir(exist_ok=True)
parser=argparse.ArgumentParser()
parser.add_argument("model",type=Path)
parser.add_argument("--retry",nargs='*',type=int,default=[])
args=parser.parse_args()
v=PiperVoice.load(str(args.model))
R=48000
mix=np.zeros(R*60,dtype=np.float32)
for i,(a,b,txt,*say) in enumerate(json.loads((base/'script.json').read_text())):
    phrase = say[0] if say else txt.replace('\n',' ')
    f=out/f'voice-{i:02}.wav'
    if not f.exists() or i in args.retry:
        parts=list(v.synthesize(phrase,syn_config=SynthesisConfig(length_scale=1.04,noise_scale=.47,noise_w_scale=.29)))
        sr=parts[0].sample_rate
        x=np.concatenate([np.pad(c.audio_float_array,(0,round(sr*.16) if k+1<len(parts) else 0)) for k,c in enumerate(parts)])
        nz=np.where(abs(x)>.009)[0]
        x=x[max(0,nz[0]-1100):nz[-1]+1500]
        with wave.open(str(f),'wb') as w:
            w.setparams((1,2,sr,0,'NONE',''))
            w.writeframes((np.clip(x,-1,1)*31500).astype('<i2').tobytes())
    with wave.open(str(f)) as w:
        d=w.getnframes()/w.getframerate()
    speed=d/(b-a)
    rate=max(.85,speed) if speed>1.0 or speed<.94 else 1.0
    pcm=subprocess.check_output(['ffmpeg','-v','error','-i',str(f),'-ar',str(R),'-af',f'atempo={rate:.6f},highpass=f=70','-f','f32le','-'])
    y=np.frombuffer(pcm,dtype='<f4')[:round((b-a)*R)].copy()
    y[-480:]*=np.linspace(1,0,480)
    start=round(a*R)
    if i in (0,13,16): start+=round(max(0,(b-a)*R-len(y))*.35)
    mix[start:start+len(y)]=y*min(.87/abs(y).max(),.106/np.sqrt(np.mean(y*y)))
    print(i,round(d,2),round(speed,2),phrase,flush=True)
with wave.open(str(out/'voice.wav'),'wb') as w:
    w.setparams((1,2,R,0,'NONE',''))
    w.writeframes((mix*32767).astype('<i2').tobytes())
