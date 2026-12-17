#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка атласа спрайтов для игры «Assassin's Dungeon».

Кадры берутся из свободного набора «0x72 DungeonTileset II» (лицензия CC0,
автор — 0x72, https://0x72.itch.io/dungeontileset-ii). Тот же набор уже
используется в игре как тайлсет карты, поэтому спрайты объектов и стены
нарисованы в одном стиле и с одним размером пиксела.

Собранные кадры складываются в один атлас — так, как это описано в п. 3.2
учебного пособия: одно изображение плюс JSON-описание формата JSON-TPHASH
(его создаёт, например, Leshy SpriteSheet Tool).

Именование кадров повторяет соглашение пособия: имя спрайта зависит от
направления движения и номера кадра, например `player_left_1`.

Запуск:
    python3 -I _tools/build_sprites.py
    python3 -I _tools/build_sprites.py --sheet /tmp/sprites.png
"""

import argparse
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "_tools/art/0x72/frames"
OUT_DIR = ROOT / "public/assets/images/characters"

ATLAS_WIDTH = 512   # ширина атласа; строки укладываются по ней
DIRECTIONS = ("up", "down", "left", "right")
STEPS = 4           # кадров в цикле ходьбы

# Кадры персонажей и предметов остаются одного размера с блоком карты
# (16×16): так они попадают на ту же пиксельную сетку, что и тайлы уровня.
# Единственное исключение — снаряд: нож поворачивается по направлению полёта
# и вписывается в квадрат, чтобы у всех четырёх кадров был общий размер.
ROCKET_BOX = (16, 16)

# Внешний вид противников по видам из `src/entity/enemy.js`.
ENEMY_STYLES = {
    "skeleton": "skelet_run_anim_f",
    "goblin": "goblin_run_anim_f",
    "ghost": "wogol_run_anim_f",
}

# Палитра набора — по ней нарисован единственный кадр, которого в наборе нет.
OUTLINE = (0x22, 0x22, 0x22, 255)
GOLD = (0xFA, 0xCB, 0x3E, 255)
GOLD_DARK = (0xC9, 0x9A, 0x25, 255)
GOLD_LIGHT = (0xFD, 0xF7, 0xED, 255)


def load(name):
    """Кадр набора по имени файла."""
    path = SOURCE / f"{name}.png"

    if not path.exists():
        raise SystemExit(f"нет кадра набора: {path}")

    return Image.open(path).convert("RGBA")


def mirror(image):
    """Отражение по горизонтали — движение влево."""
    return image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)


def pad(image, size):
    """Кадр по центру прозрачного прямоугольника `size`."""
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    canvas.alpha_composite(
        image, ((size[0] - image.width) // 2, (size[1] - image.height) // 2)
    )

    return canvas


def rotate_to(image, direction):
    """Поворот предмета по направлению полёта (предмет нарисован вверх)."""
    return {
        "up": image,
        "down": image.transpose(Image.Transpose.ROTATE_180),
        "left": image.transpose(Image.Transpose.ROTATE_90),
        "right": image.transpose(Image.Transpose.ROTATE_270),
    }[direction]


def draw_key():
    """Ключ: единственный кадр, которого в наборе нет.

    Нарисован в палитре набора и по той же сетке 16×16, что и остальные
    предметы, — `2` контур, `f` золото, `d` тень золота, `l` блик.
    """
    rows = [
        "................",
        "................",
        ".....22222......",
        "....2ffffl2.....",
        "...2ff2.2fl2....",
        "...2f2...2f2....",
        "...2ff2.2fl2....",
        "....2ffffl2.....",
        ".....2ffd2......",
        ".....2ffd2......",
        ".....2ffd2......",
        ".....2ffdf2.....",
        ".....2ffdf2.....",
        ".....2ffffl2....",
        ".....222222.....",
        "................",
    ]
    colors = {"2": OUTLINE, "f": GOLD, "d": GOLD_DARK, "l": GOLD_LIGHT}
    image = Image.new("RGBA", (16, 16), (0, 0, 0, 0))

    for y, row in enumerate(rows):
        for x, symbol in enumerate(row):
            if symbol in colors:
                image.putpixel((x, y), colors[symbol])

    return image


def build_frames():
    """Все кадры атласа в порядке укладки.

    Персонаж набора нарисован анфас, отдельных видов со спины и в профиль
    в нём нет: направление влево отличается зеркальным отражением, вверх и
    вниз совпадают. Имена кадров при этом остаются «как в пособии».
    """
    frames = []
    run = [load(f"knight_m_run_anim_f{step}") for step in range(STEPS)]

    for direction in DIRECTIONS:
        for step in range(STEPS):
            frame = run[step]
            frames.append((
                f"player_{direction}_{step + 1}",
                mirror(frame) if direction == "left" else frame,
            ))

    for style, prefix in ENEMY_STYLES.items():
        run = [load(f"{prefix}{step}") for step in range(STEPS)]

        for direction in DIRECTIONS:
            for step in range(STEPS):
                frame = run[step]
                frames.append((
                    f"enemy_{style}_{direction}_{step + 1}",
                    mirror(frame) if direction == "left" else frame,
                ))

    # Бонусы: зелье лечения, зелье скорости, сундук с очками и ключ.
    frames.append(("bonus_heal", load("flask_big_red")))
    frames.append(("bonus_speed", load("flask_big_green")))
    frames.append(("bonus_score", load("chest_full_open_anim_f0")))
    frames.append(("bonus_key", draw_key()))

    frames.append(("exit_1", load("doors_leaf_closed")))
    frames.append(("exit_2", load("doors_leaf_open")))

    knife = load("weapon_knife")

    for direction in DIRECTIONS:
        frames.append((f"rocket_{direction}", pad(rotate_to(knife, direction), ROCKET_BOX)))

    return frames


def build_atlas(frames):
    """Укладка кадров «полками»: слева направо, с переносом по ширине."""
    placements = []
    x = 0
    y = 0
    row_height = 0

    for name, image in frames:
        if x + image.width > ATLAS_WIDTH:
            x = 0
            y += row_height
            row_height = 0

        placements.append((name, image, x, y))
        x += image.width
        row_height = max(row_height, image.height)

    width = ATLAS_WIDTH
    height = y + row_height
    atlas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    description = {"frames": {}, "meta": {}}

    for name, image, x, y in placements:
        atlas.alpha_composite(image, (x, y))
        description["frames"][name] = {
            "frame": {"x": x, "y": y, "w": image.width, "h": image.height},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": image.width, "h": image.height},
            "sourceSize": {"w": image.width, "h": image.height},
        }

    description["meta"] = {
        "app": "https://www.leshylabs.com/apps/sstool/",
        "version": "Assassin's Dungeon sprite atlas (0x72 DungeonTileset II, CC0)",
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
