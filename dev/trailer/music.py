"""The trailer's music, made from sine waves and noise at 120 beats a minute so every cut lands on a beat. It uses the game's own
chord pattern, then mixes in the game's engine, tyres and chimes (from film.py cues). Writes dev/out/mix.wav."""
import pathlib, wave, numpy as np
OUT = pathlib.Path(__file__).resolve().parents[1] / "out"; R = 48000; N = R * 22; rng = np.random.default_rng(4); mus = np.zeros((N + 3 * R, 2)); wet = np.zeros_like(mus)
T = lambda d: np.arange(int(d * R)) / R; hz = lambda n: 220 * 2 ** (n / 12); tau = 2 * np.pi
def add(t, x, v, pan=0., send=.2):
    i = int(t * R); y = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * v; mus[i:i + len(y)] += y; wet[i:i + len(y)] += y * send
def band(x, lo, hi): X = np.fft.rfft(x); k = np.fft.rfftfreq(len(x), 1 / R) + 1e-9; return np.fft.irfft(X / np.sqrt((1 + (k / hi) ** 4) * (1 + (lo / k) ** 4)), len(x))
noise = lambda d, lo, hi: band(rng.standard_normal(int(d * R)), lo, hi)
def pluck(n, d=.9): t = T(d); p = tau * hz(n) * t; return (np.sin(p) + .3 * np.sin(2.01 * p) * np.exp(-t * 9) + .15 * np.sin(3 * p) * np.exp(-t * 16)) * np.exp(-t * 6) * np.minimum(1, t * 400) * np.minimum(1, (d - t) * 50)
def bass(n, d=.45): t = T(d); p = tau * hz(n) * t; return np.tanh(1.8 * (np.sin(p) + .4 * np.sin(2 * p))) * np.exp(-t * 3.5) * np.minimum(1, t * 250) * np.minimum(1, (d - t) * 40)
def pad(n, d): t = T(d); return sum(np.sin(tau * hz(n + c) * t * k + c * 9) / k ** 1.6 for c in (-.07, 0, .06) for k in (1, 2, 3)) / 3 * np.minimum(1, t * 5) * np.minimum(1, (d - t) * 3)
def kick(): t = T(.32); return np.sin(tau * (47 * t + 4.6 * (1 - np.exp(-t * 28)))) * np.exp(-t * 11) * np.minimum(1, (.32 - t) * 60)
def taiko(): t = T(.6); return np.sin(tau * (62 * t + 2.2 * (1 - np.exp(-t * 18)))) * np.exp(-t * 7) * np.minimum(1, (.6 - t) * 30) + .25 * noise(.6, 150, 900) * np.exp(-t * 40)
def clap(): t = T(.2); return noise(.2, 900, 5000) * np.exp(-t * 24)
def hat(): t = T(.05); return noise(.05, 7000, 16000) * np.exp(-t * 80)
def rise(d): t = T(d); return noise(d, 500, 5000) * (t / d) ** 3 * np.minimum(1, (d - t) * 200)
SC = [0, 3, 5, 7, 10, 12, 15, 17]
def bar(t0, root, L, beats=2):
    """One second of music. L: how much of the band plays, as the flame does in the game."""
    for i in range(beats * 4):
        t = t0 + i * .125; g = i + int(t0) * 8
        if L > 2 or i in (0, 3, 6): add(t, pluck(root + SC[(g * 5 + (2 if i > 3 else 0)) % 8] + (12 if L > 3 and i % 4 == 2 else 0)), .13 + .015 * L, .5 * (-1) ** i, .4)
        if L > 1 and i in (0, 4, 5): add(t, bass(root - 24 + (12 if i == 5 else 0), .24 if i > 3 else .45), .26, 0, .03)
        if L > 1 and i % 4 == 0: add(t, kick(), .5, 0, .02)
        if L > 2 and i % 4 == 2: add(t, clap(), .13, .1, .25)
        if L > 2 and i % 2 == 1: add(t, hat(), .11, -.3, .05)
        if L > 3 and i in (3, 6): add(t, taiko(), .24, .2, .2)
    for n in (0, 7, 15): add(t0, pad(root + n - 12, beats / 2 + .1), .035 + .008 * L, .3 * (n - 7) / 7, .4)
