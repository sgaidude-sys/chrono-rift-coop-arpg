"""
Generate stylized anime/fantasy ARPG voice acting clips using Gemini TTS.

Phases:
  --phase audition : 6-clip A/B showcase written ONLY to public/assets/audio/voice_audition/
  --phase prologue : 29 beach prologue + boss opening + existing pro_*/call_*/answer_0 (33 total)
  --phase heroes   : All 4 playable hero lines + combat grunts (hero_*, grunt_*)
  --phase story    : Prologue, cutscenes, Lyra, and town NPCs
  --phase bosses   : Story/zone/world bosses with optional ffmpeg depth FX
"""

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

from google import genai
from google.genai import types

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "public" / "assets" / "audio" / "voice" / "manifest.json"
PROLOGUE_SCRIPT_PATH = ROOT / "tools" / "prologue_voice_script.json"
AUDITION_DIR = ROOT / "public" / "assets" / "audio" / "voice_audition"

AUDITION_KEYS = [
    "hero_vanguard_ult",
    "hero_ranger_ult",
    "hero_arcanist_ult",
    "hero_berserker_ult",
    "call_1",
    "malakor_engage",
]

CAST_PROFILES = {
    "hero_vanguard": {
        "voice": "Autonoe",
        "note": "Cute Noble Anime Paladin (Bright & Earnest)",
        "portrait": "assets/icons/portrait_vanguard.webp?v=4",
        "direction": (
            "Speak as a cute, bright, youthful anime paladin girl (Genshin Impact English dub style) — "
            "sweet clear high-pitched youthful tone, earnest heroic sparkle, lively spirited anime delivery."
        ),
        "fx": None,
    },
    "hero_ranger": {
        "voice": "Laomedeia",
        "note": "Cute Spirited Woodland Archer (Upbeat & Lively)",
        "portrait": "assets/icons/portrait_ranger.webp?v=4",
        "direction": (
            "Speak as a cute, upbeat, energetic young anime archer girl (Genshin Impact English dub style) — "
            "bright cheerful youthful tone, playful nimble spark, crisp anime battle-skill delivery."
        ),
        "fx": None,
    },
    "hero_arcanist": {
        "voice": "Achernar",
        "note": "Cute Celestial Sorceress (Soft & Airy)",
        "portrait": "assets/icons/portrait_arcanist.webp?v=4",
        "direction": (
            "Speak as a cute, soft-spoken, sweet young anime celestial mage girl (Genshin Impact English dub style) — "
            "delicate airy youthful voice, enchanting gentle smile, mystical yet adorable anime cadence."
        ),
        "fx": None,
    },
    "hero_berserker": {
        "voice": "Zephyr",
        "note": "Cute Fiery Anime Warlord (Spunky & Energetic)",
        "portrait": "assets/icons/portrait_berserker.webp?v=4",
        "direction": (
            "Speak as a cute, spunky, high-energy young anime warrior girl grinning into battle (Genshin Impact English dub style) — "
            "bright peppy youthful voice with fiery playful ferocity and punchy anime warcry energy."
        ),
        "fx": None,
    },
    "lyra": {
        "voice": "Leda",
        "note": "Rift Gatekeeper Lyra (Urgent & Guiding)",
        "portrait": "assets/icons/portrait_lyra.webp",
        "direction": (
            "Speak as a courageous, warm yet urgent young Rift Gatekeeper guiding a stranded hero on a stormy beach. "
            "Clear expressive fantasy RPG voice acting — urgent in battle warnings, reassuring when lending your light."
        ),
        "fx": None,
    },
    "signal": {
        "voice": "Charon",
        "note": "The Signal (Rift Echo + Bandpass/Reverb)",
        "portrait": "assets/icons/ui_sigil.webp",
        "direction": (
            "Speak as a mysterious, solemn fractured voice echoing across time through a dimensional rift. "
            "Measured, haunting, urgent yet distant whisper."
        ),
        "fx": "highpass=f=240,lowpass=f=3200,aecho=0.8:0.75:65|140:0.35|0.22",
    },
    "malakor": {
        "voice": "Algenib",
        "note": "Archon Malakor (Ancient God-King + Reverb/Bass)",
        "portrait": "assets/icons/ui_skull.webp",
        "direction": (
            "Speak as an ancient, towering, imperious cosmic archon god-king on a throne. "
            "Deep gravelly voice, measured scornful cadence, menacing booming authority."
        ),
        "fx": "aecho=0.8:0.7:45|90:0.22|0.12,bass=g=3.5:f=110",
    },
}

