"""Dokuz yıl • a waltz for the Palavan–Euwe short.

Run with Python 3, NumPy, SciPy and ffmpeg. Writes two stereo 48 kHz PCM
stems in output/. No instrumental samples, MIDI data or network needed.
"""
from pathlib import Path
import argparse
import json
import subprocess

import numpy as np
from scipy.io.wavfile import write
from scipy.signal import butter, sosfilt, resample_poly, oaconvolve

DEST = Path(__file__).resolve().parent / 'output'
DEST.mkdir(exist_ok=True)
TOTAL = 60.0
RATE = 48000
SR = RATE // 2
N = round(SR * TOTAL)
TAU = np.pi*2

# Film cues, in seconds.
MOSCOW, ODESSA, BOARD, COUNT = 4.95, 19.12, 27.42, 34.
TICKS = (34.,35.,36.,37.)
LANDINGS = (38.50, 41.60, 45.08, 46.30, 46.88, 47.46, 48.04, 48.62)
DRAW = 49.

def amp(db):
    return 10**(db/20)

def raised(a):
    return 0.5-0.5*np.cos(np.pi*np.clip(a,0,1))

def timeline(length):
    return np.arange(round(SR*length))/SR

def eq(x, edges, kind='bandpass', order=2):
    return sosfilt(butter(order,edges,fs=SR,btype=kind,output='sos'),x)

def freq(midi):
    return 440.*2**((midi-69.)/12)

def lay(bus, t, signal, pan):
    for side,k in enumerate((-1,1)):
        start = round((t+max(0,-k*pan)*.00055)*SR)
        end = min(N,start+len(signal))
        if start>=end:
            return
        bus[side,start:end] += signal[:end-start]*np.sqrt(1+k*pan)

def room(dry, tail, delay, brightness, strength, rng):
    """Early reflections and a dark diffuse tail, with stereo decorrelation."""
    t = timeline(tail)
    result = dry.copy()
    for side in range(2):
        u = rng.standard_normal(len(t))
        late = eq(u,[155,brightness])*np.exp(-t*10/tail)
        late += .49*eq(u,[185,1350])*np.exp(-t*7/tail)
        late *= raised((t-delay*1.4)/.055)
        ir = late/np.linalg.norm(late)
        for ms,gain in ((1,.34),(1.61,.19),(2.37,.20),(4.07,.11)):
            ir[round(SR*delay*ms*rng.uniform(.95,1.05))] += gain
        feed = .63*dry[side] + .37*dry[1-side]
        result[side] += strength*oaconvolve(feed,ir)[:N]
    return result

def measure(wav):
    info=subprocess.run([
        'ffmpeg','-hide_banner','-nostats','-f','f32le','-ac','2','-ar',str(RATE),
        '-i','pipe:0','-af','loudnorm=print_format=json','-f','null','-'
    ],input=wav.astype('<f4').tobytes(),capture_output=True,check=True)
    result=info.stderr.decode()
    report=json.loads(result[result.rindex('{'):result.rindex('}')+1])
    return float(report['input_i']),float(report['input_tp'])

def finish(track, name, target=None):
    x = resample_poly(track.T,2,1,axis=0,window=('kaiser',9))
    assert x.shape == (round(TOTAL*RATE),2)
    loud,pk = measure(x)
    gain = 0 if target is None else min(target-loud,-2-pk)
    x *= amp(gain)
    assert np.isfinite(x).all() and np.max(np.abs(x))<1.
    write(DEST/name,RATE,np.rint(x*32767).astype('<i2'))
    print(f'{name}: {loud+gain:.2f} LUFS, {pk+gain:.2f} dBTP, '
          f'corr {np.corrcoef(x.T)[0,1]:.2f}, {len(x)/RATE:.3f} s')

