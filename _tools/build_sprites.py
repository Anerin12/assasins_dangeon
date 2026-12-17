#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка атласа спрайтов для игры «Assassin's Dungeon».

Рисует спрайты программно и складывает их в один атлас — так же, как это
описано в п. 3.2 учебного пособия: одно изображение плюс JSON-описание
формата JSON-TPHASH (его создаёт, например, Leshy SpriteSheet Tool).

Именование кадров повторяет соглашение пособия: имя спрайта зависит от
направления движения и номера кадра, например `player_left_1`.

Запуск:
    python3 -I _tools/build_sprites.py
    python3 -I _tools/build_sprites.py --sheet /tmp/sprites.png
"""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public/assets/images/characters"

SIZE = 32          # размер кадра
COLUMNS = 8        # кадров в строке атласа
DIRECTIONS = ("up", "down", "left", "right")

# Палитры: тело/плащ, отделка, кожа, тень.
PLAYER = ((48, 56, 92), (176, 48, 48), (214, 178, 140), (24, 28, 46))
SKELETON = ((226, 222, 208), (150, 146, 134), (240, 238, 228), (120, 116, 104))
GOBLIN = ((92, 142, 72), (58, 96, 48), (150, 196, 120), (44, 72, 36))
GHOST = ((150, 190, 214), (96, 138, 170), (206, 228, 240), (110, 150, 180))


def blank():
    return Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))


def draw_humanoid(palette, direction, step):
    """Фигурка в плаще: четыре направления и два кадра шага."""
    body, trim, skin, shade = palette
    image = blank()
    draw = ImageDraw.Draw(image)

    # Ноги: на втором кадре шаг смещён.
    if step == 0:
        draw.rectangle([11, 24, 14, 30], fill=shade)
        draw.rectangle([17, 24, 20, 30], fill=shade)
    else:
        draw.rectangle([12, 25, 15, 30], fill=shade)
        draw.rectangle([16, 23, 19, 29], fill=shade)

    # Плащ и капюшон.
    draw.polygon([(16, 9), (25, 27), (7, 27)], fill=body)
    draw.polygon([(16, 12), (22, 26), (10, 26)], fill=trim)
    draw.ellipse([9, 3, 22, 16], fill=body)
    draw.ellipse([9, 2, 22, 7], fill=shade)

    # Лицо: при движении вверх его не видно.
    if direction == "up":
        draw.ellipse([12, 7, 19, 15], fill=shade)
    else:
        draw.ellipse([11, 7, 20, 16], fill=skin)

        if direction == "down":
            draw.rectangle([13, 10, 14, 12], fill=shade)
            draw.rectangle([17, 10, 18, 12], fill=shade)
        elif direction == "left":
            draw.rectangle([12, 10, 13, 12], fill=shade)
        else:
            draw.rectangle([18, 10, 19, 12], fill=shade)

    return image


def draw_ghost(palette, direction, step):
    """Призрак: та же схема, но без ног и с рваным низом."""
    body, trim, skin, shade = palette
    image = blank()
    draw = ImageDraw.Draw(image)

    draw.ellipse([6, 4, 25, 24], fill=body)
    draw.polygon([(6, 18), (25, 18), (25, 27), (21, 24), (17, 28), (13, 24), (9, 28), (6, 25)], fill=body)
    draw.ellipse([11, 10, 13, 14], fill=shade)
    draw.ellipse([18, 10, 20, 14], fill=shade)

    if direction == "left":
        draw.ellipse([9, 11, 11, 15], fill=shade)
    elif direction == "right":
        draw.ellipse([20, 11, 22, 15], fill=shade)

    if step == 1:
        image = Image.blend(image, blank(), 0.15)

    return image


def draw_potion(color):
    image = blank()
    draw = ImageDraw.Draw(image)
    draw.rectangle([13, 5, 18, 9], fill=(140, 120, 96))
    draw.rectangle([12, 8, 19, 11], fill=(196, 204, 214))
    draw.ellipse([8, 11, 23, 28], fill=(214, 220, 230))
    draw.ellipse([10, 15, 21, 26], fill=color)
    draw.rectangle([12, 12, 14, 16], fill=(255, 255, 255, 120))
    return image


def draw_coin():
    image = blank()
    draw = ImageDraw.Draw(image)
    draw.ellipse([8, 8, 23, 23], fill=(196, 150, 40))
    draw.ellipse([10, 10, 21, 21], fill=(240, 200, 72))
    draw.rectangle([15, 13, 16, 19], fill=(180, 136, 32))
    return image


def draw_key():
    image = blank()
    draw = ImageDraw.Draw(image)
    draw.ellipse([8, 8, 17, 17], outline=(226, 190, 80), width=3)
    draw.rectangle([15, 13, 22, 16], fill=(226, 190, 80))
    draw.rectangle([20, 15, 22, 20], fill=(226, 190, 80))
    draw.rectangle([17, 15, 19, 19], fill=(226, 190, 80))
    return image


def draw_boot():
    image = blank()
    draw = ImageDraw.Draw(image)
    draw.rectangle([11, 8, 18, 20], fill=(120, 78, 48))
    draw.rectangle([11, 18, 25, 24], fill=(150, 100, 60))
    draw.rectangle([11, 22, 25, 24], fill=(88, 58, 36))
    draw.rectangle([13, 10, 16, 12], fill=(170, 130, 90))
    return image


def draw_exit(step):
    image = blank()
    draw = ImageDraw.Draw(image)
    draw.rectangle([6, 8, 25, 30], fill=(96, 96, 108))
    draw.rectangle([9, 11, 22, 30], fill=(24, 20, 32))
    glow = (120, 90, 180) if step == 0 else (160, 130, 220)
    draw.ellipse([11, 13, 20, 27], fill=glow)
    draw.ellipse([13, 17, 18, 24], fill=(240, 230, 255, 180))
    return image


def draw_rocket(direction):
    image = blank()
    draw = ImageDraw.Draw(image)
    draw.ellipse([10, 10, 21, 21], fill=(226, 96, 48))
    draw.ellipse([13, 13, 18, 18], fill=(255, 196, 120))

    tail = {
        "up": [14, 22, 17, 29],
        "down": [14, 2, 17, 9],
        "left": [22, 14, 29, 17],
        "right": [2, 14, 9, 17],
    }[direction]
    draw.rectangle(tail, fill=(120, 60, 40))
    return image


def build_frames():
    """Все кадры атласа в порядке укладки."""
    frames = []

    for direction in DIRECTIONS:
        for step in (0, 1):
            frames.append((f"player_{direction}_{step + 1}", draw_humanoid(PLAYER, direction, step)))

    for name, palette, painter in (
        ("skeleton", SKELETON, draw_humanoid),
        ("goblin", GOBLIN, draw_humanoid),
        ("ghost", GHOST, draw_ghost),
    ):
        for direction in DIRECTIONS:
            for step in (0, 1):
                frames.append((f"enemy_{name}_{direction}_{step + 1}", painter(palette, direction, step)))

    frames.append(("bonus_heal", draw_potion((206, 64, 64))))
    frames.append(("bonus_score", draw_coin()))
    frames.append(("bonus_key", draw_key()))
    frames.append(("bonus_speed", draw_boot()))

    frames.append(("exit_1", draw_exit(0)))
    frames.append(("exit_2", draw_exit(1)))

    for direction in DIRECTIONS:
        frames.append((f"rocket_{direction}", draw_rocket(direction)))

    return frames


def build_atlas(frames):
    rows = (len(frames) + COLUMNS - 1) // COLUMNS
    atlas = Image.new("RGBA", (COLUMNS * SIZE, rows * SIZE), (0, 0, 0, 0))
    description = {"frames": {}, "meta": {}}

    for index, (name, image) in enumerate(frames):
        column = index % COLUMNS
        row = index // COLUMNS
        x, y = column * SIZE, row * SIZE
        atlas.paste(image, (x, y))
        description["frames"][name] = {
            "frame": {"x": x, "y": y, "w": SIZE, "h": SIZE},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": SIZE, "h": SIZE},
            "sourceSize": {"w": SIZE, "h": SIZE},
        }

    description["meta"] = {
        "app": "https://www.leshylabs.com/apps/sstool/",
        "version": "Assassin's Dungeon sprite builder",
        "image": "atlas.png",
        "format": "RGBA8888",
        "size": {"w": atlas.width, "h": atlas.height},
        "scale": 1,
    }

    return atlas, description


def main():
    parser = argparse.ArgumentParser(description="Сборка атласа спрайтов")
    parser.add_argument("--sheet", help="куда сохранить контактный лист для просмотра")
    arguments = parser.parse_args()

    frames = build_frames()
    atlas, description = build_atlas(frames)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT_DIR / "atlas.png")
    (OUT_DIR / "atlas.json").write_text(
        json.dumps(description, ensure_ascii=False, indent=1), encoding="utf-8"
    )

    print(f"кадров   : {len(frames)}")
    print(f"атлас    : {atlas.width}×{atlas.height} px")
    print(f"png      : {(OUT_DIR / 'atlas.png').relative_to(ROOT)}")
    print(f"json     : {(OUT_DIR / 'atlas.json').relative_to(ROOT)}")

    if arguments.sheet:
        scale = 4
        sheet = atlas.resize((atlas.width * scale, atlas.height * scale), Image.NEAREST)
        sheet.save(arguments.sheet)
        print(f"лист     : {arguments.sheet}")


if __name__ == "__main__":
    main()