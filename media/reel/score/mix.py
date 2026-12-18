"""Jan Timman. Final narration, score, original foley and master."""
from pathlib import Path
import json,subprocess
import numpy as np
from scipy.io.wavfile import read,write
from scipy.signal import sosfilt, butter, lfilter, oaconvolve, resample_poly
from scipy.ndimage import maximum_filter1d,uniform_filter1d
root=Path(__file__).resolve().parent
R=48000
N=2836800
rng=np.random.default_rng(19820213)
lines=json.loads((root/'../time.json').read_text(encoding='utf-8'))
def db(x):return 10**(x/20)
def level(x):return 20*np.log10(np.maximum(abs(x),1e-9))
def smooth(x,length):
    return uniform_filter1d(uniform_filter1d(x,int(R*length*.5)),int(R*length*.5))
def filt(x,f,typ='low',n=2):
    return sosfilt(butter(n,f,btype=typ,fs=R,output='sos'),x,axis=0)
def bell(x,f,g,q=1):
    w=2*np.pi*f/R
    alpha=np.sin(w)/(2*q)
    A=db(g/2)
    b=[1+alpha*A,-2*np.cos(w),1-alpha*A]
    a=[1+alpha/A,-2*np.cos(w),1-alpha/A]
    return lfilter(b,a,x,axis=0)