class Chamber:
    def __init__(self):
        self.rng=np.random.default_rng(19341944)
        self.keys=np.zeros((2,N))
        self.bows=np.zeros_like(self.keys)
        self.plucks=np.zeros_like(self.keys)

    def piano(self,at,midi,v=1.,hold=1.8):
        """Felt hammer, duplex string beating, and two-rate partial decay."""
        rng=self.rng
        f=freq(midi+rng.normal(0,.012))
        t=timeline(hold+.54)
        n=rng.standard_normal(len(t))
        felt=.19*eq(n,[130,355])*np.exp(-t*21)
        felt+=.1*eq(n,[410,710+v*1400])*np.exp(-t*80)
        damp=raised((hold+.53-t)/.53)
        attack=raised(t/.003)*(.71+.29*raised(t/.027))
        br=1.+.3*(v-.72)
        harmonics=[.76 if f>125 else .47,.66,.30,.182,.122,.070,.047,.027,.023,.019,.01,.009]
        body=np.zeros_like(t)
        B=6e-5+.00018*(f/630)**1.8+.00006*(100/f)**2
        spread=rng.uniform(.00061,.00134)
        for i,base in enumerate(harmonics,1):
            if f*i>7600:
                break
            hz=f*i*(1+B*(i*i-1))**.5
            power=base*rng.uniform(.93,1.06)*br**min(i,6)
            tau=(.59+f/490)**-.78/(1+.144*(i-1))
            env=.55*np.exp(-t/(tau*.66))+.45*np.exp(-t/(tau*2.16))
            phase=rng.uniform(-1.05,1.05)
            # A common bridge couples the two nearly tuned strings.
            phi=TAU*hz*t+phase+.063*(1.-np.exp(-50*t))
            x=.62*np.sin(phi*(1+spread))+.38*np.sin(phi*(1-spread))
            body+=power*x*env
        pan=np.clip((midi-58)*.015,-.38,.43)
        y=v*.60*(attack*body+felt*raised(t/.001))*damp
        lay(self.keys,at,y,pan)

    def bow(self,at,midi,v,duration,*,pan=-.19,n=2,slide=0):
        """Small desk of bowed instruments, each with its own bow and vibrato."""
        rng=self.rng
        t=timeline(duration)
        f=freq(midi)
        for j in range(n):
            onset=rng.uniform(0,.075)
            breath=rng.uniform(4.7,5.7)*t+.12*np.sin(TAU*.88*t)+rng.uniform(0,1)
            vib=rng.uniform(.0031,.0056)*np.sin(TAU*breath)*raised(t/.47)
            knots=np.arange(-.12,duration+.33,.23)
            drift=np.interp(t,knots,rng.normal(0,.00134,len(knots)))
            detune=(j-(n-1)/2)*.0032+rng.normal(0,.00091)
            glide=(2**(slide/12)-1)*np.exp(-t*22)
            phase=np.cumsum(TAU*f/SR*(1+vib+drift+detune+glide))
            tone=np.zeros_like(t)
            for h in range(1, min(19,1+int(6300/f))):
                hz=h*f
                wood=.71+.51*np.exp(-((hz-260)/115)**2)
                wood+=.28*np.exp(-((hz-520)/90)**2)+.35*np.exp(-((hz-1470)/410)**2)
                tone += rng.uniform(.84,1.16)*wood/h**1.24*np.sin(h*phase+rng.uniform(0,TAU))
            bow=.025*eq(rng.standard_normal(len(t)),[460,3750])
            a=raised((t-onset)/min(.86,duration*.34))*raised((duration-t)/min(.97,duration*.39))
            arch=.85+.16*np.sin(np.pi*t/duration)+.05*np.sin(3.8*t+rng.uniform(0,TAU))
            y=v*a*arch*(tone+bow)/n**.52
            lay(self.bows,at,y,np.clip(pan+(j-(n-1)/2)*.46,-.85,.85))

    def pizz(self,at,midi,v):
        t=timeline(.91)
        f=freq(midi)
        phase=TAU*f*(t+.00052*(1-np.exp(-t*42)))
        x=sum((np.sin(phase*k)*np.sin(.22*np.pi*k)/k)*np.exp(-(4+.9*k)*t)
              for k in range(1,10))
        x+=.16*eq(self.rng.standard_normal(len(t)),[340,2600])*np.exp(-t*76)
        lay(self.plucks,at,x*raised(t/.0023)*raised((.9-t)/.26)*v,.18)

    def print_stem(self):
        piano=eq(eq(self.keys,45,'highpass'),5400,'lowpass')
        strings=eq(eq(self.bows,58,'highpass'),2860,'lowpass')
        dry=piano+.70*strings+.84*self.plucks
        x=room(dry,2.35,.023,3840,.265,self.rng)
        t=timeline(TOTAL)
        # Only the distant room sound should remain between the clock ticks.
        cut=raised((t-COUNT+.86)/.88)*raised((LANDINGS[0]-.055-t)/.48)
        x*=raised(t/.041)*raised((TOTAL-.06-t)/2.3)*(1-.925*cut)
        x=eq(x,43,'highpass')
        finish(x,'music.wav',-20.)

