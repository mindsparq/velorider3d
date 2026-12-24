#!/usr/bin/env python3
"""Generate warm, conversational neural voice clips (EN / NE / HI) for VeloRider 3D.

Uses Microsoft's latest conversational Multilingual Neural Voices via `edge-tts`
with ZERO artificial pitch shifting (`pitch="+0Hz"`), organizing clips cleanly so
you can drop in your own studio recordings anytime at:
  public/audio/voice/<en|ne|hi>/<clip_id>.mp3

Also writes:
  - `public/audio/voice/manifest.json` (clip duration lookup in seconds)
  - `docs/VOICE_RECORDING_SCRIPT_EN_NP_HI.md` (recording script for custom VO)
"""
from __future__ import annotations

import asyncio
import json
import os
import shutil
import sys

try:
    import edge_tts
except ImportError:
    sys.exit("edge-tts not installed. Install with: pip install edge-tts")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_PATH = os.path.join(ROOT, "src", "game", "banter-data.json")
OUT_DIR = os.path.join(ROOT, "public", "audio", "voice")
SCRIPT_DOC = os.path.join(ROOT, "docs", "VOICE_RECORDING_SCRIPT_EN_NP_HI.md")

NEURAL_VOICES = {
    "en": {
        "rider_f": "en-US-AvaMultilingualNeural",
        "rider_m": "en-US-AndrewMultilingualNeural",
        "crew": "en-US-BrianMultilingualNeural",
        "enemy_m": "en-AU-WilliamMultilingualNeural",
        "enemy_f": "en-US-EmmaMultilingualNeural",
    },
    "ne": {
        "rider_f": "ne-NP-HemkalaNeural",
        "rider_m": "ne-NP-SagarNeural",
    },
    "hi": {
        "rider_f": "hi-IN-SwaraNeural",
        "rider_m": "hi-IN-MadhurNeural",
    },
}

# Keep pitch natural (+0Hz) so speech sounds human, never robotic or chipmunk-y.
MOOD_RATE = {
    "urgent": "+8%",
    "excited": "+5%",
    "happy": "+2%",
    "pain": "+2%",
    "normal": "+0%",
}

BITRATE_KBPS_FALLBACK = 48.0