GRUNT_HINTS = {
    "vanguard": ("Autonoe", "Deliver one single sharp, snappy, cute anime girl combat effort grunt or sword swing cry — very brief and punchy (under half a second), no extra words:"),
    "ranger": ("Laomedeia", "Deliver one single nimble, light, cute anime archer girl combat exertion sound — super short and agile (under half a second), no extra words:"),
    "arcanist": ("Achernar", "Deliver one single delicate, quick anime sorceress spell-cast effort sound — very brief (under half a second), no extra words:"),
    "berserker": ("Zephyr", "Deliver one single fierce, fiery, spunky anime warrior girl battle swing grunt — super snappy and punchy (under half a second), no extra words:"),
}


def load_api_key() -> str:
    for env_name in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_API_KEY"):
        val = os.environ.get(env_name, "").strip()
        if val:
            return val

    env_file = ROOT / ".env.local"
    if env_file.exists():
        for raw_line in env_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_API_KEY") and v:
                return v
    raise RuntimeError("Missing GEMINI_API_KEY in environment or .env.local")


def redact(msg: str, api_key: str) -> str:
    if api_key:
        msg = msg.replace(api_key, "***")
    msg = re.sub(r"AQ\.[A-Za-z0-9_\-]{10,}", "***", msg)
    msg = re.sub(r"AIza[A-Za-z0-9_\-]{10,}", "***", msg)
    return msg


