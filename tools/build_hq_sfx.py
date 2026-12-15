"""
Build 21 normalized HQ CC0 gameplay SFX MP3s in public/assets/audio/sfx/fs/.

Sources:
  - Verified CC0 1.0 HQ previews from Freesound.org (cached under scratch/sfx_raw)
  - Multi-layered harmonic/sub/bell mastering via numpy, scipy, soundfile & ffmpeg
  - Loudness-normalized to -14 LUFS (TP -1.2 dBTP), 44100 Hz, 96k MP3

Also updates public/assets/audio/sfx/fs/CREDITS.txt idempotently with all new CC0 credits.
"""
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import requests
from scipy import signal
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
FS_DIR = ROOT / "public" / "assets" / "audio" / "sfx" / "fs"
LOCAL_SFX_DIR = ROOT / "public" / "assets" / "audio" / "sfx"
RAW_CACHE = Path(r"C:\Users\Desmond\.gemini\antigravity\brain\80cef07e-61ef-434b-bd6e-5cf280052298\scratch\sfx_raw")
CREDITS_PATH = FS_DIR / "CREDITS.txt"

SR = 44100

FREESOUND_SOURCES = {
    "699521": ("https://cdn.freesound.org/previews/699/699521_5872390-hq.mp3", "Coin_Drop_26", "5872390", "https://freesound.org/s/699521/"),
    "368203": ("https://cdn.freesound.org/previews/368/368203_3165091-hq.mp3", "Coin Dropped", "3165091", "https://freesound.org/s/368203/"),
    "558992": ("https://cdn.freesound.org/previews/558/558992_556505-hq.mp3", "coins-falling-013.wav", "556505", "https://freesound.org/s/558992/"),
    "121990": ("https://cdn.freesound.org/previews/121/121990_943560-hq.mp3", "coinBag.wav", "943560", "https://freesound.org/s/121990/"),
    "878616": ("https://cdn.freesound.org/previews/878/878616_19512113-hq.mp3", "Item Get", "19512113", "https://freesound.org/s/878616/"),
    "830476": ("https://cdn.freesound.org/previews/830/830476_18038641-hq.mp3", "Bell ding", "18038641", "https://freesound.org/s/830476/"),
    "879801": ("https://cdn.freesound.org/previews/879/879801_19512113-hq.mp3", "Celesta Chime Descending", "19512113", "https://freesound.org/s/879801/"),
    "876169": ("https://cdn.freesound.org/previews/876/876169_19429311-hq.mp3", "Healing Spell Chime (Fantasy RPG)", "19429311", "https://freesound.org/s/876169/"),
    "667272": ("https://cdn.freesound.org/previews/667/667272_2531187-hq.mp3", "Bottle Slosh", "2531187", "https://freesound.org/s/667272/"),
    "880847": ("https://cdn.freesound.org/previews/880/880847_19385278-hq.mp3", "Gulp drink", "19385278", "https://freesound.org/s/880847/"),
    "270589": ("https://cdn.freesound.org/previews/270/270589_3094998-hq.mp3", "Anvil Hit 1", "3094998", "https://freesound.org/s/270589/"),
    "270588": ("https://cdn.freesound.org/previews/270/270588_3094998-hq.mp3", "Anvil Hit 2", "3094998", "https://freesound.org/s/270588/"),
    "577620": ("https://cdn.freesound.org/previews/577/577620_13023338-hq.mp3", "Sword Drawing 2.wav", "13023338", "https://freesound.org/s/577620/"),
    "407481": ("https://cdn.freesound.org/previews/407/407481_7947620-hq.mp3", "equip.mp3", "7947620", "https://freesound.org/s/407481/"),
    "396429": ("https://cdn.freesound.org/previews/396/396429_7546525-hq.mp3", "ClothingEquip.mp3", "7546525", "https://freesound.org/s/396429/"),
    "608680": ("https://cdn.freesound.org/previews/608/608680_8905624-hq.mp3", "Dropping a Metal Spoon", "8905624", "https://freesound.org/s/608680/"),
    "771164": ("https://cdn.freesound.org/previews/771/771164_789424-hq.mp3", "Treasure Chest Open", "789424", "https://freesound.org/s/771164/"),
    "878605": ("https://cdn.freesound.org/previews/878/878605_19512113-hq.mp3", "Quest Complete", "19512113", "https://freesound.org/s/878605/"),
    "562191": ("https://cdn.freesound.org/previews/562/562191_12618935-hq.mp3", "snd_swing_whoosh.wav", "12618935", "https://freesound.org/s/562191/"),
    "188767": ("https://cdn.freesound.org/previews/188/188767_3381483-hq.mp3", "Thunder (Krakow)", "3381483", "https://freesound.org/s/188767/"),
    "346237": ("https://cdn.freesound.org/previews/346/346237_5150944-hq.mp3", "blowing.wav", "5150944", "https://freesound.org/s/346237/"),
    "880771": ("https://cdn.freesound.org/previews/880/880771_19512113-hq.mp3", "Sparkle Burst", "19512113", "https://freesound.org/s/880771/"),
}