def score():
    band=Chamber()
    piano, bow, pizz = band.piano, band.bow, band.pizz
    r=band.rng.uniform
    # The small rising fourth returns in the final major-key cadence.
    pickup=[(.045,43,.71),(.091,50,.41),(.173,62,.72),(.89,67,.68),
            (1.83,69,.44),(2.27,70,.59),(3.18,67,.53),(3.92,62,.39)]
    for at,note,velo in pickup:
        piano(at*MOSCOW/5,note,velo,min(2.73,(5.-at)*MOSCOW/5+.1))
    bow(.2,43,.29,MOSCOW+.33)
    bow(.8,58,.14,MOSCOW-.44,pan=.36,n=1)
    bow(2.05,50,.21,MOSCOW-1.73,pan=.21)
    # Waltz notation: bass, afterbeats, right hand, bowed voicing. The
    # fractional beat values anticipate or delay the melody across the bass.
    book=[
      (39,(55,62),[(.10,70,.73),(1.53,69,.45),(2.14,67,.58)],(43,58)),
      (36,(51,58),[(.08,63,.68),(1.02,67,.47),(1.51,70,.5),(2.09,74,.61)],(48,55)),
      (38,(54,60),[(.03,72,.66),(1.51,69,.51),(2.06,66,.57)],(50,57)),
      (43,(53,58),[(.08,67,.72),(1.9,62,.52),(2.48,63,.39)],(46,55)),
      (44,(51,60),[(.08,67,.65),(.91,72,.59),(1.64,70,.46),(2.05,68,.48)],(51,60)),
      (38,(54,60),[(.09,69,.73),(1.13,67,.47),(1.98,66,.53),(2.58,62,.44)],(50,57))]
    crossing=[
      (43,(58,62),[(.11,67,.79),(1.14,69,.57),(2.2,70,.63)],(46,55,62)),
      (45,(53,60),[(.08,72,.55),(.55,74,.62),(1.5,72,.46),(2.17,69,.54)],(48,53,60)),
      (46,(53,62),[(.05,70,.78),(1.49,65,.57),(2.32,62,.42)],(50,57,65)),
      (39,(55,62),[(.09,63,.7),(1.12,67,.55),(1.63,69,.38),(2.08,70,.54)],(51,58,62)),
      (38,(54,60),[(.13,69,.71),(1.85,66,.47),(2.43,63,.46)],(45,54,60))]
    for begin,end,rows,full in [(MOSCOW,ODESSA,book,False),(ODESSA,BOARD,crossing,True)]:
        width=(end-begin)/len(rows)
        for i,(bass,inner,melody,chord) in enumerate(rows):
            here=begin+i*width
            beat=width/3
            piano(here,bass,.61 if full else .5,.93*width)
            if full or i>1:
                pizz(here+.012,bass,.38 if full else .28)
            for b in (1,2):
                if b==2 and i in (2,len(rows)-1):
                    continue
                for j,note in enumerate(inner):
                    piano(here+beat*b+j*.029+r(-.018,.018),note,.29 if b==1 else .21,.49)
            for b,note,v in melody:
                piano(here+b*beat+r(-.019,.019),note,v,.30+min(1.46,width-beat*b))
            for j,note in enumerate(chord):
                v=(.26,.17,.15)[j]*(1 if full else (.54+.067*i))
                bow(here-.27,note,v,width+.96,pan=(-.23,.28,-.36)[j],slide=-.43)
    # One bass pedal, an unsettled chromatic descent, a held breath.
    width=(COUNT-BOARD)/3
    for i,(bass,high,mid) in enumerate([(39,70,55),(40,69,55),(38,66,54)]):
        start=BOARD+i*width
        piano(start,bass,.61+i*.036,width)
        for j,note in enumerate([50,mid,60,mid,50,mid]):
            if i==2 and j>2: break
            pizz(start+.04+j*width/6,note,.44+.09*(j%2==0)+.05*i)
        piano(start+.083,high,.68,width*.9)
        bow(start-.37,bass+12,.32,width+.8,pan=.18)
        bow(start-.20,high-12,.19,width+.71,pan=-.37)
    bow(COUNT-1.19,38,.10,LANDINGS[0]-COUNT+1.32,n=1)
    # Captures land on three distinct harmonic changes. The score keeps a
    # short gap after each contact so the first sound is the wooden board.
    marks=[*LANDINGS[:3],LANDINGS[2]+(DRAW-LANDINGS[2])*.48,DRAW]
    turns=[
      (43,(50,58),[(0.,62,.73),(.35,67,.62),(.72,70,.53)]),
      (41,(48,57),[(0.,72,.66),(.55,69,.58),(.76,65,.47)]),
      (39,(46,55),[(0.,74,.75),(.39,70,.61),(.65,67,.54),(.83,62,.48)]),
      (41,(48,55),[(0.,63,.59),(.27,60,.48),(.44,65,.55),(.74,69,.54)])]
    for k,(bass,chord,theme) in enumerate(turns):
        start=marks[k]+.10
        length=marks[k+1]-marks[k]
        piano(start,bass,.76-k*.046,length)
        piano(start+.035,bass+12,.44,length*.83)
        for j,note in enumerate(chord):
            bow(start-.21,note,.28-j*.04,length+1.07,pan=-.25+.47*j)
        bow(start+.14,chord[-1]+12,.13,length+.51,pan=-.23,n=1)
        for pos,note,v in theme:
            piano(start+.09+pos*length,note,v,max(.41,(1-pos)*length))
    # The ninth resolves gently to the tonic in the last bar.
    width=(TOTAL-DRAW)/4
    final=[
      (34,(46,53,62),[(.065,65,.64),(.33,70,.63),(.62,72,.52),(.78,74,.56)]),
      (43,(50,58,65),[(.03,70,.60),(.42,69,.49),(.68,67,.54)]),
      (39,(51,55,62),[(.06,65,.6),(.33,63,.51),(.6,62,.44),(.75,60,.49)]),
      (34,(46,53,62),[(.045,60,.43),(.24,58,.58)])]
    for j,(bass,chord,melody) in enumerate(final):
        start = DRAW+j*width
        piano(start,bass,.67-.039*j,width+.23)
        for k,note in enumerate(chord):
            piano(start+.043*(k+1),note,.42-k*.048,width+.31)
            bow(start-.39,note,(.32,.22,.17)[k]*(1-j*.095),
                width+1.1,pan=(-.10,.26,-.41)[k],slide=.27)
        for pos,midi,v in melody:
            piano(start+width*pos,midi,v,max(.47,width*(1.05-pos)))
    band.print_stem()

