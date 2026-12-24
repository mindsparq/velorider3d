#!/usr/bin/env python3
"""Generate the original banter voice clips for VeloRider3D.

Uses the system Flite speech libraries (cmu_us_slt female, cmu_us_rms male,
cmu_us_awb Scottish male) through ctypes and encodes the trimmed speech to
compact mono MP3 with libmp3lame. Each rider line is rendered in BOTH female
and male voices (<id>_f.mp3, <id>_m.mp3). Enemy lines are rendered in the
voice assigned in banter-data.json.

Run from the project root:  python3 scripts/gen_voices.py
"""
from __future__ import annotations

import array
import ctypes
import json
import os
import sys
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_PATH = os.path.join(ROOT, "src", "game", "banter-data.json")
OUT_DIR = os.path.join(ROOT, "public", "audio", "voice")
LIB_DIR = b"/usr/lib/x86_64-linux-gnu"
OUT_RATE = 16000
MP3_BITRATE = 32  # kbps mono -> ~4 KB/s, ~1 MB for the whole cast

flite = ctypes.CDLL("libflite.so.1")
flite.flite_init()
flite.flite_text_to_wave.restype = ctypes.c_void_p
flite.flite_text_to_wave.argtypes = [ctypes.c_char_p, ctypes.c_void_p]
flite.cst_wave_save_riff.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
flite.delete_wave.argtypes = [ctypes.c_void_p]
flite.feat_set_float.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_float]

lame = ctypes.CDLL("libmp3lame.so.0")
lame.lame_init.restype = ctypes.c_void_p
lame.lame_set_in_samplerate.argtypes = [ctypes.c_void_p, ctypes.c_int]
lame.lame_set_out_samplerate.argtypes = [ctypes.c_void_p, ctypes.c_int]
lame.lame_set_num_channels.argtypes = [ctypes.c_void_p, ctypes.c_int]
lame.lame_set_brate.argtypes = [ctypes.c_void_p, ctypes.c_int]
lame.lame_set_mode.argtypes = [ctypes.c_void_p, ctypes.c_int]
lame.lame_set_quality.argtypes = [ctypes.c_void_p, ctypes.c_int]
lame.lame_init_params.argtypes = [ctypes.c_void_p]
lame.lame_init_params.restype = ctypes.c_int
lame.lame_encode_buffer.argtypes = [
    ctypes.c_void_p, ctypes.POINTER(ctypes.c_short), ctypes.POINTER(ctypes.c_short),
    ctypes.c_int, ctypes.c_char_p, ctypes.c_int,
]
lame.lame_encode_buffer.restype = ctypes.c_int
lame.lame_encode_flush.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
lame.lame_encode_flush.restype = ctypes.c_int
lame.lame_close.argtypes = [ctypes.c_void_p]
lame.lame_close.restype = ctypes.c_int


class CSTVoice(ctypes.Structure):
    _fields_ = [
        ("name", ctypes.c_char_p),
        ("features", ctypes.c_void_p),
        ("utt_init", ctypes.c_void_p),
        ("utt_synth", ctypes.c_void_p),
        ("utt_synth_phones", ctypes.c_void_p),
    ]


def load_voice(lib_name: str, symbol: str) -> tuple[ctypes.c_void_p, ctypes.c_void_p]:
    lib = ctypes.CDLL(lib_name)
    fn = getattr(lib, symbol)
    fn.restype = ctypes.c_void_p
    fn.argtypes = [ctypes.c_char_p]
    voice = fn(LIB_DIR)
    if not voice:
        raise RuntimeError(f"Failed to register voice {symbol}")
    features = ctypes.cast(voice, ctypes.POINTER(CSTVoice)).contents.features
    return voice, features


VOICES = {
    "slt": load_voice("libflite_cmu_us_slt.so.1", "register_cmu_us_slt"),
    "rms": load_voice("libflite_cmu_us_rms.so.1", "register_cmu_us_rms"),
    "awb": load_voice("libflite_cmu_us_awb.so.1", "register_cmu_us_awb"),
}
# Speech pacing per voice. Enemy clips are later pitched down/up in Web Audio,
# so they are generated slightly faster to land at a natural final duration.
STRETCH = {"rider_f": 0.86, "rider_m": 0.86, "enemy_m": 0.68, "enemy_f": 0.9}


def synth(text: str, voice_key: str, tmp_wav: str, stretch: float) -> tuple[list[int], int]:
    voice, features = VOICES[voice_key]
    flite.feat_set_float(features, b"duration_stretch", ctypes.c_float(stretch))
    w = flite.flite_text_to_wave(text.encode("utf-8"), voice)
    if not w:
        raise RuntimeError(f"Flite failed for: {text}")
    flite.cst_wave_save_riff(w, tmp_wav.encode("utf-8"))
    flite.delete_wave(w)
    with wave.open(tmp_wav, "rb") as f:
        rate = f.getframerate()
        channels = f.getnchannels()
        raw = f.readframes(f.getnframes())
    samples = array.array("h")
    samples.frombytes(raw)
    if sys.byteorder == "big":
        samples.byteswap()
    if channels > 1:
        samples = samples[::channels]
    return list(samples), rate