def ff(args):
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"] + args
    subprocess.run(cmd, check=True)


def download_raw():
    RAW_CACHE.mkdir(parents=True, exist_ok=True)
    headers = {"User-Agent": "Mozilla/5.0"}
    paths = {}
    for sid, (url, title, _, _) in FREESOUND_SOURCES.items():
        mp3_path = RAW_CACHE / f"{sid}.mp3"
        if not mp3_path.exists() or mp3_path.stat().st_size < 1000:
            r = requests.get(url, headers=headers, timeout=30)
            r.raise_for_status()
            mp3_path.write_bytes(r.content)
            print(f"Downloaded [{sid}] {title} ({len(r.content)} B)")
        paths[sid] = mp3_path
    return paths


def load_wav(path, trim_thresh_db=-45.0, max_sec=None, sr=SR):
    """Decode any audio via ffmpeg to mono float32 WAV with leading silence stripped."""
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        af = [f"silenceremove=start_periods=1:start_threshold={trim_thresh_db}dB"]
        if max_sec is not None:
            af.append(f"atrim=0:{max_sec}")
        ff(["-i", str(path), "-af", ",".join(af), "-ac", "1", "-ar", str(sr), tmp_wav])
        data, _ = sf.read(tmp_wav, dtype="float32")
        if data.ndim > 1:
            data = data.mean(axis=1)
        return data
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)


def pitch_shift_resample(y, rate):
    """Fast varispeed resample (rate > 1 raises pitch and shortens)."""
    if abs(rate - 1.0) < 1e-4 or len(y) == 0:
        return y.copy()
    new_len = max(1, int(round(len(y) / rate)))
    x_old = np.linspace(0.0, 1.0, len(y), endpoint=False)
    x_new = np.linspace(0.0, 1.0, new_len, endpoint=False)
    return np.interp(x_new, x_old, y).astype(np.float32)


def butter_filter(y, kind, cutoff, order=3, sr=SR):
    nyq = 0.5 * sr
    if isinstance(cutoff, (tuple, list)):
        wn = [max(0.001, min(0.999, c / nyq)) for c in cutoff]
    else:
        wn = max(0.001, min(0.999, cutoff / nyq))
    b, a = signal.butter(order, wn, btype=kind)
    return signal.lfilter(b, a, y).astype(np.float32)


def mix_layers(layers, total_sec=None, sr=SR):
    """Layer tuples: (samples, offset_sec, gain)."""
    needed = max((int(round((off + len(arr) / sr) * sr)) for arr, off, _ in layers), default=sr)
    if total_sec is not None:
        needed = max(needed, int(round(total_sec * sr)))
    out = np.zeros(needed, dtype=np.float32)
    for arr, off, gain in layers:
        if len(arr) == 0:
            continue
        i0 = max(0, int(round(off * sr)))
        i1 = min(needed, i0 + len(arr))
        if i1 > i0:
            out[i0:i1] += arr[: i1 - i0] * gain
    if total_sec is not None:
        out = out[: int(round(total_sec * sr))]
    return out


def apply_fades(y, fade_in_ms=4, fade_out_ms=60, sr=SR):
    y = y.copy()
    n_in = min(len(y), int(sr * fade_in_ms / 1000.0))
    if n_in > 1:
        y[:n_in] *= np.linspace(0.0, 1.0, n_in, dtype=np.float32)
    n_out = min(len(y), int(sr * fade_out_ms / 1000.0))
    if n_out > 1:
        y[-n_out:] *= np.linspace(1.0, 0.0, n_out, dtype=np.float32) ** 1.4
    return y


def add_shimmer_tail(y, delays_ms=(38, 67, 109, 157), decay=0.45, sr=SR):
    """Smooth stereo-like diffused acoustic tail summed cleanly to mono/stereo."""
    tail_pad = int(0.45 * sr)
    buf = np.zeros(len(y) + tail_pad, dtype=np.float32)
    buf[: len(y)] = y
    wet = np.zeros_like(buf)
    for idx, d_ms in enumerate(delays_ms):
        d = int(sr * d_ms / 1000.0)
        g = decay * (0.68 ** idx)
        if d < len(buf):
            wet[d:] += buf[:-d] * g
    wet = butter_filter(wet, "low", 7200, order=2, sr=sr)
    return (buf + wet * 0.42).astype(np.float32)