def profile_for_key(key: str, entry: dict) -> dict:
    for cls in ("vanguard", "ranger", "arcanist", "berserker"):
        if key.startswith(f"hero_{cls}_") or key.startswith(f"cove_hero_{cls}_"):
            return CAST_PROFILES[f"hero_{cls}"]
        if key.startswith(f"grunt_{cls}_"):
            v, d = GRUNT_HINTS[cls]
            return {
                "voice": v,
                "note": f"Grunt ({cls})",
                "portrait": f"assets/icons/portrait_{cls}.webp?v=4",
                "direction": d,
                "fx": None,
                "is_grunt": True,
            }
    speaker = entry.get("speaker", "")
    if "Aldous" in speaker or key.startswith("aldous_"):
        return {
            "voice": "Iapetus",
            "note": "Lorekeeper Aldous (Warm Authoritative Chronicler)",
            "portrait": "assets/icons/ui_scroll.webp",
            "direction": "Speak as a wise, dramatic, warm elderly fantasy lorekeeper chronicling an epic tale.",
            "fx": None,
        }
    if key.startswith(("cove_lyra_", "bo_lyra_", "pro_lyra", "call_", "lyra_", "town_lyra")):
        return CAST_PROFILES["lyra"]
    if key.startswith("bo_signal_"):
        return CAST_PROFILES["signal"]
    if key.startswith("malakor_"):
        return CAST_PROFILES["malakor"]
    if key.startswith("kaelen_") or key == "cs_ch2_1" or "Kaelen" in speaker:
        return {
            "voice": "Fenrir",
            "note": "Blacksmith Kaelen (Gruff Warm Master Forge)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as a gruff, warm-hearted, seasoned master blacksmith and forge veteran. Rich, steady, encouraging fantasy RPG voice.",
            "fx": None,
        }
    if key.startswith("seraphina_") or key == "cs_ch4_1" or "Seraphina" in speaker:
        return {
            "voice": "Vindemiatrix",
            "note": "High Cleric Seraphina (Serene Compassionate Healer)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as a serene, graceful, compassionate high cleric radiating divine sanctuary warmth and quiet resolve.",
            "fx": None,
        }
    if key.startswith("qg_elric_") or "Elric" in speaker:
        return {
            "voice": "Orus",
            "note": "Warden Elric (Firm Stalwart Captain)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as a firm, honorable, battle-tested bastion warden captain briefing adventurers.",
            "fx": None,
        }
    if key.startswith("qg_sylwen_") or "Sylwen" in speaker:
        return {
            "voice": "Aoede",
            "note": "Ranger Sylwen (Agile Woodland Scout)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as a sharp, observant young woodland ranger scout whispering urgent field reports.",
            "fx": None,
        }
    if key.startswith("qg_moss_") or "Moss" in speaker:
        return {
            "voice": "Enceladus",
            "note": "Gravekeeper Moss (Weathered Crypt Keeper)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as an eerie, weathered, hushed old crypt gravekeeper guarding ancient tombs.",
            "fx": None,
        }
    if key.startswith("qg_rhaz_") or "Rhaz" in speaker:
        return {
            "voice": "Puck",
            "note": "Caravan Master Rhaz (Spirited Desert Merchant)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as a brisk, spirited, street-smart desert caravan master who knows every badlands trail.",
            "fx": None,
        }
    if key.startswith("qg_ylva_") or "Ylva" in speaker:
        return {
            "voice": "Kore",
            "note": "Seer Ylva (Mystical Frost Seer)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as a mystical, calm, prophetic mountain frost seer reading omens in the snow.",
            "fx": None,
        }
    if key.startswith("qg_ozen_") or "Ozen" in speaker:
        return {
            "voice": "Charon",
            "note": "Riftwatcher Ozen (Solemn Arcane Watcher)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as a solemn, vigilant arcane riftwatcher studying astral anomalies on the frontier.",
            "fx": None,
        }
    if key.startswith("qg_ashka_") or "Ashka" in speaker:
        return {
            "voice": "Despina",
            "note": "Flamewarden Ashka (Fierce Infernal Warden)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as a fierce, passionate, resolute flamewarden holding back volcanic infernal hordes.",
            "fx": None,
        }
    if key == "cs_ch2_0" or "Gronk" in speaker:
        return {
            "voice": "Algenib",
            "note": "Gronk, Puglin Warlord (Brutish Roaring Warlord + FX)",
            "portrait": "assets/icons/ui_skull.webp",
            "direction": "Speak as a massive, brutish, snarl-voiced underground warlord roaring a challenge to intruders.",
            "fx": "aecho=0.8:0.7:45|90:0.22|0.12,bass=g=3.5:f=110",
        }
    if key == "cs_ch3_0" or "Xeno" in speaker:
        return {
            "voice": "Charon",
            "note": "Xeno-Harbinger (Alien Rift Resonance + FX)",
            "portrait": "assets/icons/ui_sigil.webp",
            "direction": "Speak as an otherworldly, cold, synthetic-telepathic cosmic harbinger announcing timeline convergence.",
            "fx": "highpass=f=240,lowpass=f=3200,aecho=0.8:0.75:65|140:0.35|0.22",
        }
    if "Lyra" in speaker:
        return CAST_PROFILES["lyra"]
    if "Malakor" in speaker:
        return CAST_PROFILES["malakor"]
    return {
        "voice": "Kore",
        "note": speaker or "Default",
        "portrait": "assets/icons/ui_sigil.webp",
        "direction": "Speak in character with expressive, clear dark-fantasy ARPG voice acting.",
        "fx": None,
    }


def make_client(mode: str, api_key: str) -> genai.Client:
    if mode == "vertex":
        return genai.Client(vertexai=True, api_key=api_key)
    return genai.Client(api_key=api_key)


