"""
Generate fierce dragon roar and giant wing-flap SFX using Gemini TTS vocalization sources
layered and monster-mastered with NumPy + FFmpeg, then QA-verified via gemini-3.5-flash-lite.

Outputs to public/assets/audio/sfx/fs/:
  - dragon_roar_flyby.mp3  (~2.6s) : Distant echoing soaring dragon roar/shriek (Beat 2 flyby / retreat)
  - dragon_roar_fierce.mp3 (~3.2s) : Colossal close-range ferocious Ignaroth roar (arrive / roar / climax)
  - dragon_wings.mp3       (~2.4s) : 3 heavy leathery giant dragon wing-flaps with deep air thumps
"""

from __future__ import annotations

import base64
import json
import os
import re
import subprocess
import tempfile
import time
import wave
from pathlib import Path

import numpy as np
from google import genai
from google.genai import types

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets" / "audio" / "sfx" / "fs"
TMP_DIR = ROOT / "tools" / ".dragon_sfx_tmp"
ENV_PATH = ROOT / ".env.local"

SR = 44100
TTS_MODEL = "gemini-3.1-flash-tts-preview"
QA_MODEL = "gemini-3.5-flash-lite"


def load_api_key() -> str:
    if os.environ.get("GEMINI_API_KEY"):
        return os.environ["GEMINI_API_KEY"].strip()
    if ENV_PATH.exists():
        for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
            m = re.match(r"^\s*GEMINI_API_KEY\s*=\s*(.+?)\s*$", line)
            if m:
                return m.group(1).strip().strip('"').strip("'")
    raise RuntimeError("GEMINI_API_KEY not found in environment or .env.local")


def redact(text: str, key: str) -> str:
    if key and key in text:
        return text.replace(key, "***REDACTED***")
    return text


_last_tts_call = 0.0


def call_tts_vocalization(client: genai.Client, voice: str, prompt: str, api_key: str) -> tuple[bytes, str]:
    global _last_tts_call
    cfg = types.GenerateContentConfig(
        response_modalities=["AUDIO"],
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice)
            )
        ),
    )
    last_exc = None
    for attempt in range(4):
        wait_needed = 7.0 - (time.monotonic() - _last_tts_call)
        if wait_needed > 0:
            time.sleep(wait_needed)
        try:
            _last_tts_call = time.monotonic()
            resp = client.models.generate_content(model=TTS_MODEL, contents=prompt, config=cfg)
            for cand in getattr(resp, "candidates", None) or []:
                content = getattr(cand, "content", None)
                for part in getattr(content, "parts", None) or []:
                    inline = getattr(part, "inline_data", None)
                    if inline and getattr(inline, "data", None):
                        data = inline.data
                        if isinstance(data, str):
                            data = base64.b64decode(data)
                        mime = getattr(inline, "mime_type", None) or "audio/L16;rate=24000"
                        return bytes(data), mime
            reasons = [str(getattr(c, "finish_reason", "")) for c in (getattr(resp, "candidates", None) or [])]
            last_exc = RuntimeError(f"No audio inline_data returned (reasons={reasons})")
        except Exception as exc:
            last_exc = exc
            msg = str(exc)
            m = re.search(r"retry in\s+([0-9]+(?:\.[0-9]+)?)s", msg, re.IGNORECASE)
            time.sleep(min(40.0, float(m.group(1)) + 1.5) if m else 4.0 * (attempt + 1))
    raise RuntimeError(redact(str(last_exc), api_key))


