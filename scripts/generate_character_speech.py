import argparse
import asyncio
import json
import os
import time
import uuid
from pathlib import Path

import edge_tts


MPEG1_BITRATES = {
    1: (0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448),
    2: (0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384),
    3: (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320),
}
MPEG2_BITRATES = {
    1: (0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448),
    2: (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160),
    3: (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160),
}


def mpeg_duration(path: Path) -> float:
    data = path.read_bytes()
    if len(data) <= 1024:
        raise RuntimeError("missing or empty audio")

    offset = 0
    if len(data) >= 10 and data[:3] == b"ID3":
        id3_size = ((data[6] & 0x7F) << 21) | ((data[7] & 0x7F) << 14) | ((data[8] & 0x7F) << 7) | (data[9] & 0x7F)
        offset = 10 + id3_size + (10 if data[5] & 0x10 else 0)
    end = len(data)
    if end - offset >= 128 and data[end - 128:end - 125] == b"TAG":
        end -= 128

    duration = 0.0
    frames = 0
    while offset < end:
        if offset + 4 > end or data[offset] != 0xFF or data[offset + 1] & 0xE0 != 0xE0:
            raise RuntimeError(f"invalid MPEG frame header at byte {offset}")
        version_bits = (data[offset + 1] >> 3) & 0x3
        layer_bits = (data[offset + 1] >> 1) & 0x3
        if version_bits == 1 or layer_bits == 0:
            raise RuntimeError(f"unsupported MPEG frame at byte {offset}")
        version = 1 if version_bits == 3 else 2 if version_bits == 2 else 2.5
        layer = 4 - layer_bits
        bitrate_index = (data[offset + 2] >> 4) & 0xF
        sample_rate_index = (data[offset + 2] >> 2) & 0x3
        if bitrate_index in (0, 15) or sample_rate_index == 3:
            raise RuntimeError(f"invalid MPEG bitrate or sample rate at byte {offset}")
        bitrate = (MPEG1_BITRATES if version == 1 else MPEG2_BITRATES)[layer][bitrate_index]
        sample_rate = (44100, 48000, 32000)[sample_rate_index] // (1 if version == 1 else 2 if version == 2 else 4)
        padding = (data[offset + 2] >> 1) & 1
        if layer == 1:
            frame_length = (12 * bitrate * 1000 // sample_rate + padding) * 4
        else:
            coefficient = 72 if layer == 3 and version != 1 else 144
            frame_length = coefficient * bitrate * 1000 // sample_rate + padding
        samples = 384 if layer == 1 else 1152 if layer == 2 or version == 1 else 576
        if offset + frame_length > end:
            raise RuntimeError(f"truncated MPEG frame at byte {offset}")
        duration += samples / sample_rate
        frames += 1
        offset += frame_length

    if frames == 0:
        raise RuntimeError("audio contains no MPEG frames")
    return duration


def audio_validation_error(path: Path, text: str) -> str | None:
    try:
        duration = mpeg_duration(path)
    except Exception as error:
        return str(error)
    required_duration = max(0.65, len(text.strip()) / 20)
    if duration + 0.1 < required_duration:
        return f"duration {duration:.2f}s is below {required_duration:.2f}s"
    return None


async def generate_clip(clip, output_path, semaphore, force, retries=5):
    destination = output_path / Path(clip["file"]).name
    if not force and audio_validation_error(destination, clip["text"]) is None:
        return "skipped"

    async with semaphore:
        if not force and audio_validation_error(destination, clip["text"]) is None:
            return "skipped"

        for attempt in range(1, retries + 1):
            temporary = destination.with_name(f"{destination.name}.{os.getpid()}.{uuid.uuid4().hex}.part")
            try:
                communicate = edge_tts.Communicate(
                    clip["text"],
                    clip["voice"],
                    rate=clip["rate"],
                    pitch=clip["pitch"],
                    connect_timeout=20,
                    receive_timeout=90,
                )
                await communicate.save(str(temporary))
                validation_error = audio_validation_error(temporary, clip["text"])
                if validation_error:
                    raise RuntimeError(validation_error)
                duration = mpeg_duration(temporary)
                os.replace(temporary, destination)
                print(f"GENERATED {destination.name} ({duration:.2f}s)", flush=True)
                return "generated"
            except Exception as error:
                try:
                    temporary.unlink(missing_ok=True)
                except OSError:
                    pass
                if attempt == retries:
                    print(f"FAILED {destination.name}: {error}", flush=True)
                    return "failed"
                await asyncio.sleep(min(2 ** attempt, 20))
    return "failed"


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=Path(__file__).with_name("..") / "public/audio/characters/manifest.json")
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("..") / "public/audio/characters")
    parser.add_argument("--concurrency", type=int, default=4)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    clips = manifest["clips"][: args.limit] if args.limit else manifest["clips"]

    if args.check:
        invalid = []
        for clip in clips:
            destination = args.output / Path(clip["file"]).name
            error = audio_validation_error(destination, clip["text"])
            if error:
                invalid.append((destination.name, error))
        for name, error in invalid:
            print(f"INVALID {name}: {error}", flush=True)
        print(f"Validated {len(clips)} clips: {len(clips) - len(invalid)} valid, {len(invalid)} invalid.", flush=True)
        if invalid:
            raise SystemExit(1)
        return

    args.output.mkdir(parents=True, exist_ok=True)
    semaphore = asyncio.Semaphore(max(1, args.concurrency))
    started = time.monotonic()
    results = await asyncio.gather(*(generate_clip(clip, args.output, semaphore, args.force) for clip in clips))
    counts = {status: results.count(status) for status in set(results)}
    print(f"Completed in {time.monotonic() - started:.1f}s: {counts}", flush=True)
    if results.count("failed"):
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
