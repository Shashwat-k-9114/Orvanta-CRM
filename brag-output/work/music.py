# Soundtrack for the Orvanta brag video: 120 BPM, C major, C-Am-F-G, all parts on one beat grid from t=0.
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR, DUR, BPM = 48000, 23.0, 120
BEAT = 60 / BPM
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)

def hz(m): return 440 * 2 ** ((m - 69) / 12)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def place(sig, at, gain=1.0, pan=0.0):
    i = int(round(at * SR)); j = min(N, i + len(sig))
    if i >= N: return
    s = sig[: j - i] * gain
    L[i:j] += s * np.sqrt(0.5 * (1 - pan)) * 1.414; R[i:j] += s * np.sqrt(0.5 * (1 + pan)) * 1.414

# chords per 2 s bar (MIDI root, triad)
C, Am, F, G = (48, [60, 64, 67]), (45, [57, 60, 64]), (41, [57, 60, 65]), (43, [55, 59, 62])
BARS = [C, Am, F, G, C, Am, F, G, C, G, C, C]
def chord_at(x): return BARS[min(int(x // (4 * BEAT)), len(BARS) - 1)]

# sidechain from the kick
kicks = [k * BEAT for k in range(int(22.0 / BEAT) + 1)]
duck = np.ones(N)
for k in kicks:
    i = int(k * SR); seg = np.arange(N - i) / SR
    duck[i:] = np.minimum(duck[i:], 1 - 0.45 * np.exp(-seg / 0.11))

# --- kick
def kick():
    n = int(0.32 * SR); x = np.arange(n) / SR
    f = 45 + 85 * np.exp(-x / 0.035)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / 0.11)
for k in kicks: place(kick(), k, 0.55 if k < 4 else 0.75)

# --- clap on 2 and 4, from bar 2
def clap():
    n = int(0.22 * SR); x = np.arange(n) / SR
    return bp(rng.standard_normal(n), 900, 2600) * (np.exp(-x / 0.06) + 0.5 * np.exp(-((x - 0.012) / 0.004) ** 2))
for b in range(int(4 / BEAT), int(22 / BEAT)):
    if b % 2 == 1: place(clap(), b * BEAT, 0.22)

# --- hats on the off-beat 8ths
def hat(d=0.035):
    n = int(0.08 * SR); x = np.arange(n) / SR
    return hp(rng.standard_normal(n), 7000) * np.exp(-x / d)
for b in range(int(22.5 / BEAT)):
    place(hat(), b * BEAT + BEAT / 2, 0.07 if b * BEAT < 4 else 0.1, 0.3)
    if b * BEAT >= 4: place(hat(0.015), b * BEAT, 0.04, -0.3)

# --- pad: detuned saws, low-passed, whole track, ducked
pad = np.zeros(N)
for bar, (root, triad) in enumerate(BARS):
    a, e = bar * 4 * BEAT, min(DUR, (bar + 1) * 4 * BEAT + 0.05)
    i, j = int(a * SR), int(e * SR); x = np.arange(j - i) / SR
    env = np.minimum(1, x / 0.25) * np.minimum(1, (e - a - x) / 0.15 + 0.0001)
    if bar == len(BARS) - 1: env = np.minimum(1, x / 0.05) * np.exp(-x / 0.6)
    s = np.zeros(j - i)
    for m in triad:
        for det in (-0.12, 0.12):
            ph = 2 * np.pi * hz(m) * (1 + det / 100) * x
            s += sum(np.sin(k * ph) / k for k in range(1, 6))
    pad[i:j] += s * env
pad = lp(pad, 1800) * 0.035 * duck
L += pad; R += pad

# --- bass from 2 s: root 8ths, octave bounce
bass = np.zeros(N)
for b8 in range(int(2 / (BEAT / 2)), int(22 / (BEAT / 2))):
    at = b8 * BEAT / 2; root = chord_at(at)[0]
    m = root - 12 + (12 if b8 % 4 == 3 else 0)
    n = int(0.24 * SR); x = np.arange(n) / SR
    ph = 2 * np.pi * hz(m) * x
    s = (np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph)) * np.exp(-x / 0.18) * np.minimum(1, x / 0.004)
    i = int(at * SR); bass[i:i + n] += s[: max(0, min(n, N - i))]
bass = lp(bass, 900) * 0.32 * duck
L += bass; R += bass

# --- pluck arpeggio 4–19 s, then resolving phrase
def pluck(m, d=0.28, g=1.0):
    n = int(0.6 * SR); x = np.arange(n) / SR; f = hz(m)
    s = (np.sin(2 * np.pi * f * x) + 0.4 * np.sin(4 * np.pi * f * x) * np.exp(-x / 0.05)) * np.exp(-x / d) * np.minimum(1, x / 0.002)
    return s * g
PAT = [0, 1, 2, 1, 2, 0, 1, 2]
for b8 in range(int(4 / (BEAT / 2)), int(19 / (BEAT / 2))):
    at = b8 * BEAT / 2; triad = chord_at(at)[1]
    place(pluck(triad[PAT[b8 % 8]] + 12, 0.22), at, 0.09, 0.25 if b8 % 2 else -0.25)
for k, m in enumerate([79, 76, 74, 72]):  # outro phrase G5 E5 D5 C5 on beats from 20 s
    place(pluck(m, 0.5), 20 + k * BEAT, 0.12)
place(pluck(72, 1.2), 22.0, 0.11); place(pluck(76, 1.2), 22.0, 0.08, 0.3); place(pluck(79, 1.2), 22.0, 0.08, -0.3)

# --- hook: the four words pop as C5 E5 G5 C6 plucks
for k, m in enumerate([72, 76, 79, 84]): place(pluck(m, 0.35), 0.5 + k * BEAT, 0.11)

# --- sound effects, in key and on the grid
def whoosh(d=0.45):
    n = int(d * SR); x = np.arange(n) / SR
    noise = rng.standard_normal(n); out = np.zeros(n); seg = n // 8
    for k in range(8):
        f0 = 400 + 3000 * (k / 8) ** 2
        out[k * seg:(k + 1) * seg] = bp(noise, f0, f0 * 1.8)[k * seg:(k + 1) * seg]
    return out * (x / d) ** 2
for cut in (3.0, 7.0, 12.5, 17.0, 19.0):
    w = whoosh(); place(w, cut - len(w) / SR, 0.12)
def beep(m):
    n = int(0.12 * SR); x = np.arange(n) / SR
    return np.sin(2 * np.pi * hz(m) * x) * np.exp(-x / 0.05) * np.minimum(1, x / 0.003)
for at, m in zip((13.5, 14.0, 14.5, 15.0), (84, 79, 84, 79)): place(beep(m), at, 0.10, 0.2)
def click():
    n = int(0.03 * SR); x = np.arange(n) / SR
    return bp(rng.standard_normal(n), 2000, 6000) * np.exp(-x / 0.006)
for at in (9.5, 11.0, 15.5, 16.0): place(click(), at, 0.16)
def chime(ms, d=1.4):
    n = int(2.0 * SR); x = np.arange(n) / SR
    return sum(np.sin(2 * np.pi * hz(m) * x) * (1 / (1 + i)) for i, m in enumerate(ms)) * np.exp(-x / d) * np.minimum(1, x / 0.004)
place(chime([84, 88]), 16.0, 0.06, 0.1)          # "Bill saved"
place(chime([72, 76, 79, 84], 1.8), 19.0, 0.07)  # outro
place(chime([79, 84]), 9.5, 0.04, -0.2)          # WhatsApp pop

# --- master: gentle low-cut, soft clip, fade the tail, normalise
mix = np.stack([hp(L, 30), hp(R, 30)], 1)
mix = np.tanh(mix * 1.3) / np.tanh(1.3)
tail = int(0.25 * SR); mix[-tail:] *= np.linspace(1, 0, tail)[:, None]
mix *= 0.89 / np.max(np.abs(mix))
wavfile.write('audio.wav', SR, (mix * 32767).astype(np.int16))
print('peak ok, seconds', len(mix) / SR)