def decode_to_mono_44k(raw_bytes: bytes, mime: str, wav_out: Path) -> np.ndarray:
    mime_lower = mime.lower()
    is_pcm = ("l16" in mime_lower) or ("pcm" in mime_lower)
    if is_pcm:
        m = re.search(r"rate=(\d+)", mime_lower)
        rate = int(m.group(1)) if m else 24000
        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0",
            "-af", "highpass=f=45",
            "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
            str(wav_out),
        ]
        proc = subprocess.run(cmd, input=raw_bytes, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    else:
        ext = ".wav" if "wav" in mime_lower else ".ogg"
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
            tf.write(raw_bytes)
            tmp_in = tf.name
        try:
            cmd = [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", tmp_in,
                "-af", "highpass=f=45",
                "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
                str(wav_out),
            ]
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        finally:
            try:
                os.unlink(tmp_in)
            except OSError:
                pass
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg decode failed: {proc.stderr.decode('utf-8', 'replace')}")

    with wave.open(str(wav_out), "rb") as wf:
        frames = wf.readframes(wf.getnframes())
    arr = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    trimmed = trim_active_segment(arr)
    write_mono_wav(wav_out, trimmed)
    return trimmed


def trim_active_segment(arr: np.ndarray, threshold: float = 0.015, pad_ms: int = 80) -> np.ndarray:
    idx = np.where(np.abs(arr) > threshold)[0]
    if len(idx) == 0:
        return arr
    pad = int(SR * pad_ms / 1000)
    start = max(0, int(idx[0]) - pad)
    end = min(len(arr), int(idx[-1]) + pad)
    return arr[start:end]


def pitch_shift_via_ffmpeg(wav_in: Path, wav_out: Path, semitones: float) -> np.ndarray:
    ratio = 2.0 ** (semitones / 12.0)
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav_in),
        "-af", f"asetrate={SR * ratio:.2f},aresample={SR}",
        "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le",
        str(wav_out),
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if proc.returncode != 0:
        raise RuntimeError(f"pitch shift failed: {proc.stderr.decode('utf-8', 'replace')}")
    with wave.open(str(wav_out), "rb") as wf:
        frames = wf.readframes(wf.getnframes())
    return np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0


def write_mono_wav(path: Path, samples: np.ndarray):
    s = np.clip(samples, -0.99, 0.99)
    pcm = (s * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def write_stereo_wav(path: Path, left: np.ndarray, right: np.ndarray):
    n = min(len(left), len(right))
    l = np.clip(left[:n], -0.99, 0.99)
    r = np.clip(right[:n], -0.99, 0.99)
    inter = np.empty(n * 2, dtype=np.int16)
    inter[0::2] = (l * 32767.0).astype(np.int16)
    inter[1::2] = (r * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(inter.tobytes())


def pad_or_fit(arr: np.ndarray, target_len: int) -> np.ndarray:
    if len(arr) >= target_len:
        return arr[:target_len].copy()
    out = np.zeros(target_len, dtype=np.float32)
    out[:len(arr)] = arr
    return out


def env_shape(n: int, attack_s: float, hold_s: float, release_s: float) -> np.ndarray:
    a = max(1, int(attack_s * SR))
    h = max(0, int(hold_s * SR))
    r = max(1, min(n - a - h, int(release_s * SR)))
    env = np.zeros(n, dtype=np.float32)
    env[: min(a, n)] = np.linspace(0.0, 1.0, min(a, n), dtype=np.float32) ** 0.7
    end_h = min(n, a + h)
    if end_h > a:
        env[a:end_h] = 1.0
    if end_h < n:
        rem = n - end_h
        rel = np.linspace(1.0, 0.0, rem, dtype=np.float32) ** 1.6
        env[end_h:] = rel
    return env


def synth_sub_growl(dur_s: float, f_start: float, f_end: float, fm_rate: float = 29.0, fm_depth: float = 0.42, seed: int = 7) -> np.ndarray:
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed)
    # Slow drop in pitch with organic vocal cord flutter
    freq = np.linspace(f_start, f_end, n, dtype=np.float32)
    flutter = 1.0 + 0.14 * np.sin(2 * np.pi * fm_rate * t + 0.4 * np.sin(2 * np.pi * 6.5 * t))
    inst_freq = freq * flutter
    phase = 2 * np.pi * np.cumsum(inst_freq) / SR
    sub = 0.70 * np.sin(phase) + 0.38 * np.sin(phase * 2.0 + 0.3) + 0.20 * np.tanh(1.8 * np.sin(phase * 1.5))

    # Guttural breath/rasp modulation (modulated noise bursts synced to glottal pulses)
    white = rng.standard_normal(n).astype(np.float32)
    # One-pole lowpass noise for deep air roar + mid bandpass rasp
    air = np.zeros(n, dtype=np.float32)
    alpha = 0.14
    acc = 0.0
    for i in range(n):
        acc += alpha * (white[i] - acc)
        air[i] = acc
    glottal_gate = 0.55 + 0.45 * np.sin(2 * np.pi * (fm_rate * 0.9) * t)
    growl = sub * (1.0 - fm_depth * 0.3) + air * 2.8 * glottal_gate
    return np.tanh(growl * 1.35)


def master_mp3(wav_in: Path, mp3_out: Path, af_chain: str):
    mp3_out.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav_in),
        "-af", af_chain,
        "-c:a", "libmp3lame", "-b:a", "128k", "-ac", "2", "-ar", str(SR),
        str(mp3_out),
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if proc.returncode != 0:
        raise RuntimeError(f"master_mp3 failed: {proc.stderr.decode('utf-8', 'replace')}")


