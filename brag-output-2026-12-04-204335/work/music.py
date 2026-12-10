# Soundtrack for the Orvanta video: 120 BPM, F major (F - C - Dm - Bb), 22 s.
# Music and effects share one beat grid counted from frame 0.
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
import wave, sys

SR = 48000
DUR = 22.0
N = int(SR * DUR)
BEAT = 0.5
rng = np.random.default_rng(7)

def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def bus(): return np.zeros(N)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)

def env(n, a, d, s, r, hold):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), 1.0)
    dec = np.clip((t - a) / max(d, 1e-4), 0, 1)
    e = np.where(t >= a, 1 - (1 - s) * dec, e)
    rel = np.clip((t - hold) / max(r, 1e-4), 0, 1)
    return e * (1 - rel)

def put(b, t0, sig, g=1.0):
    i = int(round(t0 * SR))
    if i >= N: return
    j = min(N, i + len(sig))
    b[i:j] += sig[: j - i] * g

CH = {  # bar -> (bass midi, chord voicing)
    0: (41, [53, 57, 60, 65]),  # F
    1: (36, [52, 55, 60, 64]),  # C
    2: (38, [50, 53, 57, 62]),  # Dm
    3: (34, [50, 53, 58, 62]),  # Bb
}
def chord_at(t): return CH[int(t // 2) % 4]

pad, bass, keys, kick, hats, clap, fx = bus(), bus(), bus(), bus(), bus(), bus(), bus()

# --- pad: detuned saws, soft filtered, one chord per bar
for bar in range(11):
    t0 = bar * 2.0
    _, notes = chord_at(t0)
    n = int(2.3 * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for m in notes:
        for det in (-0.08, 0.08):
            f = hz(m + det)
            s += 2 * ((t * f) % 1) - 1
    cutoff = 900 if bar < 1.5 else 1600
    s = lp(s, cutoff, 2) * env(n, 0.25, 0.4, 0.8, 0.35, 1.95)
    put(pad, t0, s, 0.05 if t0 < 3 else 0.042)

# --- keys: soft bell pluck arpeggio on 8ths (chord tones, up an octave)
for k in range(88):
    t0 = k * 0.25
    if t0 >= 21.0: break
    _, notes = chord_at(t0)
    pattern = [0, 2, 1, 3, 2, 1, 3, 2]
    m = notes[pattern[k % 8]] + 12
    n = int(0.6 * SR); t = np.arange(n) / SR
    s = (np.sin(2 * np.pi * hz(m) * t) + 0.25 * np.sin(2 * np.pi * hz(m) * 2.01 * t)) * np.exp(-t * 7)
    g = 0.05 if t0 < 3 else 0.035
    if 15.0 <= t0 < 19.0: g *= 0.7  # make room for the typing
    put(keys, t0, s, g * (1.0 if k % 2 == 0 else 0.7))

# --- drums from the drop at 3.0 to 21.0
def kick_hit(g=1.0):
    n = int(0.45 * SR); t = np.arange(n) / SR
    f = 46 + 90 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 7.5) * g
def hat_hit():
    n = int(0.08 * SR); t = np.arange(n) / SR
    return hp(rng.standard_normal(n), 7000, 2) * np.exp(-t * 60)
def clap_hit():
    n = int(0.25 * SR); t = np.arange(n) / SR
    s = bp(rng.standard_normal(n), 900, 3200, 2)
    e = np.exp(-t * 22) + 0.6 * np.exp(-np.maximum(t - 0.012, 0) * 40) * (t > 0.012)
    return s * e
b = 6
while b * BEAT < 21.0 - 1e-6:
    t0 = b * BEAT
    put(kick, t0, kick_hit(1.15 if b == 6 or b == 38 else 1.0), 0.55)
    if t0 >= 7.0 and t0 < 19.0:
        put(hats, t0 + 0.25, hat_hit(), 0.07)
        if b % 2 == 1: put(clap, t0, clap_hit(), 0.11)
    b += 1

# --- bass: root on the off-beat 8ths, warm sine + a touch of saw
for k in range(12, 84):
    t0 = k * 0.25
    if t0 >= 21.0: break
    if k % 2 == 0: continue
    root, _ = chord_at(t0)
    n = int(0.22 * SR); t = np.arange(n) / SR
    f = hz(root)
    s = np.sin(2 * np.pi * f * t) + 0.18 * lp(2 * ((t * f) % 1) - 1, 600)
    put(bass, t0, s * env(n, 0.005, 0.1, 0.6, 0.05, 0.17), 0.2)
# downbeat sub under the drop and the final chord
for t0, root in ((3.0, 36), (19.0, 41)):
    n = int(1.6 * SR); t = np.arange(n) / SR
    put(bass, t0, np.sin(2 * np.pi * hz(root) * t) * np.exp(-t * 2.2), 0.22)

# --- effects, in key, on the grid
def ping(m, g, dec=9):
    n = int(0.7 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * hz(m) * t) + 0.3 * np.sin(2 * np.pi * hz(m) * 3 * t) * np.exp(-t * 20)) * np.exp(-t * dec) * g
# ledger rows on beats 1-4 (C major chord tones over the C bar, F before)
for t0, m in ((0.5, 72), (1.0, 77), (1.5, 79), (2.0, 76)): put(fx, t0, ping(m, 0.05), 1)
# trade swaps 8..14: chord tones climbing
for i, t0 in enumerate(np.arange(8.0, 15.0, 1.0)):
    _, notes = chord_at(t0)
    put(fx, t0, ping(notes[i % 4] + 24, 0.03, 12), 1)
# WhatsApp tap and the Hindi toggle
put(fx, 15.5, ping(84, 0.035, 18), 1)
put(fx, 17.0, ping(81, 0.035, 18), 1)
# typing: soft muted ticks on the 16th grid while the message types
t0 = 15.625
while t0 < 16.55:
    n = int(0.03 * SR); t = np.arange(n) / SR
    put(fx, t0, bp(rng.standard_normal(n), 2500, 5000) * np.exp(-t * 180), 0.035)
    t0 += 0.125
# low filtered whooshes into each cut (end exactly on the cut)
for cut in (3.0, 7.0, 15.0, 19.0):
    L = 0.6; n = int(L * SR); t = np.arange(n) / SR
    s = rng.standard_normal(n)
    s = lp(s, 1800) * (t / L) ** 2.2 * np.where(t > L - 0.02, (L - t) / 0.02, 1)
    put(fx, cut - L, s, 0.045)

# --- mix
dry = pad + keys * 1.0 + bass + kick + hats + clap + fx
# shared room: short decaying-noise reverb on pad, keys and fx
ir_n = int(1.1 * SR); ir_t = np.arange(ir_n) / SR
ir = lp(rng.standard_normal(ir_n), 5000) * np.exp(-ir_t * 4.5); ir /= np.sqrt(np.sum(ir ** 2))
send = pad * 0.5 + keys * 0.9 + fx * 0.9 + clap * 0.4
wetL = fftconvolve(send, ir)[:N]
ir2 = np.roll(ir, 97)
wetR = fftconvolve(send, ir2)[:N]
# sidechain duck on the pad/keys from the kick
duck = np.ones(N)
b = 6
while b * BEAT < 21.0:
    i = int(b * BEAT * SR); n = int(0.3 * SR); t = np.arange(n) / SR
    j = min(N, i + n); duck[i:j] = np.minimum(duck[i:j], 1 - 0.35 * np.exp(-t * 12)[: j - i]); b += 1
music_l = (pad + keys) * duck + bass + kick + hats * 0.9 + clap + fx + wetL * 0.22 * duck
music_r = (pad + keys) * duck + bass + kick + hats * 1.1 + clap + fx + wetR * 0.22 * duck
mix = np.stack([music_l, music_r], 1)
mix = hp(mix.T, 28, 2).T
# end: gentle fade over the last 0.6 s
fade = np.ones(N); k = int(0.6 * SR); fade[-k:] = np.linspace(1, 0, k) ** 1.5
mix *= fade[:, None]
# bus glue: soft saturation, then peak to -1 dBFS
mix = np.tanh(mix * 1.6) / 1.6
mix *= 10 ** (-1 / 20) / np.max(np.abs(mix))
rms = np.sqrt(np.mean(mix ** 2)); print('rms dBFS', round(20 * np.log10(rms), 1))
out = (mix * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(out.tobytes())