def synthesize_audio_bytes(client: genai.Client, model: str, voice: str, prompt: str, api_key: str = "", retries: int = 4) -> tuple[bytes, str]:
    cfg = types.GenerateContentConfig(
        response_modalities=["AUDIO"],
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice)
            )
        ),
    )
    last_exc = None
    for attempt in range(retries):
        try:
            resp = client.models.generate_content(model=model, contents=prompt, config=cfg)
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
            last_exc = RuntimeError(f"No audio inline_data returned by {model}")
        except Exception as exc:
            last_exc = exc
        wait = min(16.0, 1.5 * (2 ** attempt))
        if attempt + 1 < retries:
            time.sleep(wait)
    raise RuntimeError(redact(str(last_exc), api_key))


def detect_working_backend(api_key: str, first_voice: str, first_prompt: str):
    candidates = [
        ("developer", "gemini-2.5-flash-preview-tts"),
        ("vertex", "gemini-2.5-flash-preview-tts"),
        ("developer", "gemini-2.5-flash-tts"),
        ("vertex", "gemini-2.5-flash-tts"),
        ("developer", "gemini-2.5-pro-preview-tts"),
        ("vertex", "gemini-2.5-pro-preview-tts"),
    ]
    errors = []
    for mode, model in candidates:
        try:
            client = make_client(mode, api_key)
            audio_bytes, mime = synthesize_audio_bytes(client, model, first_voice, first_prompt, api_key=api_key, retries=2)
            print(f"[backend] Selected mode={mode} model={model} mime={mime}")
            return client, mode, model, (audio_bytes, mime)
        except Exception as exc:
            msg = redact(str(exc), api_key)
            print(f"[backend] Failed mode={mode} model={model}: {msg[:240]}", file=sys.stderr)
            errors.append(f"{mode}/{model}: {msg[:180]}")
    raise RuntimeError("All Gemini TTS client/model combinations failed:\n  " + "\n  ".join(errors))


def process_with_ffmpeg(raw_bytes: bytes, mime: str, out_mp3: Path, extra_fx: str | None, is_grunt: bool = False) -> tuple[int, float]:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    if is_grunt:
        filters = [
            "silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.12:stop_threshold=-40dB",
            "atrim=0:1.1",
        ]
    else:
        filters = [
            "silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.22:stop_threshold=-45dB",
        ]
    if extra_fx:
        filters.append(extra_fx)
    filters.append("loudnorm=I=-16:TP=-1.5:LRA=9")
    af_chain = ",".join(filters)

    mime_lower = mime.lower()
    is_pcm = ("l16" in mime_lower) or ("pcm" in mime_lower)

    if is_pcm:
        m = re.search(r"rate=(\d+)", mime_lower)
        rate = int(m.group(1)) if m else 24000
        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0",
            "-af", af_chain,
            "-c:a", "libmp3lame", "-b:a", "64k", "-ac", "1", "-ar", "24000",
            str(out_mp3),
        ]
        proc = subprocess.run(cmd, input=raw_bytes, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if proc.returncode != 0:
            raise RuntimeError(f"ffmpeg PCM encode failed: {proc.stderr.decode('utf-8', 'replace')}")
    else:
        ext = ".wav" if "wav" in mime_lower else (".ogg" if "ogg" in mime_lower else ".bin")
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
            tf.write(raw_bytes)
            tmp_in = tf.name
        try:
            cmd = [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", tmp_in,
                "-af", af_chain,
                "-c:a", "libmp3lame", "-b:a", "64k", "-ac", "1", "-ar", "24000",
                str(out_mp3),
            ]
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            if proc.returncode != 0:
                raise RuntimeError(f"ffmpeg encode failed: {proc.stderr.decode('utf-8', 'replace')}")
        finally:
            try:
                os.remove(tmp_in)
            except OSError:
                pass

    probe = subprocess.run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(out_mp3),
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    if probe.returncode != 0:
        raise RuntimeError(f"ffprobe failed on {out_mp3}: {probe.stderr}")
    dur = float(probe.stdout.strip())
    size = out_mp3.stat().st_size
    min_size = 900 if is_grunt else 2000
    min_dur = 0.12 if is_grunt else 0.4
    if size <= min_size or dur <= min_dur:
        raise RuntimeError(f"Output clip invalid ({out_mp3.name}: {size} bytes, {dur:.3f}s)")
    return size, round(dur, 3)


def select_keys(manifest: dict, phase: str, explicit_keys: str | None) -> list[str]:
    if explicit_keys:
        keys = [k.strip() for k in explicit_keys.split(",") if k.strip()]
        missing = [k for k in keys if k not in manifest]
        if missing:
            raise KeyError(f"Keys missing from manifest.json: {missing}")
        return keys
    if phase == "audition":
        return AUDITION_KEYS
    if phase == "prologue":
        return [k for k in manifest if k.startswith(("cove_", "bo_", "pro_", "call_", "lyra_")) or k == "answer_0"]
    if phase == "heroes":
        return [k for k in manifest if k.startswith(("hero_", "grunt_"))]
    if phase == "story":
        return [
            k for k in manifest
            if k.startswith(("cove_", "bo_", "pro_", "call_", "answer_", "cs_", "lyra_", "town_lyra", "aldous_", "kaelen_", "seraphina_", "qg_", "ann_"))
        ]
    if phase == "bosses":
        return [k for k in manifest if k.startswith(("malakor_", "gronk_", "xeno_", "boss_", "wb_"))]
    raise ValueError(f"Unknown phase: {phase}")


def probe_duration(mp3: Path) -> float:
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(mp3)],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
    )
    return round(float(probe.stdout.strip()), 3) if probe.returncode == 0 else 0.0