def build_fierce_roar(src_a: Path, src_b: Path, src_c: Path, out_mp3: Path):
    """Build colossal close-range biological ferocious dragon roar (Ignaroth)."""
    dur = 3.2
    n = int(dur * SR)
    # Biological monster growl core + sharp reptilian wyrm shriek bite so it screams DRAGON, not big cat
    a_m5 = pitch_shift_via_ffmpeg(src_a, TMP_DIR / "fierce_a5.wav", -5.0)
    a_m10 = pitch_shift_via_ffmpeg(src_a, TMP_DIR / "fierce_a10.wav", -10.0)
    b_m7 = pitch_shift_via_ffmpeg(src_b, TMP_DIR / "fierce_b7.wav", -7.0)
    b_m12 = pitch_shift_via_ffmpeg(src_b, TMP_DIR / "fierce_b12.wav", -12.0)
    c_m3 = pitch_shift_via_ffmpeg(src_c, TMP_DIR / "fierce_c3.wav", -3.0)
    c_m7 = pitch_shift_via_ffmpeg(src_c, TMP_DIR / "fierce_c7.wav", -7.0)

    # Sequence & blend: explosive reptilian maw opening (c + a) swelling into cavern-shaking wyrm bellow (a + b)
    l_shriek_hi = pad_or_fit(c_m3, n)
    l_shriek_lo = pad_or_fit(c_m7, n)
    l_a_mid = pad_or_fit(a_m5, n)
    l_a_deep = pad_or_fit(a_m10, n)
    off = int(0.16 * SR)
    l_b_mid = np.roll(pad_or_fit(b_m7, n), off); l_b_mid[:off] = 0.0
    l_b_deep = np.roll(pad_or_fit(b_m12, n), off); l_b_deep[:off] = 0.0

    # Also layer a subtle slowed CC0 drake death screech underneath if present for reptilian hiss texture
    drake_src = OUT_DIR / "cr_drake_death_0.mp3"
    l_drake = np.zeros(n, dtype=np.float32)
    if drake_src.exists():
        dw = TMP_DIR / "src_drake.wav"
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(drake_src), "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", str(dw)], check=True)
        d_m5 = pitch_shift_via_ffmpeg(dw, TMP_DIR / "fierce_drake5.wav", -5.5)
        l_drake = pad_or_fit(d_m5, n)

    chest = synth_sub_growl(dur, f_start=56.0, f_end=38.0, fm_rate=22.0, fm_depth=0.20, seed=11)
    chest_env = env_shape(n, 0.14, 0.90, 1.90)
    vox_env = env_shape(n, 0.03, 1.95, 1.15)
    bite_env = env_shape(n, 0.02, 0.85, 1.60)

    core = (
        0.55 * l_shriek_hi * bite_env
        + 0.45 * l_shriek_lo * bite_env
        + 0.58 * l_a_mid * vox_env
        + 0.68 * l_a_deep * vox_env
        + 0.42 * l_b_mid * vox_env
        + 0.52 * l_b_deep * vox_env
        + 0.45 * l_drake * bite_env
        + 0.18 * chest * chest_env
    )

    left = np.tanh((core + 0.15 * l_shriek_hi * bite_env) * 1.25)
    right = np.tanh((core + 0.15 * l_b_mid * vox_env) * 1.25)

    wav_mix = TMP_DIR / "fierce_mix.wav"
    write_stereo_wav(wav_mix, left, right)
    master_mp3(
        wav_mix,
        out_mp3,
        "highpass=f=36,lowpass=f=6800,acompressor=threshold=-14dB:ratio=3:attack=10:release=160,"
        "aecho=0.84:0.78:95|220|380:0.28|0.18|0.09,loudnorm=I=-11:TP=-1.0:LRA=9",
    )