def estimate_mp3_duration(path: str) -> float:
    try:
        data = open(path, "rb").read()
    except OSError:
        return 1.6
    pos = 0
    if len(data) >= 10 and data[:3] == b"ID3":
        size = ((data[6] & 0x7F) << 21) | ((data[7] & 0x7F) << 14) | ((data[8] & 0x7F) << 7) | (data[9] & 0x7F)
        pos = 10 + size

    br_v1_l3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
    br_v2_l3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
    sr_v1 = [44100, 48000, 32000, 0]
    sr_v2 = [22050, 24000, 16000, 0]
    sr_v25 = [11025, 12000, 8000, 0]

    total = 0.0
    frames = 0
    n = len(data)
    while pos + 4 <= n:
        if data[pos] == 0xFF and (data[pos + 1] & 0xE0) == 0xE0:
            ver_bits = (data[pos + 1] >> 3) & 0x03
            layer_bits = (data[pos + 1] >> 1) & 0x03
            br_idx = (data[pos + 2] >> 4) & 0x0F
            sr_idx = (data[pos + 2] >> 2) & 0x03
            pad = (data[pos + 2] >> 1) & 0x01
            if layer_bits == 1 and ver_bits != 1 and br_idx not in (0, 15) and sr_idx != 3:
                if ver_bits == 3:
                    sr = sr_v1[sr_idx]
                    br = br_v1_l3[br_idx] * 1000
                    samples = 1152
                    frame_len = int((144 * br) // sr + pad)
                else:
                    sr = sr_v2[sr_idx] if ver_bits == 2 else sr_v25[sr_idx]
                    br = br_v2_l3[br_idx] * 1000
                    samples = 576
                    frame_len = int((72 * br) // sr + pad)
                if frame_len > 0 and pos + frame_len <= n:
                    total += samples / sr
                    frames += 1
                    pos += frame_len
                    continue
        pos += 1

    if frames > 0 and total > 0.15:
        return round(total, 3)
    return round(max(0.4, (len(data) * 8.0) / (BITRATE_KBPS_FALLBACK * 1000.0)), 3)


def write_recording_script(data: dict) -> None:
    os.makedirs(os.path.dirname(SCRIPT_DOC), exist_ok=True)
    event_by_line: dict[str, list[str]] = {}
    for ev, exs in data["exchanges"].items():
        for ex in exs:
            for lid in ex["lines"]:
                event_by_line.setdefault(lid, [])
                if ev not in event_by_line[lid]:
                    event_by_line[lid].append(ev)

    md = [
        "# VeloRider 3D — Conversational Rider Voice Script (EN / NE / HI)",
        "",
        "Drop your own studio-recorded MP3 files directly into `public/audio/voice/<lang>/` using the exact filenames below to replace the bundled neural placeholder clips automatically.",
        "",
        "- **Format:** Mono MP3 (`48–96 kbps`, normalized `-14 LUFS`, tight silence)",
        "- **Male Rider:** `<lang>/<id>_m.mp3` · **Female Rider:** `<lang>/<id>_f.mp3`",
        "- **Crew Spotter / Enemy:** `en/<id>.mp3`",
        "",
        "| Clip ID | Speaker | Events | Mood | English (`en`) | Nepali (`ne`) | Hindi (`hi`) |",
        "| :--- | :--- | :--- | :--- | :--- | :--- | :--- |",
    ]
    for line in data["lines"]:
        lid = line["id"]
        spk = line.get("speaker", "rider")
        evs = ", ".join(event_by_line.get(lid, []))
        mood = line.get("mood", "normal")
        en = line.get("text", "").replace("|", "/")
        ne = line.get("ne", "—").replace("|", "/")
        hi = line.get("hi", "—").replace("|", "/")
        md.append(f"| `{lid}` | `{spk}` | `{evs}` | {mood} | {en} | {ne} | {hi} |")

    with open(SCRIPT_DOC, "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")
    print(f"Wrote recording script -> {SCRIPT_DOC}")


async def synth_one(
    sem: asyncio.Semaphore,
    key: str,
    text: str,
    voice: str,
    rate: str,
    out_path: str,
) -> tuple[str, float, int]:
    async with sem:
        last_err: Exception | None = None
        for attempt in range(4):
            try:
                comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch="+0Hz")
                await comm.save(out_path)
                if os.path.getsize(out_path) < 256:
                    raise RuntimeError("Generated audio file too small")
                dur = estimate_mp3_duration(out_path)
                return key, dur, os.path.getsize(out_path)
            except Exception as err:
                last_err = err
                await asyncio.sleep(1.0 * (attempt + 1))
        raise RuntimeError(f"Failed TTS for {key} ({voice}): {last_err}")


async def main() -> None:
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    write_recording_script(data)

    if os.path.exists(OUT_DIR):
        for entry in os.listdir(OUT_DIR):
            p = os.path.join(OUT_DIR, entry)
            if os.path.isfile(p) and entry.endswith(".mp3"):
                os.remove(p)
            elif os.path.isdir(p) and entry in ("en", "ne", "hi"):
                shutil.rmtree(p)
    for lang in ("en", "ne", "hi"):
        os.makedirs(os.path.join(OUT_DIR, lang), exist_ok=True)

    jobs = []
    for line in data["lines"]:
        lid = line["id"]
        mood = line.get("mood", "normal")
        rate = MOOD_RATE.get(mood, "+0%")
        spk = line["speaker"]
        if spk == "rider":
            for lang in ("en", "ne", "hi"):
                text = line.get("text") if lang == "en" else line.get(lang)
                if not text:
                    continue
                for actor_key, suffix in (("rider_f", "f"), ("rider_m", "m")):
                    voice = NEURAL_VOICES[lang][actor_key]
                    rel_key = f"{lang}/{lid}_{suffix}"
                    out_path = os.path.join(OUT_DIR, lang, f"{lid}_{suffix}.mp3")
                    jobs.append((rel_key, text, voice, rate, out_path))
        elif spk == "crew":
            voice = NEURAL_VOICES["en"]["crew"]
            rel_key = f"en/{lid}"
            out_path = os.path.join(OUT_DIR, "en", f"{lid}.mp3")
            jobs.append((rel_key, line["text"], voice, rate, out_path))
        else:
            actor = line.get("actor", "enemy_m")
            voice = NEURAL_VOICES["en"][actor]
            rel_key = f"en/{lid}"
            out_path = os.path.join(OUT_DIR, "en", f"{lid}.mp3")
            jobs.append((rel_key, line["text"], voice, rate, out_path))

    print(f"Generating {len(jobs)} conversational neural clips across EN / NE / HI...")
    sem = asyncio.Semaphore(5)
    results = await asyncio.gather(*(synth_one(sem, *j) for j in jobs))

    manifest = {key: dur for key, dur, _size in sorted(results)}
    total_bytes = sum(size for _k, _d, size in results)
    total_sec = sum(dur for _k, dur, _s in results)

    manifest_path = os.path.join(OUT_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as mf:
        json.dump(manifest, mf, separators=(",", ":"))

    print(f"DONE: {len(results)} clips, {total_sec:.1f}s total, {total_bytes / 1024 / 1024:.2f} MB -> {OUT_DIR}")


if __name__ == "__main__":
    asyncio.run(main())
