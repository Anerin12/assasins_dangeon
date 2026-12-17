#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Генерация звуковых эффектов игры «Assassin's Dungeon».

Звуки синтезируются программно, поэтому в репозитории нет сторонних
аудиоматериалов и вопросов с лицензиями не возникает.

Запуск:
    python3 -I _tools/make_sounds.py
"""

import math
import random
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public/assets/sounds"

RATE = 22050


def tone(frequency, duration, volume=0.35, wave_form="square", fade=0.01):
    """Один тон заданной формы."""
    count = int(RATE * duration)
    samples = []
    fade_count = max(1, int(RATE * fade))

    for index in range(count):
        phase = 2 * math.pi * frequency * index / RATE

        if wave_form == "square":
            value = 1.0 if math.sin(phase) >= 0 else -1.0
        elif wave_form == "saw":
            value = 2 * ((frequency * index / RATE) % 1.0) - 1.0
        else:
            value = math.sin(phase)

        # Плавное начало и конец, чтобы не было щелчков.
        envelope = min(1.0, index / fade_count, (count - index) / fade_count)

        samples.append(value * volume * envelope)

    return samples


def silence(duration):
    return [0.0] * int(RATE * duration)


def mix(*parts):
    length = max(len(part) for part in parts)
    result = [0.0] * length

    for part in parts:
        for index, value in enumerate(part):
            result[index] += value

    return result


def noise(duration, volume=0.2, seed=1):
    generator = random.Random(seed)
    count = int(RATE * duration)

    return [generator.uniform(-volume, volume) for _ in range(count)]


def sweep(start, end, duration, volume=0.32, wave_form="square"):
    """Тон с плавно меняющейся частотой."""
    count = int(RATE * duration)
    samples = []
    phase = 0.0

    for index in range(count):
        frequency = start + (end - start) * (index / count)
        phase += 2 * math.pi * frequency / RATE

        if wave_form == "square":
            value = 1.0 if math.sin(phase) >= 0 else -1.0
        else:
            value = math.sin(phase)

        envelope = min(1.0, (count - index) / (RATE * 0.05))

        samples.append(value * volume * envelope)

    return samples


def write(path, samples):
    path.parent.mkdir(parents=True, exist_ok=True)
    frames = bytearray()

    for value in samples:
        clipped = max(-1.0, min(1.0, value))
        frames += int(clipped * 32767).to_bytes(2, "little", signed=True)

    with wave.open(str(path), "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(RATE)
        stream.writeframes(bytes(frames))


def build():
    return {
        "fire.wav": sweep(880, 320, 0.12, 0.28),
        "pickup.wav": mix(
            tone(660, 0.07, 0.28),
            silence(0.06) + tone(990, 0.09, 0.28)
        ),
        "hurt.wav": mix(
            sweep(240, 90, 0.22, 0.34, "saw"),
            noise(0.06, 0.08, seed=3)
        ),
        "trap.wav": mix(tone(140, 0.05, 0.3, "square"), noise(0.08, 0.16, seed=5)),
        "door.wav": mix(noise(0.22, 0.16, seed=7), sweep(180, 120, 0.2, 0.16, "saw")),
        "exit.wav": mix(
            tone(523, 0.12, 0.22),
            silence(0.02) + tone(659, 0.12, 0.22),
            silence(0.04) + tone(784, 0.2, 0.24)
        ),
        "enemy-down.wav": sweep(520, 120, 0.24, 0.3),
        "game-over.wav": mix(
            tone(330, 0.2, 0.28, "saw"),
            silence(0.1) + tone(247, 0.3, 0.28, "saw"),
            silence(0.28) + tone(165, 0.5, 0.3, "saw")
        ),
        "win.wav": mix(
            tone(523, 0.14, 0.24),
            silence(0.08) + tone(659, 0.14, 0.24),
            silence(0.16) + tone(784, 0.14, 0.24),
            silence(0.24) + tone(1046, 0.4, 0.26)
        ),
    }


def main():
    sounds = build()

    for name, samples in sounds.items():
        path = OUT_DIR / name
        write(path, samples)
        print(f"{name:18} {len(samples) / RATE:5.2f} с")

    print(f"\nкаталог: {OUT_DIR.relative_to(ROOT)} ({len(sounds)} файлов)")


if __name__ == "__main__":
    main()