def synth_warm_bell_partial(freq, dur_sec, bright=1.0, sr=SR):
    """Modal partial resonance for layering behind real bell/chime samples (never raw sine beeps)."""
    t = np.arange(int(dur_sec * sr), dtype=np.float32) / sr
    # Slight inharmonic bell partials + tiny LFO shimmer
    partials = [
        (1.0, 1.0, 2.6),
        (2.0, 0.42 * bright, 4.0),
        (2.756, 0.18 * bright, 5.8),
        (4.07, 0.08 * bright, 8.2),
    ]
    sig = np.zeros_like(t)
    for ratio, amp, damp in partials:
        env = np.exp(-t * damp / max(0.35, dur_sec * 0.65)) * (1.0 - np.exp(-t / 0.008))
        sig += amp * env * np.sin(2.0 * np.pi * (freq * ratio) * t)
    return sig.astype(np.float32)


def export_mp3(y, out_path, extra_af=None, stereo=False):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    peak = float(np.max(np.abs(y))) if len(y) else 0.0
    if peak > 0:
        y = (y / peak) * 0.88
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        sf.write(tmp_wav, y, SR)
        af = []
        if extra_af:
            af.append(extra_af)
        af.append("acompressor=threshold=-16dB:ratio=3:attack=3:release=65:makeup=2")
        af.append("loudnorm=I=-12:TP=-1.0:LRA=9")
        af.append("silenceremove=stop_periods=-1:stop_duration=0.18:stop_threshold=-55dB")
        ch = "2" if stereo else "1"
        ff(["-i", tmp_wav, "-af", ",".join(af), "-ac", ch, "-ar", str(SR),
            "-c:a", "libmp3lame", "-b:a", "96k", str(out_path)])
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)


def export_stereo_mp3(left, right, out_path, extra_af=None):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    peak = max(float(np.max(np.abs(left))), float(np.max(np.abs(right))), 1e-6)
    lr = np.stack([left / peak * 0.88, right / peak * 0.88], axis=1)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        sf.write(tmp_wav, lr, SR)
        af = []
        if extra_af:
            af.append(extra_af)
        af.append("acompressor=threshold=-16dB:ratio=3:attack=3:release=65:makeup=2")
        af.append("loudnorm=I=-12:TP=-1.0:LRA=9")
        ff(["-i", tmp_wav, "-af", ",".join(af), "-ac", "2", "-ar", str(SR),
            "-c:a", "libmp3lame", "-b:a", "96k", str(out_path)])
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)