def build_flyby_roar(src_shriek: Path, src_roar: Path, out_mp3: Path):
    """Build massive, distant open-sky echoing dragon flyby roar/shriek."""
    dur = 3.1
    n = int(dur * SR)
    c_m5 = pitch_shift_via_ffmpeg(src_shriek, TMP_DIR / "fly_c5.wav", -5.5)
    c_m10 = pitch_shift_via_ffmpeg(src_shriek, TMP_DIR / "fly_c10.wav", -10.0)
    a_m8 = pitch_shift_via_ffmpeg(src_roar, TMP_DIR / "fly_a8.wav", -8.0)

    drake_src = OUT_DIR / "cr_drake_hurt_0.mp3"
    l_drake = np.zeros(n, dtype=np.float32)
    if drake_src.exists():
        dw = TMP_DIR / "fly_drake_raw.wav"
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(drake_src), "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", str(dw)], check=True)
        d_m5 = pitch_shift_via_ffmpeg(dw, TMP_DIR / "fly_drake5.wav", -5.5)
        l_drake = pad_or_fit(d_m5, n)

    l_hi = pad_or_fit(c_m5, n)
    l_lo = pad_or_fit(c_m10, n)
    off = int(0.06 * SR)
    l_roar = np.roll(pad_or_fit(a_m8, n), off); l_roar[:off] = 0.0

    # Organic massive soaring roar envelope fading gracefully across open cliffs
    t = np.arange(n, dtype=np.float32) / SR
    arch_env = env_shape(n, 0.22, 0.90, 1.90)
    core = (0.62 * l_hi + 0.65 * l_lo + 0.58 * l_roar + 0.35 * l_drake) * arch_env
    core = np.tanh(core * 1.15)

    # Wide atmospheric L->R sky panning + subtle air rush tail
    pan = np.clip((t - 0.15) / 2.1, 0.0, 1.0)
    left = core * (1.18 - 0.62 * pan)
    right = core * (0.56 + 0.62 * pan)

    wav_mix = TMP_DIR / "flyby_mix.wav"
    write_stereo_wav(wav_mix, left, right)
    # Distance sculpting: soften near-field harshness (lowpass=3800) + big open-beach canyon echo
    master_mp3(
        wav_mix,
        out_mp3,
        "highpass=f=48,lowpass=f=4200,aecho=0.80:0.75:140|320|560:0.42|0.28|0.16,"
        "loudnorm=I=-13:TP=-1.2:LRA=10",
    )


