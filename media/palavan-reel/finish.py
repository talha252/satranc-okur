"""Assemble a 60 s Palavan film with optional dialogue. Inputs and exports live in output/."""
from pathlib import Path
import subprocess as sp
import json
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.ndimage import uniform_filter1d

root = Path(__file__).resolve().parent
out = root / "output"
rate = 48000
samples = rate * 60
def amp(db):
    return 10 ** (db / 20)

def load(name, channels):
    data = sp.check_output(["ffmpeg", "-v", "error", "-i", str(out/name), "-ar", str(rate),
                            "-ac", str(channels), "-f", "f32le", "-"])
    return np.frombuffer(data, dtype="<f4").reshape(samples, channels)

def master(x, name):
    # Measure loudness first. Keep musical dynamics and leave room for AAC overshoot.
    cmd = ["ffmpeg","-v","info","-nostats","-nostdin","-y","-f","f32le","-ar",str(rate),
           "-ac","2","-i","pipe:0"]
    pcm = x.astype("<f4").tobytes()
    result = sp.run(cmd + ["-af","loudnorm=I=-15.5:TP=-2:print_format=json","-f","null","-"],
                    check=True, input=pcm, stderr=sp.PIPE).stderr.decode()
    stats = json.loads(result[result.rindex("{"):result.rindex("}")+1])
    gain = min(-15.5 - float(stats["input_i"]), -2.0 - float(stats["input_tp"]))
    print(name, stats["input_i"], "LUFS before trim,", round(gain,2), "dB trim", flush=True)
    sp.run(cmd + ["-loglevel","error","-af",f"volume={gain}dB","-c:a","pcm_s24le",str(out/name)],
           check=True,input=pcm)

music, fx = load("music.wav",2), load("fx.wav",2)
master(music + fx*amp(3), "Dokuz-Yil-ME.wav")
if (out/"voice.wav").exists():
    voice = load("voice.wav",1)[:,0].astype(float)
    # Light presence lift, short RMS compressor with smoothing.
    voice += .15*sosfilt(butter(2,[1500,4100],"bandpass",fs=rate,output="sos"), voice)
    rms = np.sqrt(np.maximum(1e-10,uniform_filter1d(voice**2,2400)))
    voice *= uniform_filter1d(np.minimum(1, (.135/rms)**.45), 1440)
    voice = .75*np.tanh(voice*1.72)
    # Bring the waltz forward for the puzzle and the final cadence.
    t = np.arange(samples)/rate
    duck = np.zeros(samples)
    for start,stop,*_ in json.loads((root/"script.json").read_text()):
        window = np.interp(t,[start-.28,start,stop,stop+.55],[0,1,1,0])
        duck = np.maximum(duck,window)
    bed = np.interp(t,[0,34,37.7,38.05,57.5,58.6],[-2,-2,0,-2,-2,2])
    total = voice[:,None] + music * amp(bed - 7.5*duck)[:,None] + fx
    master(total, "mix.wav")
    sp.run(["ffmpeg","-loglevel","error","-y","-i",str(out/"video.mp4"),"-i",str(out/"mix.wav"),
            "-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","224k",
            "-metadata:s:a:0","language=tur","-movflags","+faststart",str(out/"Selim-Palavan-Reel-TR.mp4")],check=True)