def win(x):return .5-.5*np.cos(np.pi*np.clip(x,0,1))
def loud(audio):
    p=subprocess.run(['ffmpeg','-hide_banner','-nostats','-f','f32le','-ar','48000','-ac','2','-i','pipe:0','-af','loudnorm=print_format=json','-f','null','-'],input=audio.astype('<f4').tobytes(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
    logs=p.stderr.decode()
    info=json.loads(logs[logs.rindex('{'):logs.rindex('}')+1])
    return float(info['input_i']),float(info['input_tp'])
voice=np.zeros(N)
points=[]
for line in lines:
    rate,pcm=read(root.parent/line['f'])
    assert abs(len(pcm)/rate-line['d'])<.00001
    x=resample_poly(pcm.astype(float)/32768,320,147,window=('kaiser',8.6))
    x=filt(x,68,'high',2)
    x=bell(bell(bell(bell(x,260,-1.25,.84),1180,1.38,.86),2850,2.2,.92),8900,-1.1,.8)
    # Fricatives are restrained only above a voiced-energy threshold.
    hiss=filt(x,5300,'high')
    hl=level(np.sqrt(np.maximum(0,smooth(hiss*hiss,.034))))
    x-=hiss*(1-db(-np.clip((hl+25)*.53,0,3.3)))
    # Match voiced material, then lightly level syllable-to-syllable dynamics.
    active=smooth(filt(x,94,'high')**2,.12)
    x*=db(-18-level(np.sqrt(active[active>db(-36)**2].mean())))
    rms=level(np.sqrt(np.maximum(0,smooth(x*x,.22))))
    adj=np.clip(-(rms+18)*.36,-4,2.4)
    x*=db(smooth(adj,.06))
    active=smooth(filt(x,99,'high')**2,.100)
    voiced=np.sqrt(active[active>db(-34)**2].mean())
    x*=db(-18.2-level(voiced))
    a=int(np.rint(line['s']*R));b=a+len(x)
    voice[a:b]+=x
    points.append((a,b))
    assert abs(b/R-line['end'])<2/R
# Short mono-compatible studio tail to seat the speaker close to the mic.
fx=np.zeros((N,2))
def space(x,delay,tail,decay,low,high,amount):
    out=np.zeros((len(x),2))
    t=np.arange(int(R*tail))/R
    for i in range(2):
        response=rng.standard_normal(len(t))*np.exp(-t*decay)*win((t-delay)/.009)
        response=filt(response,[low,high],'band')
        response*=amount/np.sqrt((response**2).sum())
        out[:,i]=oaconvolve(x,response)[:len(x)]
    return out
vox=voice[:,None]+space(voice,.014,.31,23,235,6300,.033)
def burst(t,f1,f2):
    s=filt(rng.standard_normal(len(t)),[f1,f2],'band')
    return s/s.std()
def add(at,x,peak,pan=0):
    x=x/np.max(abs(x))*db(peak)
    for i in range(2):
        start=int(round(at*R))+int(max(0,(1-2*i)*pan)*.00055*R)
        fx[start:start+len(x),i]+=x*np.sqrt(1+pan*(2*i-1))
def knock(at,scale,peak,pan=0):
    t=np.arange(int(.33*R))/R
    y=np.zeros_like(t)
    for f,wt,tau in [(156,.53,.036),(323,.61,.029),(561,.49,.020),(820,.56,.014),(1359,.42,.017),(2040,.38,.009),(2700,.15,.007)]:
        slope=scale*rng.uniform(.98,1.02)
        tone=2*np.pi*(slope*f*t+.11*(1-np.exp(-77*t)))
        y+=wt*np.sin(tone+rng.uniform(0,1))*np.exp(-t/tau)
    y+=.37*burst(t,420,4520)*np.exp(-490*t)
    y+=.23*burst(t,120,760)*np.exp(-t*53)
    y*=win(t/.00062)
    # Small, more muted second contact with the board.
    y+=np.roll(y,int(R*rng.uniform(.005,.011)))*.26
    add(at,y,peak,pan)
    scrape=burst(t,220,1950)*win(t/.056)*win((.088-t)/.028)
    add(at-.092,scrape,peak-19,pan)
def tick(at,n,peak= -27,pan=.18,stop=False):
    t=np.arange(int(R*.14))/R
    k=(.94 if n%2==0 else 1.12)*rng.uniform(.994,1.007)
    y=(.53*np.sin(2*np.pi*t*k*1119)*np.exp(-t*150)
       +.41*np.sin(2*np.pi*t*k*2728)*np.exp(-t*159)
       +.22*np.sin(2*np.pi*t*k*3930)*np.exp(-t*122)
       +.4*burst(t,330,3700)*np.exp(-t*285))
    y*=win(t/.00031)
    y+=.45*np.roll(y,int(R*(.012 if stop else .007)))
    if stop:
        y+=.9*np.roll(y,int(R*.023))
        y+=.79*np.sin(2*np.pi*t*388)*win(t/.001)*np.exp(-t*73)
    add(at,y,peak,pan)
for i in range(7):
    tick(.18+i*.985,i,[-21,-24,-24,-23,-25,-28,-31][i],-.26)
for i in range(12):
    tick(29.58+i*.984,i,-28+.68*i,.27)
for params in [(26.09,.86,-18,-.13),(27.42,1.13,-16,.12),(36.18,1.03,-18,.15),(37.53,.88,-18,-.08),(40.25,.94,-12.4,-.02)]:
    knock(*params)
tick(41.88,1,-19,.27,True)
def paper(at,duration,peak,pan):
    t=np.arange(int(duration*R))/R
    x=t/duration
    weight=win(x/.54)*win((1-x)/.57)
    hiss=burst(t,870,4450)
    slow=burst(t,130,1080)
    sweep=burst(t,2100,7000)
    texture=(.29*hiss+.65*slow+.17*sweep*x)*(.74+.25*np.sin(27*x**1.8))
    rus=texture*weight
    add(at-duration*.6,rus,peak,pan)
for params in [(7,.45,-31,-.15),(14,.27,-34,.19),(21.1,.42,-31,-.13),(28.97,.36,-30,.15),(44,.28,-34,-.14),(51.68,.38,-33,.11)]: paper(*params)
fx+=space(fx.mean(axis=1),.019,.59,11.6,165,4800,.161)
rate,pcm=read(root/'full.wav')
assert rate==R and pcm.shape==(N,2)
music=pcm.astype(float)/32768
# Sidechain from the original narration clip boundaries, with release to the score between lines.
duck=np.zeros(N)
for a,b in points:
    a0=max(a-int(R*.21),0); b0=min(b+int(R*.36),N)
    t=np.arange(a0,b0)
    on=win((t-a)/R/.197+1)*win((b-t)/R/.34+1)
    duck[a0:b0]=np.maximum(duck[a0:b0],on)
time=np.arange(N)/R
curve=np.interp(time,[0,3,6.5,12,20,21.2,25,29,33,39,40.3,41,41.8,43.85,44.5,48,51.7,55,57,57.55,59.1],
 [1.2,.45,.15,.15,-.35,1.,.35,.9,.0,-.8,-4.3,-3.5,-4.4,-4.3,.7,.3,-.8,0,.2,2.7,3.9])
music*=db(-1.5-6.0*duck+curve)[:,None]
music=bell(music,230,-.86,.9)
audio=vox+fx+music
integrated,peak=loud(audio)
print('Pre-master LUFS TP',integrated,peak)
audio*=db(-15.60-integrated)
# linked peak controller with lookahead and smoothed release
peakmap=maximum_filter1d(abs(audio).max(axis=1),2041,origin=604)
control=np.minimum(1,db(-2.15)/np.maximum(peakmap,1e-8))
limiter=smooth(control,.015)
audio*=limiter[:,None]
print('peak attenuation mean/max, limited percent',level(limiter).mean(),level(limiter).min(),100*(limiter<.998).mean())
print('master integrated LUFS TP',loud(audio))
print('stereo corr',np.corrcoef(audio.T)[0,1], 's',len(audio)/R)
print('stems rms dBFS',*[round(level(np.sqrt((s*s).mean())),2) for s in (vox,music,fx)])
print('line active RMS and voice over music (dB)')
for j,(a,b) in enumerate(points):
    v=level(np.sqrt((vox[a:b]**2).mean())); m=level(np.sqrt((music[a:b]**2).mean()))
    print(j, '%.2f %.2f'%(v,v-m))
write(root/'master.wav',R,np.rint(audio*32767).astype('<i2'))