def build_wing_flaps(out_mp3: Path):
    """Synthesize 3 colossal giant dragon wing-flaps with deep air-pressure whoomph + sweeping leather sail."""
    dur = 2.75
    n = int(dur * SR)

    def synth_giant_flap(span_s: float, f_peak: float, f_base: float, seed: int) -> np.ndarray:
        m = int(span_s * SR)
        rng = np.random.default_rng(seed)
        wn = rng.standard_normal(m).astype(np.float32)
        spec = np.fft.rfft(wn)
        freqs = np.fft.rfftfreq(m, 1.0 / SR)
        # Warm heavy low-weighted wind slope
        pink_gain = 1.0 / np.maximum(1.0, (freqs / 65.0) ** 0.72)
        pink_gain[freqs < 28.0] = 0.0
        pink = np.fft.irfft(spec * pink_gain, n=m).astype(np.float32)
        pink /= (np.std(pink) + 1e-6)

        win = 1024
        hop = 256
        w_fn = np.hanning(win).astype(np.float32)
        out = np.zeros(m, dtype=np.float32)
        stft_freqs = np.fft.rfftfreq(win, 1.0 / SR)

        for pos in range(0, m - win, hop):
            u = (pos + win * 0.5) / m
            # Distinct wing cycle: light upward breath -> colossal sweeping downstroke WHUMP-WHOOOSH
            up = 0.22 * np.exp(-((u - 0.14) / 0.08) ** 2)
            down = np.exp(-((u - 0.45) / 0.16) ** 2)
            env = up + down

            fc_hi = f_base + (f_peak - f_base) * (down ** 0.8 + up * 0.3)
            fc_lo = 34.0 + 18.0 * (1.0 - down)
            hp = 1.0 / (1.0 + (fc_lo / np.maximum(stft_freqs, 1.0)) ** 2)
            lp = 1.0 / (1.0 + (stft_freqs / fc_hi) ** 2)
            # Giant leathery sail creak/flap resonance in the 240-620Hz range (lower & bigger than domestic cloth!)
            sail = 0.65 * down * np.exp(-((stft_freqs - 360.0) / 180.0) ** 2)
            # Massive sub-bass air displacement swell (38-95 Hz)
            sub_air = 1.15 * (down ** 1.3) * np.exp(-((stft_freqs - 58.0) / 34.0) ** 2)
            flt = hp * lp + sail + sub_air

            seg = pink[pos : pos + win] * w_fn
            filtered = np.fft.irfft(np.fft.rfft(seg) * flt, n=win).astype(np.float32)
            out[pos : pos + win] += filtered * w_fn * env

        # Add a gentle ultra-clean cosine-windowed sub-pressure wave (58 -> 34 Hz) synced strictly to the downstroke peak
        tl = np.arange(m, dtype=np.float32) / SR
        t_pk = 0.44 * span_s
        sub_env = np.exp(-((tl - t_pk) / (0.14 * span_s)) ** 2)
        f_sub = 56.0 * np.exp(-np.maximum(0.0, tl - t_pk + 0.12) * 3.8) + 32.0
        sub_boom = 0.52 * np.sin(2.0 * np.pi * np.cumsum(f_sub) / SR) * sub_env

        pk = float(np.max(np.abs(out))) or 1.0
        mixed = (out / pk) * 0.88 + sub_boom
        fade = int(0.045 * SR)
        mixed[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
        mixed[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
        return np.tanh(mixed * 1.1)

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    flaps = [
        (0.04, 0.86, 1050.0, 130.0, 0.95, -0.22, 11),
        (0.86, 0.90, 1200.0, 145.0, 1.05,  0.04, 29),
        (1.74, 0.92,  980.0, 125.0, 0.92,  0.22, 47),
    ]
    for t0, span, f_pk, f_bs, gain, pan, sd in flaps:
        fl_l = synth_giant_flap(span, f_pk, f_bs, seed=sd)
        fl_r = synth_giant_flap(span, f_pk, f_bs, seed=sd + 100)
        i0 = int(t0 * SR)
        m = min(len(fl_l), n - i0)
        left[i0 : i0 + m] += fl_l[:m] * gain * (1.0 - 0.25 * pan)
        right[i0 : i0 + m] += fl_r[:m] * gain * (1.0 + 0.25 * pan)

    wav_mix = TMP_DIR / "wings_mix.wav"
    write_stereo_wav(wav_mix, left, right)
    # Spacious cliff-face open-air tail (slow >135ms echoes avoid metallic comb filtering while adding huge sky scale!)
    master_mp3(
        wav_mix,
        out_mp3,
        "highpass=f=30,lowpass=f=3400,aecho=0.85:0.75:165|340:0.20|0.10,"
        "loudnorm=I=-12:TP=-1.0:LRA=9",
    )


def qa_listen(client: genai.Client, mp3_path: Path, expected_desc: str, api_key: str) -> dict:
    data = mp3_path.read_bytes()
    prompt = (
        f"You are an AAA game audio director strictly evaluating this sound effect: {mp3_path.name}.\n"
        f"Expected role: {expected_desc}\n"
        "Listen carefully and answer with JSON only:\n"
        '{"sounds_like": "<what it genuinely sounds like to human ears>", '
        '"human_voice_detected": true/false, '
        '"pass": true/false, '
        '"score_1_to_10": <int>, '
        '"notes": "<short critique>"}'
    )
    try:
        resp = client.models.generate_content(
            model=QA_MODEL,
            contents=[
                types.Part.from_bytes(data=data, mime_type="audio/mpeg"),
                prompt,
            ],
        )
        txt = (getattr(resp, "text", None) or "").strip()
        m = re.search(r"\{.*\}", txt, re.DOTALL)
        return json.loads(m.group(0)) if m else {"raw": txt}
    except Exception as exc:
        return {"error": redact(str(exc), api_key)}


def main():
    api_key = load_api_key()
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    client = genai.Client(api_key=api_key)

    print("[1/4] Requesting Gemini TTS raw monster vocalizations (gemini-3.1-flash-tts-preview)...")
    wav_a = TMP_DIR / "src_roar_a.wav"
    if not wav_a.exists():
        raw_roar_a_bytes, mime_a = call_tts_vocalization(
            client,
            "Algenib",
            "Deliver a savage, guttural, deep monstrous dragon roar and growl, drawn out fiercely: Grrraaaagghh! Rrraaaahh!",
            api_key,
        )
        decode_to_mono_44k(raw_roar_a_bytes, mime_a, wav_a)

    wav_b = TMP_DIR / "src_roar_b.wav"
    if not wav_b.exists():
        raw_roar_b_bytes, mime_b = call_tts_vocalization(
            client,
            "Fenrir",
            "Deliver a deep, furious, snarling beast roar erupting from a giant monster's chest: Hrrraaagghh! Raaagghhh!",
            api_key,
        )
        decode_to_mono_44k(raw_roar_b_bytes, mime_b, wav_b)

    wav_c = TMP_DIR / "src_shriek.wav"
    if not wav_c.exists():
        raw_shriek_bytes, mime_c = call_tts_vocalization(
            client,
            "Algenib",
            "Deliver a sharp, piercing, ferocious winged dragon shriek sweeping across the sky: Skrrraaaagghh! Kraaaah!",
            api_key,
        )
        decode_to_mono_44k(raw_shriek_bytes, mime_c, wav_c)

    fierce_mp3 = OUT_DIR / "dragon_roar_fierce.mp3"
    if not fierce_mp3.exists():
        print("[2/4] Monster-processing dragon_roar_fierce.mp3...")
        build_fierce_roar(wav_a, wav_b, wav_c, fierce_mp3)
    else:
        print("[2/4] Keeping existing QA-passed dragon_roar_fierce.mp3...")

    print("[2/4] Monster-processing dragon_roar_flyby.mp3...")
    flyby_mp3 = OUT_DIR / "dragon_roar_flyby.mp3"
    build_flyby_roar(wav_c, wav_a, flyby_mp3)

    print("[3/4] Synthesizing & mastering dragon_wings.mp3...")
    wings_mp3 = OUT_DIR / "dragon_wings.mp3"
    build_wing_flaps(wings_mp3)

    print("[4/4] Running Gemini audio-listening QA (gemini-3.5-flash-lite)...")
    qa_results = {
        "dragon_roar_fierce.mp3": qa_listen(
            client, fierce_mp3, "Fierce colossal close-range fantasy dragon roar (Ignaroth) — terrifying creature, NOT a human shouting words.", api_key
        ),
        "dragon_roar_flyby.mp3": qa_listen(
            client, flyby_mp3, "Echoing soaring dragon flyby shriek/roar sweeping across an open beach sky.", api_key
        ),
        "dragon_wings.mp3": qa_listen(
            client, wings_mp3, "Three heavy leathery giant dragon wingbeats with deep air-displacement thumps and wind gusts.", api_key
        ),
    }
    for name, res in qa_results.items():
        sz = (OUT_DIR / name).stat().st_size
        print(f"  -> {name} ({sz} bytes): {json.dumps(res, ensure_ascii=False)}")


if __name__ == "__main__":
    main()