def effects():
    """Four tick escapement, manuscript rustle, and captures on a wooden board."""
    rng=np.random.default_rng(19251935)
    fx=np.zeros((2,N))

    def noise(t,lo,hi):
        z=eq(rng.standard_normal(len(t)),[lo,hi])
        return z/np.std(z)

    def put(t,y,db,pan):
        lay(fx,t,y/np.max(np.abs(y))*amp(db),pan)

    def tick(at,which,db):
        t=timeline(.18)
        high=(1.055 if which%2 else .939)*rng.uniform(.992,1.007)
        x = .22*noise(t,300,6200)*np.exp(-220*t)
        for hz,g,tau in [(780,.24,.009),(1410,.51,.006),
                         (2710,.34,.007),(4880,.16,.005)]:
            x+=g*np.exp(-t/tau)*np.sin(TAU*high*hz*t)
        x*=raised(t/.00039)
        off=round(SR*(.009 if which%2 else .0055))
        x[off:]+=.51*x[:-off]
        put(at,x,db,.14)

    def knock(at,i,db):
        t=timeline(.4)
        profile=(.96,.90,1.2,1.,1.13,1.,1.1,1.08)
        scale=profile[i%len(profile)]*rng.uniform(.98,1.02)
        x=np.zeros_like(t)
        # Board resonance stays fixed, upper partials change with each piece.
        modes=[(155,.61,.043),(243,.42,.039),(439,.45,.021),
               (593*scale,.44,.023),(824*scale,.55,.018),
               (1429*scale,.36,.013),(2214*scale,.31,.015)]
        for hz,g,tau in modes:
            x+=g*np.sin(TAU*(hz*t+.071*(1-np.exp(-139*t)))+rng.uniform(-1,1))*np.exp(-t/tau)
        x+=.39*noise(t,110,690)*np.exp(-57*t)+.59*noise(t,490,5200)*np.exp(-365*t)
        x*=raised(t/.00072)
        off=round(SR*rng.uniform(.007,.010))
        x[off:]+=.22*x[:-off]
        put(at,x,db,-.11)
        scrape=noise(t,130,1590)*raised(t/.08)*raised((.13-t)/.048)
        put(at-.14,scrape,db-17,-.13)
        if i in (1,2,6,7):
            put(at-.112,x*.22*raised((.055-t)/.04),db-9,.08)

    def page(center,duration,db,pan):
        t=timeline(duration)
        u=t/duration
        swell=raised(u/.51)*raised((1-u)/.47)*(.8+.21*np.sin(TAU*(2*u+4*u*u)))
        x=.52*noise(t,130,1060)+.22*noise(t,790,3900)+u*.13*noise(t,1790,6410)
        x*=swell
        put(center-duration*.56,x,db,pan)

    page(MOSCOW,.49,-29,-.16)
    page(ODESSA,.41,-31,.13)
    page(BOARD,.28,-32,-.12)
    page(50.,.36,-32,.15)
    for j,at in enumerate(TICKS):
        tick(at,j,-19.+.76*j)
    for j,at in enumerate(LANDINGS):
        knock(at,j,(-12.9,-15.,-13.8,-19.,-18.8,-19.,-17.5,-17.2)[j])
    fx=room(fx,.61,.018,4550,.17,rng)
    finish(fx,'fx.wav')

if __name__ == '__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--only',choices=('fx','music'))
    which=cli.parse_args().only
    if which!='fx':
        score()
    if which!='music':
        effects()
