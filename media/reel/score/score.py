"""A late arrival / original short cue for Jan Timman, Mar del Plata 1982.
Render in an empty output location. No recordings, MIDI files or remote services.
"""
import argparse
import json
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt, oaconvolve, resample_poly
from scipy.io.wavfile import write

cli = argparse.ArgumentParser()
cli.add_argument('--duration',type=float,default=52.)
cli.add_argument('--climax',type=float,default=33.)
cli.add_argument('--resolve',type=float,default=44.)
cli.add_argument('--out',default='score.wav')
cli.add_argument('--lufs',type=float,default=-19.5)
args = cli.parse_args()
dur,cue,reprise=args.duration,args.climax,args.resolve
assert 0<cue<reprise<dur
rng=np.random.default_rng(78213)
r=rng.uniform
S=24000
N=int(dur*S)
piano=np.zeros((2,N))
string=np.zeros_like(piano)
def filt(x,f,typ='low',order=2):
    return sosfilt(butter(order,f,btype=typ,fs=S,output='sos'),x)
def freq(m): return 440*2**((m-69)/12)
def window(x): return .5-.5*np.cos(np.pi*np.clip(x,0,1))
def spread(bus,at,note,pan):
    L=int(at*S)
    for side in range(2):
        D=L+int(max(0,pan*(1-2*side))*.00043*S)
        q=min(len(note),N-D)
        if q<=0:continue
        bus[side,D:D+q]+=note[:q]*np.sqrt(.5+pan*(side-.5))

def felt(at,m,v=1.,length=4.7):
    if at>=dur or v<=.01: return
    f=freq(m+r(-.012,.012))
    t=np.arange(int(max(0,min(dur-at,length))*S))/S
    if len(t)<10:return
    a=f/290
    hammer=rng.standard_normal(len(t))
    strike=filt(hammer,1160+905*v)*np.exp(-56*t)*.096
    strike+=filt(hammer,[120,420],'band')*np.exp(-20*t)*.18
    # undamped strings in unison with a small tuning spread, two-stage decay
    base=2*np.pi*f*t
    group=np.zeros((2,len(t)))
    stretch=.000065+.00013*(f/560)**1.7+.00013*(95/f)**2
    voice=[.88, .39+.28/(1+a), .247, .08, .107, .049, .039, .012, .01, .008]
    tone=1/(.44+(.4*a**.7))
    touch=r(.93,1.08)
    spin=rng.uniform(-.8,.8,len(voice))
    for h,gain in enumerate(voice,1):
        if f*h>8500: break
        amp=touch*gain*(.73+.25*v)**min(h,5)*r(.94,1.05)
        if h==1 and f<170:amp*=.85
        bend=1+.5*(h*h-1)*stretch
        tau=tone/(1+.135*(h-1))
        env=amp*(.64*np.exp(-t/(tau*.75))+.36*np.exp(-t/(2.6*tau)))
        phi=base*h*bend+spin[h-1]
        group[0]+=env*np.sin(phi*.99908)
        group[1]+=env*np.sin(phi*1.00129)
    attack=window(t/.0045)*(.7+.3*window(t/.025))
    release=window((length-t)/min(length*.35,.83))
    pan=np.clip((m-60)*.012,-.3,.3)
    for k in range(2):
        out=((group[k]*.54+group[1-k]*.46)*attack+strike*window(t/.0022))*release*v*.59
        spread(piano,at,out,pan+(-.21 if k==0 else .21))

def arco(at,m,v,length,pan,slow=.75):
    if at>=dur:return
    t=np.arange(int(max(0,min(dur-at,length))*S))/S
    if len(t)<10:return
    f=freq(m)
    bow=filt(rng.standard_normal(len(t)),[530,3200],'band')*.017
    for j in range(3):
        vib=r(4.7,5.8)
        knots=np.arange(-.1,length+.4,.22)
        det=np.interp(t,knots,rng.normal(0,.00165,len(knots)))
        det+=r(.0016,.005)*np.sin(2*np.pi*(vib*t+.14*np.sin(2*np.pi*t*.71))+r(0,6.28))
        drift=(j-1)*.0026+r(-.0012,.0012)-.006*np.exp(-17*t)
        phi=np.cumsum((2*np.pi*f/S)*(1+drift+det))
        wood=np.zeros_like(t)
        for h in range(1, min(13,1+int(5800/f))):
            gain=(.86+ .42*np.exp(-((f*h-400)/160)**2)+.19*np.exp(-((f*h-1850)/285)**2))*r(.74,1.19)
            wood+=np.sin(phi*h+r(-3.14,3.14))*gain/h**1.38
        breath=r(.8,1.)+.083*np.sin(t*4.3+r(0,4.3))
        env=window((t-r(0,.16))/min(length*.42,slow*r(.9,1.3)))*window((length-t)/min(length*.5,1.48))
        signal=(wood+bow)*breath*env*v*.47
        spread(string,at,signal,np.clip(pan+(j-1)*.38,-.9,.9))