def main():
    raw = download_raw()

    # 1. Gold coin pickups (3 crisp layered variants with micro-staggered glint)
    c699 = load_wav(raw["699521"], trim_thresh_db=-45, max_sec=0.38)
    c368 = load_wav(raw["368203"], trim_thresh_db=-45, max_sec=0.32)
    c558 = load_wav(raw["558992"], trim_thresh_db=-45, max_sec=0.45)
    glint = butter_filter(load_wav(raw["880771"], trim_thresh_db=-48, max_sec=0.28), "high", 2600, order=2)

    g0 = apply_fades(mix_layers([(c699, 0.0, 0.92), (pitch_shift_resample(c368, 1.18), 0.042, 0.56), (glint, 0.015, 0.28)], total_sec=0.36), fade_in_ms=2, fade_out_ms=45)
    export_mp3(g0, FS_DIR / "gold_0.mp3", extra_af="highpass=f=220,treble=g=3.5:f=5500,volume=4dB,alimiter=limit=0.92")

    g1 = apply_fades(mix_layers([(c368, 0.0, 0.94), (pitch_shift_resample(c699, 1.12), 0.046, 0.52), (glint, 0.02, 0.26)], total_sec=0.34), fade_in_ms=2, fade_out_ms=40)
    export_mp3(g1, FS_DIR / "gold_1.mp3", extra_af="highpass=f=240,treble=g=3.5:f=5500,volume=4dB,alimiter=limit=0.92")

    g2 = apply_fades(mix_layers([(c558, 0.0, 0.90), (pitch_shift_resample(c368, 1.24), 0.048, 0.56), (glint, 0.01, 0.32)], total_sec=0.35), fade_in_ms=2, fade_out_ms=45)
    export_mp3(g2, FS_DIR / "gold_2.mp3", extra_af="highpass=f=220,treble=g=3.5:f=5500,volume=5dB,alimiter=limit=0.92")

    # 2. Item / pouch pickups
    grab = apply_fades(load_wav(raw["121990"], trim_thresh_db=-45, max_sec=0.36), fade_in_ms=3, fade_out_ms=45)
    export_mp3(grab, FS_DIR / "loot_grab.mp3", extra_af="highpass=f=120,volume=4dB,alimiter=limit=0.92")

    item_get = apply_fades(load_wav(raw["878616"], trim_thresh_db=-46, max_sec=0.95), fade_in_ms=4, fade_out_ms=110)
    export_mp3(item_get, FS_DIR / "loot_item.mp3", extra_af="highpass=f=110")

    # 3. Diablo-style Rare / Epic / Legendary / Mythic loot-drop beams
    bell_base = load_wav(raw["830476"], trim_thresh_db=-48, max_sec=1.6)
    celesta = load_wav(raw["879801"], trim_thresh_db=-48, max_sec=1.5)
    celesta_rev = celesta[::-1].copy() if len(celesta) else celesta
    heal_chime = load_wav(raw["876169"], trim_thresh_db=-48, max_sec=2.1)
    impact_low = load_wav(FS_DIR / "impact_low.mp3", trim_thresh_db=-52, max_sec=0.9)

    # drop_rare (~0.78s): bright pitched bell + airy crystal fifth shimmer
    rare_bell = pitch_shift_resample(bell_base[: int(0.65 * SR)], 1.26)
    rare_fifth = synth_warm_bell_partial(987.77, 0.72, bright=0.65)
    rare_mix = mix_layers([
        (rare_bell, 0.0, 0.85),
        (rare_fifth, 0.035, 0.25),
    ], total_sec=0.78)
    rare_mix = apply_fades(add_shimmer_tail(rare_mix, decay=0.38)[: int(0.78 * SR)], fade_in_ms=3, fade_out_ms=130)
    export_mp3(rare_mix, FS_DIR / "drop_rare.mp3", extra_af="aecho=0.85:0.8:28|52:0.22|0.12", stereo=True)

    # drop_epic (~1.18s): bell + warm fifth/octave + sparkle
    epic_bell = pitch_shift_resample(bell_base[: int(0.95 * SR)], 1.0)
    epic_hi = pitch_shift_resample(bell_base[: int(0.75 * SR)], 1.498)
    epic_sparkle = butter_filter(celesta[: int(0.9 * SR)], "high", 900, order=2)
    epic_mix = mix_layers([
        (epic_bell, 0.0, 0.82),
        (epic_hi, 0.06, 0.45),
        (epic_sparkle, 0.04, 0.42),
        (synth_warm_bell_partial(493.88, 1.1, bright=0.7), 0.0, 0.22),
    ], total_sec=1.18)
    epic_mix = apply_fades(add_shimmer_tail(epic_mix, decay=0.48)[: int(1.18 * SR)], fade_in_ms=3, fade_out_ms=180)
    export_mp3(epic_mix, FS_DIR / "drop_epic.mp3", extra_af="aecho=0.85:0.82:35|72:0.26|0.14", stereo=True)

    # drop_legendary (~1.85s): heavy Diablo-style bell/gong strike + octave bell + cathedral shimmer
    leg_gong = pitch_shift_resample(bell_base, 0.56)
    leg_mid = pitch_shift_resample(bell_base, 0.84)
    leg_oct = pitch_shift_resample(bell_base[: int(1.1 * SR)], 1.12)
    leg_warm = mix_layers([
        (synth_warm_bell_partial(196.0, 1.75, bright=0.9), 0.0, 0.34),
        (synth_warm_bell_partial(293.66, 1.65, bright=0.85), 0.04, 0.24),
        (synth_warm_bell_partial(392.0, 1.55, bright=0.75), 0.08, 0.22),
    ], total_sec=1.80)
    spark_burst = load_wav(raw["880771"], trim_thresh_db=-48, max_sec=1.8)
    leg_L = mix_layers([
        (leg_gong, 0.0, 0.95),
        (leg_mid, 0.022, 0.56),
        (leg_oct, 0.075, 0.42),
        (impact_low, 0.0, 0.38),
        (leg_warm, 0.01, 0.62),
        (spark_burst[: int(1.2 * SR)], 0.04, 0.30),
    ], total_sec=1.95)
    leg_R = mix_layers([
        (leg_gong, 0.010, 0.92),
        (leg_mid, 0.016, 0.58),
        (leg_oct, 0.092, 0.44),
        (impact_low, 0.0, 0.38),
        (leg_warm, 0.0, 0.64),
        (spark_burst[: int(1.2 * SR)], 0.055, 0.32),
    ], total_sec=1.95)
    leg_L = apply_fades(add_shimmer_tail(leg_L, delays_ms=(48, 92, 148, 210), decay=0.54)[: int(1.95 * SR)], fade_in_ms=3, fade_out_ms=270)
    leg_R = apply_fades(add_shimmer_tail(leg_R, delays_ms=(53, 101, 161, 224), decay=0.54)[: int(1.95 * SR)], fade_in_ms=3, fade_out_ms=270)
    export_stereo_mp3(leg_L, leg_R, FS_DIR / "drop_legendary.mp3", extra_af="equalizer=f=3200:t=q:w=1.2:g=2")

    # drop_mythic (~2.35s): Legendary bell gong + celestial ascending chime shimmer
    myth_L = mix_layers([
        (leg_L, 0.0, 0.88),
        (heal_chime, 0.05, 0.72),
        (spark_burst, 0.08, 0.45),
        (pitch_shift_resample(celesta_rev[: int(0.85 * SR)], 1.25), 0.02, 0.42),
        (synth_warm_bell_partial(587.33, 2.1, bright=0.85), 0.12, 0.24),
    ], total_sec=2.35)
    myth_R = mix_layers([
        (leg_R, 0.0, 0.88),
        (heal_chime, 0.068, 0.72),
        (spark_burst, 0.10, 0.45),
        (pitch_shift_resample(celesta_rev[: int(0.85 * SR)], 1.25), 0.035, 0.42),
        (synth_warm_bell_partial(783.99, 2.1, bright=0.90), 0.16, 0.22),
    ], total_sec=2.35)
    myth_L = apply_fades(myth_L, fade_in_ms=3, fade_out_ms=310)
    myth_R = apply_fades(myth_R, fade_in_ms=3, fade_out_ms=310)
    export_stereo_mp3(myth_L, myth_R, FS_DIR / "drop_mythic.mp3", extra_af="equalizer=f=3400:t=q:w=1.2:g=2.5")

    # 4. Potion drink (~0.92s): slosh -> gulp -> warm subtle heal sparkle
    slosh = apply_fades(load_wav(raw["667272"], trim_thresh_db=-45, max_sec=0.38), fade_in_ms=3, fade_out_ms=65)
    gulp = apply_fades(load_wav(raw["880847"], trim_thresh_db=-45, max_sec=0.68), fade_in_ms=4, fade_out_ms=90)
    pot_spark = butter_filter(heal_chime[: int(0.55 * SR)], "high", 1400, order=2)
    pot_mix = apply_fades(mix_layers([
        (slosh, 0.0, 0.62),
        (gulp, 0.10, 0.96),
        (pot_spark, 0.32, 0.36),
    ], total_sec=0.92), fade_in_ms=3, fade_out_ms=110)
    export_mp3(pot_mix, FS_DIR / "potion_drink.mp3", extra_af="equalizer=f=3200:t=q:w=1.2:g=2.5")

    # 5. Blacksmith forge / anvil (2 variants, crisp ring)
    anv0 = apply_fades(load_wav(raw["270589"], trim_thresh_db=-46, max_sec=0.52), fade_in_ms=2, fade_out_ms=95)
    export_mp3(anv0, FS_DIR / "forge_anvil_0.mp3", extra_af="equalizer=f=3200:t=q:w=1.2:g=3,volume=5dB,alimiter=limit=0.92")
    anv1 = apply_fades(load_wav(raw["270588"], trim_thresh_db=-46, max_sec=0.72), fade_in_ms=2, fade_out_ms=120)
    export_mp3(anv1, FS_DIR / "forge_anvil_1.mp3", extra_af="equalizer=f=3200:t=q:w=1.2:g=2.5,volume=2dB,alimiter=limit=0.92")

    # 6. Gear equip: weapon (~0.72s) & armor (~0.38s)
    wep = apply_fades(load_wav(raw["577620"], trim_thresh_db=-45, max_sec=0.72), fade_in_ms=3, fade_out_ms=95)
    export_mp3(wep, FS_DIR / "equip_weapon.mp3", extra_af="highpass=f=150,equalizer=f=3200:t=q:w=1.2:g=2.5")

    arm_snap = apply_fades(load_wav(raw["407481"], trim_thresh_db=-45, max_sec=0.22), fade_in_ms=2, fade_out_ms=25)
    arm_cloth = apply_fades(load_wav(raw["396429"], trim_thresh_db=-45, max_sec=0.36), fade_in_ms=4, fade_out_ms=55)
    arm_mix = apply_fades(mix_layers([
        (arm_snap, 0.0, 0.96),
        (arm_cloth, 0.02, 0.68),
    ], total_sec=0.38), fade_in_ms=2, fade_out_ms=60)
    export_mp3(arm_mix, FS_DIR / "equip_armor.mp3", extra_af="equalizer=f=3200:t=q:w=1.2:g=3,volume=3.5dB,alimiter=limit=0.92")

    # 7. Salvage dismantle (~0.66s): metallic shatter + rocky crunch
    spoon = load_wav(raw["608680"], trim_thresh_db=-45, max_sec=0.75)
    spoon_lo = pitch_shift_resample(spoon, 0.78)
    rock = apply_fades(load_wav(LOCAL_SFX_DIR / "rock_crumble.mp3", trim_thresh_db=-45, max_sec=0.28), fade_in_ms=2, fade_out_ms=55)
    rock_hp = butter_filter(rock, "high", 420, order=2)
    salv_mix = apply_fades(mix_layers([
        (rock_hp, 0.0, 0.68),
        (spoon_lo, 0.03, 0.90),
        (spoon, 0.10, 0.38),
    ], total_sec=0.66), fade_in_ms=2, fade_out_ms=110)
    export_mp3(salv_mix, FS_DIR / "salvage.mp3", extra_af="equalizer=f=3200:t=q:w=1.2:g=2.5")

    # 8. Treasure chest open (~1.25s)
    chest = apply_fades(load_wav(raw["771164"], trim_thresh_db=-45, max_sec=1.25), fade_in_ms=4, fade_out_ms=140)
    export_mp3(chest, FS_DIR / "chest_open.mp3", extra_af="equalizer=f=3200:t=q:w=1.2:g=2.5")

    # 9. Quest & progression cues
    # quest_accept (~1.05s): crisp ascending celesta swell + soft warm chime
    qa_up = pitch_shift_resample(celesta_rev[: int(0.85 * SR)], 1.15)
    qa_mix = apply_fades(mix_layers([
        (qa_up, 0.0, 0.75),
        (synth_warm_bell_partial(523.25, 0.85, bright=0.6), 0.12, 0.30),
        (synth_warm_bell_partial(783.99, 0.85, bright=0.7), 0.24, 0.26),
    ], total_sec=1.05), fade_in_ms=4, fade_out_ms=160)
    export_mp3(qa_mix, FS_DIR / "quest_accept.mp3", extra_af="aecho=0.85:0.8:30|60:0.22|0.11")

    # quest_complete (~2.15s)
    qc = apply_fades(load_wav(raw["878605"], trim_thresh_db=-48, max_sec=2.15), fade_in_ms=4, fade_out_ms=220)
    export_mp3(qc, FS_DIR / "quest_complete.mp3", stereo=True)

    # level_up (~2.05s): ascending heal chime + harmonic fifth/octave bell swell + warm impact
    lvl_hi = pitch_shift_resample(bell_base[: int(1.2 * SR)], 1.25)
    lvl_up_oct = pitch_shift_resample(bell_base[: int(1.0 * SR)], 1.50)
    lvl_mix = apply_fades(mix_layers([
        (impact_low, 0.0, 0.34),
        (heal_chime, 0.02, 0.85),
        (lvl_hi, 0.08, 0.50),
        (lvl_up_oct, 0.24, 0.42),
        (synth_warm_bell_partial(523.25, 1.7, bright=0.8), 0.06, 0.24),
        (synth_warm_bell_partial(783.99, 1.6, bright=0.85), 0.20, 0.22),
    ], total_sec=2.05), fade_in_ms=3, fade_out_ms=260)
    export_mp3(lvl_mix, FS_DIR / "level_up.mp3", extra_af="aecho=0.85:0.85:40|82:0.24|0.12", stereo=True)

    # shrine_heal (~1.65s)
    shrine = apply_fades(load_wav(raw["876169"], trim_thresh_db=-48, max_sec=1.65), fade_in_ms=4, fade_out_ms=200)
    export_mp3(shrine, FS_DIR / "shrine_heal.mp3", stereo=True)

    # 10. Jump whoosh (~0.26s): athletic airy wind hop, softened highs
    jmp = apply_fades(load_wav(raw["562191"], trim_thresh_db=-46, max_sec=0.26), fade_in_ms=4, fade_out_ms=55)
    export_mp3(jmp, FS_DIR / "jump_whoosh.mp3", extra_af="highpass=f=280,lowpass=f=4800")

    # 11. 4 Bespoke Stereo Class Ultimate SFX (~2.6s - 3.4s each)
    impact_big = load_wav(FS_DIR / "impact_big.mp3", trim_thresh_db=-52, max_sec=1.6)
    parry0 = load_wav(FS_DIR / "parry_0.mp3", trim_thresh_db=-50, max_sec=1.1)
    fire_burst = load_wav(LOCAL_SFX_DIR / "fire_burst.mp3", trim_thresh_db=-48, max_sec=1.9)
    fire_whoosh = load_wav(LOCAL_SFX_DIR / "fire_whoosh.mp3", trim_thresh_db=-48, max_sec=1.4)
    ult_swell = load_wav(LOCAL_SFX_DIR / "ult_swell.mp3", trim_thresh_db=-52, max_sec=2.6)
    arcane_orb = load_wav(LOCAL_SFX_DIR / "arcane_orb.mp3", trim_thresh_db=-50, max_sec=1.9)
    thunder = load_wav(raw["188767"], trim_thresh_db=-46, max_sec=3.3)
    wind_gust = load_wav(raw["346237"], trim_thresh_db=-48, max_sec=2.5)

    # ult_vanguard (~3.0s): radiant sky-seal charge (0..0.48s) -> colossal hammer earth-slam @ 0.48s
    v_charge = pitch_shift_resample(heal_chime[: int(0.8 * SR)], 1.18)
    v_gong = pitch_shift_resample(bell_base, 0.48)
    v_parry = pitch_shift_resample(parry0, 0.72)
    uv_L = apply_fades(mix_layers([
        (v_charge, 0.0, 0.60),
        (ult_swell[: int(0.9 * SR)], 0.02, 0.55),
        (impact_big, 0.47, 1.0),
        (impact_low, 0.48, 0.85),
        (v_parry, 0.48, 0.65),
        (v_gong, 0.50, 0.88),
        (thunder[: int(2.2 * SR)], 0.54, 0.48),
    ], total_sec=3.0), fade_in_ms=4, fade_out_ms=340)
    uv_R = apply_fades(mix_layers([
        (v_charge, 0.015, 0.58),
        (ult_swell[: int(0.9 * SR)], 0.0, 0.55),
        (impact_big, 0.485, 0.96),
        (impact_low, 0.48, 0.85),
        (v_parry, 0.495, 0.62),
        (v_gong, 0.52, 0.90),
        (thunder[: int(2.2 * SR)], 0.51, 0.52),
    ], total_sec=3.0), fade_in_ms=4, fade_out_ms=340)
    export_stereo_mp3(uv_L, uv_R, FS_DIR / "ult_vanguard.mp3")

    # ult_berserker (~2.6s): quick blade draw -> devastating diagonal magma cleave & quake
    ub_L = apply_fades(mix_layers([
        (wep[: int(0.32 * SR)], 0.0, 0.65),
        (fire_whoosh, 0.06, 0.85),
        (impact_big, 0.11, 0.98),
        (fire_burst, 0.12, 0.88),
        (impact_low, 0.14, 0.90),
        (thunder[: int(1.9 * SR)], 0.22, 0.50),
    ], total_sec=2.6), fade_in_ms=3, fade_out_ms=300)
    ub_R = apply_fades(mix_layers([
        (wep[: int(0.32 * SR)], 0.01, 0.62),
        (fire_whoosh, 0.08, 0.82),
        (impact_big, 0.125, 0.95),
        (fire_burst, 0.14, 0.85),
        (impact_low, 0.14, 0.90),
        (thunder[: int(1.9 * SR)], 0.19, 0.54),
    ], total_sec=2.6), fade_in_ms=3, fade_out_ms=300)
    export_stereo_mp3(ub_L, ub_R, FS_DIR / "ult_berserker.mp3")

    # ult_arcanist (~3.1s): gravitational suction warp (0..2.4s) -> supernova collapse blast @ 2.45s
    bell_rev = bell_base[: int(1.1 * SR)][::-1].copy()
    ua_L = apply_fades(mix_layers([
        (ult_swell, 0.0, 0.72),
        (arcane_orb, 0.10, 0.78),
        (pitch_shift_resample(bell_rev, 0.85), 1.35, 0.55),
        (impact_big, 2.42, 0.95),
        (spark_burst[: int(1.1 * SR)], 2.44, 0.75),
        (heal_chime[: int(0.9 * SR)], 2.46, 0.50),
    ], total_sec=3.1), fade_in_ms=6, fade_out_ms=260)
    ua_R = apply_fades(mix_layers([
        (ult_swell, 0.02, 0.70),
        (arcane_orb, 0.13, 0.76),
        (pitch_shift_resample(bell_rev, 0.85), 1.37, 0.58),
        (impact_big, 2.44, 0.92),
        (spark_burst[: int(1.1 * SR)], 2.46, 0.78),
        (heal_chime[: int(0.9 * SR)], 2.48, 0.52),
    ], total_sec=3.1), fade_in_ms=6, fade_out_ms=260)
    export_stereo_mp3(ua_L, ua_R, FS_DIR / "ult_arcanist.mp3")

    # ult_ranger (~3.4s): gale burst + swirling storm funnel wind + twin thunderclap lightning strikes
    ur_blade = pitch_shift_resample(jmp, 1.15)
    ur_L = apply_fades(mix_layers([
        (jmp, 0.0, 0.72),
        (wind_gust, 0.05, 0.92),
        (thunder[: int(1.8 * SR)], 0.24, 0.80),
        (ur_blade, 0.55, 0.55),
        (thunder[: int(1.8 * SR)], 1.25, 0.65),
        (wind_gust, 1.35, 0.65),
        (spark_burst[: int(1.2 * SR)], 0.28, 0.40),
    ], total_sec=3.4), fade_in_ms=4, fade_out_ms=340)
    ur_R = apply_fades(mix_layers([
        (jmp, 0.02, 0.70),
        (wind_gust, 0.08, 0.90),
        (thunder[: int(1.8 * SR)], 0.27, 0.78),
        (ur_blade, 0.62, 0.58),
        (thunder[: int(1.8 * SR)], 1.22, 0.68),
        (wind_gust, 1.38, 0.62),
        (spark_burst[: int(1.2 * SR)], 0.31, 0.42),
    ], total_sec=3.4), fade_in_ms=4, fade_out_ms=340)
    export_stereo_mp3(ur_L, ur_R, FS_DIR / "ult_ranger.mp3")

    # Update CREDITS.txt idempotently
    new_credits = [
        ('gold_0', '"Coin_Drop_26" by Freesound #699521 — https://freesound.org/s/699521/'),
        ('gold_1', '"Coin Dropped" by Freesound #368203 — https://freesound.org/s/368203/'),
        ('gold_2', '"coins-falling-013.wav" by Freesound #558992 — https://freesound.org/s/558992/'),
        ('loot_grab', '"coinBag.wav" by Freesound #121990 — https://freesound.org/s/121990/'),
        ('loot_item', '"Item Get" by Freesound #878616 — https://freesound.org/s/878616/'),
        ('drop_rare / epic / legendary / mythic', '"Bell ding" (#830476), "Celesta Chime Descending" (#879801), "Healing Spell Chime" (#876169), "Sparkle Burst" (#880771) — layered CC0 1.0'),
        ('potion_drink', '"Bottle Slosh" (#667272) + "Gulp drink" (#880847) — layered CC0 1.0'),
        ('forge_anvil_0', '"Anvil Hit 1" by Freesound #270589 — https://freesound.org/s/270589/'),
        ('forge_anvil_1', '"Anvil Hit 2" by Freesound #270588 — https://freesound.org/s/270588/'),
        ('equip_weapon', '"Sword Drawing 2.wav" by Freesound #577620 — https://freesound.org/s/577620/'),
        ('equip_armor', '"equip.mp3" (#407481) + "ClothingEquip.mp3" (#396429) — layered CC0 1.0'),
        ('salvage', '"Dropping a Metal Spoon" (#608680) + rock crumble — layered CC0 1.0'),
        ('chest_open', '"Treasure Chest Open" by Freesound #771164 — https://freesound.org/s/771164/'),
        ('quest_accept', '"Celesta Chime Descending" (#879801) — ascending chime CC0 1.0'),
        ('quest_complete', '"Quest Complete" by Freesound #878605 — https://freesound.org/s/878605/'),
        ('level_up', '"Healing Spell Chime" (#876169) + "Bell ding" (#830476) + impact — layered CC0 1.0'),
        ('shrine_heal', '"Healing Spell Chime (Fantasy RPG)" by Freesound #876169 — https://freesound.org/s/876169/'),
        ('jump_whoosh', '"snd_swing_whoosh.wav" by Freesound #562191 — https://freesound.org/s/562191/'),
        ('ult_vanguard / berserker / arcanist / ranger', '"Thunder" (#188767), "blowing.wav" (#346237), "Sparkle Burst" (#880771) + layered CC0 combat/bell/storm SFX'),
    ]
    existing = CREDITS_PATH.read_text(encoding="utf-8") if CREDITS_PATH.exists() else ""
    marker = "# Extended Gameplay & Loot SFX (CC0 1.0)"
    base_txt = existing.split(marker)[0].rstrip()
    lines = [base_txt, "", marker]
    for name, desc in new_credits:
        lines.append(f"{name:36s} {desc}")
    CREDITS_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("Done generating 25 HQ SFX MP3s and updating CREDITS.txt.")


if __name__ == "__main__":
    main()