def trim(samples: list[int], rate: int) -> list[int]:
    if not samples:
        return samples
    peak = max(abs(v) for v in samples) or 1
    threshold = max(160, int(peak * 0.025))
    start = 0
    while start < len(samples) and abs(samples[start]) < threshold:
        start += 1
    end = len(samples) - 1
    while end > start and abs(samples[end]) < threshold:
        end -= 1
    pad = int(rate * 0.035)
    return samples[max(0, start - pad) : min(len(samples), end + pad)]


def compress_pauses(samples: list[int], rate: int) -> list[int]:
    """Shorten dead air between words so banter feels snappy."""
    win = max(1, int(rate * 0.01))
    threshold = 260
    silent = []
    for i in range(0, len(samples), win):
        chunk = samples[i : i + win]
        silent.append(max(abs(v) for v in chunk) < threshold if chunk else True)
    max_run = int(0.2 / 0.01)  # collapse silent runs longer than 200 ms
    keep_run = int(0.11 / 0.01)
    out: list[int] = []
    i = 0
    n = len(silent)
    while i < n:
        if not silent[i]:
            out.extend(samples[i * win : (i + 1) * win])
            i += 1
            continue
        j = i
        while j < n and silent[j]:
            j += 1
        run = j - i
        take = keep_run if run > max_run else run
        out.extend(samples[i * win : (i + take) * win])
        i = j
    return out


def normalize(samples: list[int], peak_target: float = 0.88) -> list[int]:
    peak = max((abs(v) for v in samples), default=1) or 1
    gain = (32767 * peak_target) / peak
    return [max(-32768, min(32767, int(v * gain))) for v in samples]


def encode_mp3(samples: list[int], rate: int, out_path: str) -> None:
    gfp = lame.lame_init()
    if not gfp:
        raise RuntimeError("lame_init failed")
    lame.lame_set_in_samplerate(gfp, rate)
    lame.lame_set_out_samplerate(gfp, rate)
    lame.lame_set_num_channels(gfp, 1)
    lame.lame_set_brate(gfp, MP3_BITRATE)
    lame.lame_set_mode(gfp, 3)  # MONO
    lame.lame_set_quality(gfp, 5)
    if lame.lame_init_params(gfp) < 0:
        raise RuntimeError("lame_init_params failed")
    pcm = array.array("h", samples)
    pcm_ptr = (ctypes.c_short * len(pcm)).from_buffer(pcm)
    buf_size = len(pcm) + 16384
    out_buf = ctypes.create_string_buffer(buf_size)
    written = lame.lame_encode_buffer(gfp, pcm_ptr, pcm_ptr, len(pcm), out_buf, buf_size)
    if written < 0:
        raise RuntimeError("lame_encode_buffer failed")
    data = bytearray(out_buf.raw[:written])
    flushed = lame.lame_encode_flush(gfp, out_buf, buf_size)
    if flushed > 0:
        data.extend(out_buf.raw[:flushed])
    lame.lame_close(gfp)
    with open(out_path, "wb") as f:
        f.write(bytes(data))


def process_line(text: str, voice_key: str, actor_key: str, out_path: str, tmp_wav: str) -> tuple[float, int]:
    samples, rate = synth(text, voice_key, tmp_wav, STRETCH[actor_key])
    samples = trim(samples, rate)
    samples = compress_pauses(samples, rate)
    samples = normalize(samples)
    encode_mp3(samples, rate, out_path)
    size = os.path.getsize(out_path)
    return len(samples) / rate, size


def main() -> None:
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    os.makedirs(OUT_DIR, exist_ok=True)
    for name in os.listdir(OUT_DIR):
        if name.endswith((".wav", ".mp3")):
            os.remove(os.path.join(OUT_DIR, name))
    tmp_wav = "/tmp/opencode/_flite_tmp.wav"
    os.makedirs("/tmp/opencode", exist_ok=True)

    total_bytes = 0
    total_sec = 0.0
    rows = []
    seen = set()
    for line in data["lines"]:
        lid = line["id"]
        text = line["text"]
        if line["speaker"] == "rider":
            jobs = [("slt", "rider_f", f"{lid}_f.mp3"), ("rms", "rider_m", f"{lid}_m.mp3")]
        else:
            actor = line.get("actor", "enemy_m")
            voice_key = "awb" if actor == "enemy_m" else "slt"
            jobs = [(voice_key, actor, f"{lid}.mp3")]
        for voice_key, actor_key, filename in jobs:
            if filename in seen:
                raise RuntimeError(f"Duplicate clip filename {filename}")
            seen.add(filename)
            dur, nbytes = process_line(text, voice_key, actor_key, os.path.join(OUT_DIR, filename), tmp_wav)
            total_bytes += nbytes
            total_sec += dur
            rows.append((filename, voice_key, dur, nbytes))

    # Manifest lets the game schedule captions/ducking before the small MP3
    # clips finish decoding on first play.
    manifest = {os.path.splitext(filename)[0]: round(dur, 3) for filename, _vk, dur, _nb in rows}
    with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8") as mf:
        json.dump(manifest, mf, separators=(",", ":"))

    print(f"Generated {len(rows)} clips, {total_sec:.1f}s, {total_bytes / 1024 / 1024:.2f} MB -> {OUT_DIR}")
    for filename, voice_key, dur, nbytes in rows:
        print(f"  {filename:24s} {voice_key:4s} {dur:5.2f}s {nbytes / 1024:5.1f}KB")


if __name__ == "__main__":
    main()