bar(0, 0, 4); add(0, taiko(), .4)
bar(1, 0, 1); bar(2, 0, 1); bar(3, -4, 1); add(1.33, pluck(12, 1.4), .2, 0, .6); [add(3.5 + i * .125, taiko(), .10 + .05 * i, 0, .2) for i in range(4)]
bar(4, 0, 2); bar(5, -4, 2); bar(6, 3, 2.5); add(6.4, rise(.6), .12)
bar(7, 0, 3); bar(8, -4, 3); bar(9, 3, 3); bar(10, -2, 4); add(10.3, rise(.7), .16)
t = T(1.6); add(11, np.sin(tau * (38 * t + 5 * (1 - np.exp(-t * 6)))) * np.exp(-t * 2.4) * np.minimum(1, (1.6 - t) * 9), .6, 0, .3)          # the crash: the band stops
[add(11, pad(n, 2), .035, 0, .6) for n in (-12, -11.9, -5)]; [add(s, kick(), v, 0, .1) for s, v in ((12, .3), (12.17, .18))]; [add(12.5 + i * .0625, taiko(), .05 + .035 * i, 0, .2) for i in range(8)]; add(12.3, rise(.7), .2)
bar(13, 0, 4); bar(14, -4, 4); bar(15, 3, 4); add(15.4, rise(.6), .12); [add(s, taiko(), .4, 0, .2) for s in (13, 14, 15)]
for i, (root, L) in enumerate(((-4, 1), (3, 1), (-2, 2))): bar(16 + i, root, L); add(16 + i, bass(root - 24, .9), .2)
[add(16 + i * .25, pluck(SC[min(7, i // 2 + (i % 2) * 2)] + 12, 1.1), .06 + .006 * i, .5 * (-1) ** i, .6) for i in range(12)]; add(18.2, rise(.8), .16)
add(19, taiko(), .55, 0, .3); add(19, kick(), .5); add(19, bass(-24, 1.6), .32); [add(19, pad(n, 2.9), .06, n / 30, .5) for n in (-12, -5, 0, 4, 7)]; [add(19 + i * .125, pluck(n, 1.6), .17, -.5 + i * .25, .6) for i, n in enumerate((0, 4, 7, 12, 16))]; add(20.5, pluck(24, 1.4), .09, .2, .7)
d = T(1.3); ir = np.stack([noise(1.3, 200, 4500), noise(1.3, 200, 4500)], 1) * (np.exp(-d * 4.5) * np.minimum(1, d * 80))[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); L = len(wet) + len(d)
m = (mus + np.fft.irfft(np.fft.rfft(wet, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:len(mus)])[:N]; m /= abs(m).max()
g = np.frombuffer((OUT / "game.pcm").read_bytes(), "<i2").reshape(-1, 2) / 32768; rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
g = g * 10 ** ((rms(m) - 9 - rms(g[:16 * R])) / 20); s = np.ones(N); s[int(11 * R):int(12.6 * R)] = 1.8; s[16 * R:19 * R] = np.linspace(1, .3, 3 * R); s[19 * R:] = 0; s = np.convolve(s, np.ones(2400) / 2400, "same")   # softly underneath, but the crash is heard
o = m + g * s[:, None]; o = np.tanh(o * 1.25); o *= .84 / abs(o).max(); o[:144] *= np.linspace(0, 1, 144)[:, None]; k = int(.8 * R); o[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.3
w = wave.open(str(OUT / "mix.wav"), "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(R); w.writeframes((o * 32767).astype("<i2").tobytes()); w.close()
print("music", round(rms(m), 1), "dB, game under it", round(rms(g[:16 * R]), 1), "dB, peak", round(20 * np.log10(abs(o).max()), 2)); print("each second", [round(rms(o[i * R:(i + 1) * R])) for i in range(22)])