# Acoustic piano, cello, viola. Each row has a string voicing and
# a piano phrase in flexible compound time. Time values are eighth notes.
opening=[
([38,45,53],[(.02,50,.61),(.07,57,.39),(.14,69,.91),(2,65,.68),(3.48,64,.53),(4.08,62,.68)]),
([34,41,53],[(0,46,.64),(.07,57,.38),(.19,60,.5),(2.46,62,.54),(3.92,65,.66),(4.98,69,.43)]),
([33,41,48],[(0,45,.58),(.04,53,.51),(.16,67,.78),(1.5,65,.46),(2.98,60,.53),(4.03,57,.47)]),
([36,43,52],[(0,48,.68),(.08,55,.42),(.16,62,.54),(2.8,64,.49),(3.99,55,.36)]),
([31,46,53],[(0,43,.72),(.06,50,.51),(.15,70,.84),(1.5,69,.58),(2,65,.59),(3,62,.72),(4.08,57,.53),(5.02,62,.55)]),
([41,45,50],[(0,41,.47),(.07,53,.63),(.17,69,.79),(1.03,62,.45),(2.02,64,.57),(3.05,65,.73),(4.5,60,.45),(5,57,.41)]),
([40,46,50],[(0,40,.65),(.03,52,.42),(.13,62,.63),(1,58,.42),(1.96,62,.51),(3.07,67,.73),(4,65,.51),(4.97,62,.55)]),
([33,45,55],[(0,45,.81),(.05,52,.58),(.12,64,.66),(1,58,.57),(2.02,61,.6),(3.05,69,.91),(3.83,67,.61),(4.5,61,.59)])]
turn=[
([38,45,53],[(0,38,.89),(.05,50,.71),(.09,57,.58),(.18,65,.64),(.24,74,.93),(3.55,69,.62)]),
([34,41,50],[(0,46,.66),(.08,53,.57),(.17,65,.64),(2.25,62,.47),(3.5,57,.48),(4.96,60,.5)]),
([36,43,52],[(0,48,.69),(.12,55,.5),(.25,65,.64),(2.04,64,.61),(3.83,67,.55),(4.86,72,.51)])]
end=[
([41,48,57],[(0,41,.68),(.06,53,.49),(.12,60,.51),(.2,69,.87),(1.96,65,.6),(3.03,64,.49),(4.11,60,.55)]),
([41,48,57],[(0,53,.5),(.05,60,.43),(.12,67,.49),(.25,65,.69)])]
def phrase(t0,t1,parts,levels,section):
    bar=(t1-t0)/len(parts)
    for i,(chord,notes) in enumerate(parts):
        anchor=t0+bar*i
        speed=bar/6
        piano_vel,string_vel=levels[i]
        for beat,m,vel in notes:
            pt=anchor+beat*speed+r(-.018,.018)
            hold=(6-beat)*speed+min(1.45,.39*bar)
            if section==2 and i==len(parts)-1:hold+=1.
            if section==0 and i==len(parts)-1:hold-=min(.48,.12*bar)
            felt(max(0,pt),m,piano_vel*vel,max(.44,hold))
        for j,m in enumerate(chord):
            pre=.55 if anchor>.8 else 0
            at=anchor-pre
            duration=bar+pre+1.05
            if section==2 and i==1: duration=bar+pre-.15
            arco(at,m,[.47,.27,.23][j]*string_vel,duration,[-.12,.25,-.31][j],slow=1.13 if section==0 else .72)
phrase(.07,cue,opening,[(1,.29),(.83,.45),(.92,.63),(.9,.49),(.96,.71),(.85,.83),(.94,.96),(1.05,1.14)],0)
phrase(cue,reprise,turn,[(1.1,.96),(.88,.73),(.91,.77)],1)
phrase(reprise,dur,end,[(1.03,.75),(.93,.35)],2)
time=np.arange(N)/S
breath=1-window((time-cue+.71)/.48)*window((cue+.045-time)/.1)*.67
string=filt(filt(string,54,'high'),2480)
piano=filt(filt(piano,48,'high'),6150)
dry=piano+.58*string
dry*=breath
send=(piano+.86*string)
# modest early reflections and diffuse frequency-dependent room tail
mix=np.zeros_like(dry)
for side in range(2):
    irt=np.arange(int(2.95*S))/S
    wash=np.exp(-irt*3.18)*rng.standard_normal(len(irt))*window((irt-.031)/.061)
    impulse=filt(wash,[160,3700],'band')+.68*filt(wash,[110,1400],'band')
    impulse=impulse/np.sqrt(np.sum(impulse**2))*.295
    for d,g in [(0.021,.092),(.039,.064),(.061,.043),(.098,.037)]:
        impulse[int((d+r(-.0038,.0038))*S)]+=g
    rev=oaconvolve(send[side]*.65+send[1-side]*.35,impulse)[:N]
    mix[side]=.94*dry[side]+rev
mix*=window((dur-time)/min(2.35,(dur-reprise)*.27))*window(time/.048)
mix=filt(mix,38,'high',2)
mix=resample_poly(mix,2,1,axis=1).T
mix/=np.max(abs(mix))*1.15
def loud(audio):
    p=subprocess.run(['ffmpeg','-hide_banner','-nostats','-f','f32le','-ar','48000','-ac','2','-i','pipe:0','-af','loudnorm=print_format=json','-f','null','-'],input=audio.astype('<f4').tobytes(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
    logs=p.stderr.decode(); info=json.loads(logs[logs.rindex("{"):logs.rindex("}")+1])
    return float(info['input_i']),float(info['input_tp'])
integrated,peak=loud(mix)
gain=args.lufs-integrated
mix*=10**(gain/20)
if gain+peak>-2:
    from scipy.ndimage import maximum_filter1d,uniform_filter1d
    envelope=maximum_filter1d(abs(mix).max(axis=1),2401,origin=670)
    ratio=np.minimum(1,10**(-2.12/20)/np.maximum(envelope,1e-8))
    mix*=uniform_filter1d(uniform_filter1d(ratio,481),481)[:,None]
    integrated,peak=loud(mix)
    gain=0
write(args.out,48000,np.rint(mix*32767).astype('<i2'))
print(args.out, f'{dur:.3f} s, {integrated+gain:.2f} LUFS, {peak+gain:.2f} dBTP')