def main():
    parser = argparse.ArgumentParser(description="Generate Gemini TTS voice acting for Chrono-Rift.")
    parser.add_argument("--phase", choices=["audition", "prologue", "heroes", "story", "bosses"], default="audition")
    parser.add_argument("--keys", help="Comma-separated manifest keys override")
    parser.add_argument("--out-dir", help="Output folder override")
    parser.add_argument("--workers", type=int, default=1, help="Parallel generation workers (default 1)")
    parser.add_argument("--dry-run", action="store_true", help="List selected keys/casting without calling API")
    parser.add_argument("--overwrite", action="store_true", help="Overwrite existing output MP3s")
    args = parser.parse_args()

    base_manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    manifest = dict(base_manifest)
    if PROLOGUE_SCRIPT_PATH.exists():
        prologue_defs = json.loads(PROLOGUE_SCRIPT_PATH.read_text(encoding="utf-8"))
        for pk, pv in prologue_defs.items():
            manifest.setdefault(pk, pv)
    keys = select_keys(manifest, args.phase, args.keys)
    out_dir = Path(args.out_dir) if args.out_dir else (AUDITION_DIR if args.phase == "audition" else MANIFEST_PATH.parent)

    print(f"[plan] phase={args.phase} count={len(keys)} workers={args.workers} out_dir={out_dir}")
    if args.dry_run:
        for k in keys:
            entry = manifest[k]
            prof = profile_for_key(k, entry)
            print(f"  - {k}: speaker={entry['speaker']!r} voice={prof['voice']} text={entry['text']!r}")
        return

    api_key = load_api_key()
    tl = threading.local()
    state = {"mode": None, "model": None}

    def prompt_for(key: str):
        entry = manifest[key]
        prof = profile_for_key(key, entry)
        text = entry["text"]
        if prof.get("is_grunt"):
            p = f"{prof['direction']} \"{text}\""
        else:
            p = (
                f"{prof['direction']}\n\n"
                f"Read this line aloud with full emotion and no extra commentary:\n"
                f"\"{text}\""
            )
        return entry, prof, p

    # Prime / auto-detect working mode & model on the first non-cached key
    first_prefetched = {}
    need_gen = [k for k in keys if args.overwrite or not (out_dir / f"{k}.mp3").exists()]
    if need_gen:
        k0 = need_gen[0]
        _, prof0, p0 = prompt_for(k0)
        client0, mode, model, pair0 = detect_working_backend(api_key, prof0["voice"], p0)
        state["mode"] = mode
        state["model"] = model
        tl.client = client0
        first_prefetched[k0] = pair0

    def get_client():
        c = getattr(tl, "client", None)
        if c is None:
            c = make_client(state["mode"], api_key)
            tl.client = c
        return c

    results = {}
    failures = []

    def process_one(idx: int, key: str):
        entry, prof, prompt = prompt_for(key)
        out_mp3 = out_dir / f"{key}.mp3"
        if out_mp3.exists() and not args.overwrite:
            dur = probe_duration(out_mp3)
            size = out_mp3.stat().st_size
            return key, entry, prof, size, dur, "cached"
        if key in first_prefetched:
            raw_bytes, mime = first_prefetched[key]
        else:
            raw_bytes, mime = synthesize_audio_bytes(get_client(), state["model"], prof["voice"], prompt, api_key=api_key)
        size, dur = process_with_ffmpeg(raw_bytes, mime, out_mp3, prof.get("fx"), is_grunt=bool(prof.get("is_grunt")))
        return key, entry, prof, size, dur, prof["voice"]

    if args.workers <= 1 or len(keys) <= 2:
        for idx, key in enumerate(keys):
            try:
                k, entry, prof, size, dur, tag = process_one(idx, key)
                results[k] = (entry, prof, size, dur)
                print(f"[{idx + 1}/{len(keys)}] {k} ({tag}): {size} B, {dur:.3f}s")
            except Exception as exc:
                print(f"[ERR] {key}: {redact(str(exc), api_key)}", file=sys.stderr)
                failures.append(key)
    else:
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = {pool.submit(process_one, i, k): (i, k) for i, k in enumerate(keys)}
            done_n = 0
            for fut in as_completed(futs):
                i, key = futs[fut]
                done_n += 1
                try:
                    k, entry, prof, size, dur, tag = fut.result()
                    results[k] = (entry, prof, size, dur)
                    print(f"[{done_n}/{len(keys)}] {k} ({tag}): {size} B, {dur:.3f}s", flush=True)
                except Exception as exc:
                    print(f"[ERR {done_n}/{len(keys)}] {key}: {redact(str(exc), api_key)}", file=sys.stderr, flush=True)
                    failures.append(key)

    if args.phase == "audition":
        audition_records = []
        for k in keys:
            if k not in results:
                continue
            entry, prof, size, dur = results[k]
            speaker_display = "Astral Arcanist" if entry.get("speaker") == "Reaper Arcanist" else entry.get("speaker", "")
            audition_records.append({
                "key": k,
                "speaker": speaker_display,
                "voice": prof["voice"],
                "voiceNote": prof["note"],
                "portrait": prof["portrait"],
                "text": entry["text"],
                "oldFile": entry["file"],
                "oldDur": entry.get("dur", 0),
                "newFile": f"assets/audio/voice_audition/{k}.mp3",
                "newDur": dur,
                "bytes": size,
            })
        manifest_out = out_dir / "audition_manifest.json"
        manifest_out.write_text(json.dumps(audition_records, indent=2), encoding="utf-8")
        print(f"[done] Wrote {manifest_out}")
    else:
        updated = 0
        out_manifest = dict(base_manifest)
        for k, (entry, _prof, _size, dur) in results.items():
            if dur > 0 and (MANIFEST_PATH.parent / f"{k}.mp3").exists():
                merged = dict(entry)
                merged["dur"] = dur
                out_manifest[k] = merged
                updated += 1
        MANIFEST_PATH.write_text(json.dumps(out_manifest, indent=1, ensure_ascii=False), encoding="utf-8")
        print(f"[done] Updated {updated} durations in {MANIFEST_PATH}; failures={len(failures)} {failures}")
        if failures:
            sys.exit(1)


if __name__ == "__main__":
    main()
