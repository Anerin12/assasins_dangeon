#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка карт уровней игры «Assassin's Dungeon».

Скрипт создаёт для каждого уровня исходник карты для редактора Tiled
(`tiled_prj/level-N.tmx`) и его экспорт в JSON (`public/assets/maps/level-N.json`),
который читает игра. Готовые `.tmx` открываются в Tiled и правятся как обычные карты.

Карты сознательно сделаны больше холста 1280×768: на них работает прокрутка
из п. 2.2 учебного пособия (`view`, `centerAt`, `isVisible`).

Уровни отличаются зерном генератора, поэтому подземелья получаются разными.

Запуск:
    python3 -I _tools/build_levels.py
    python3 -I _tools/build_levels.py --level 2 --preview /tmp/level2.png
"""

import argparse
import json
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

TILE = 16                      # размер блока
CORRIDOR = 3                   # ширина коридора в блоках
WALL_MARGIN = 4                # отступ карты от крайних комнат

# Описание уровней: зерно определяет планировку, остальное — размеры и наполнение.
LEVELS = [
    {
        "id": 1,
        "title": "Подземелья",
        "seed": 20261216,
        "width": 120,
        "height": 80,
        "rooms": (3, 2),
        "enemies": 7,
        "bonuses": 5,
        "traps": 24,
        "prizes": 10
    },
    {
        "id": 2,
        "title": "Катакомбы",
        "seed": 20261217,
        "width": 120,
        "height": 80,
        "rooms": (3, 2),
        "enemies": 7,
        "bonuses": 5,
        "traps": 26,
        "prizes": 10
    }
]

# Номера блоков повторяют те, что использует первая карта.
#
# Кромки стен (34–36, 115, 116) намеренно не используются: они нарисованы
# с прозрачным фоном и рассчитаны на подложку. Без подложки они читаются как
# светлые полосы в пустоте, а кирпичная кладка (42–44) самодостаточна и хорошо
# отличима от пола.
GID = {
    "floor": [74, 75, 76],
    "wall_body": [42, 43, 44],
    "door": [134],
    "trap": [133],
    "prize": [138, 139, 140, 141]
}

TILESETS = [
    {"firstgid": 1, "file": "dungeon-01.png", "count": 32, "columns": 4},
    {"firstgid": 33, "file": "dungeon-02.png", "count": 136, "columns": 8},
    {"firstgid": 169, "file": "dungeon-03.png", "count": 49, "columns": 7}
]

FLOOR, SOLID, DOORWAY = 0, 1, 2


class Dungeon:
    """Прямоугольная сетка: пол, стены и дверные проёмы."""

    def __init__(self, width, height):
        self.width = width
        self.height = height
        self.grid = [[SOLID] * width for _ in range(height)]
        self.rooms = []
        self.doors = []

    def inside(self, x, y):
        return 0 <= x < self.width and 0 <= y < self.height

    def is_floor(self, x, y):
        return self.inside(x, y) and self.grid[y][x] != SOLID

    def in_room(self, x, y):
        """Точка внутри какой-нибудь комнаты (а не в коридоре)."""
        return any(
            room_x <= x < room_x + room_w and room_y <= y < room_y + room_h
            for room_x, room_y, room_w, room_h in self.rooms
        )

    def carve_rect(self, x, y, width, height, value=FLOOR):
        for row in range(y, y + height):
            for col in range(x, x + width):
                if self.inside(col, row):
                    self.grid[row][col] = value

    def carve_h(self, x1, x2, y, value=FLOOR):
        for x in range(min(x1, x2), max(x1, x2) + 1):
            self.carve_rect(x, y - CORRIDOR // 2, 1, CORRIDOR, value)

    def carve_v(self, y1, y2, x, value=FLOOR):
        for y in range(min(y1, y2), max(y1, y2) + 1):
            self.carve_rect(x - CORRIDOR // 2, y, CORRIDOR, 1, value)


def centre(room):
    x, y, width, height = room

    return x + width // 2, y + height // 2


def build_rooms(spec, rng):
    """Комнаты по сетке: так они гарантированно не пересекаются."""
    columns, rows = spec["rooms"]
    cell_w = (spec["width"] - 2 * WALL_MARGIN) // columns
    cell_h = (spec["height"] - 2 * WALL_MARGIN) // rows
    rooms = []

    for row in range(rows):
        for column in range(columns):
            room_w = rng.randint(14, cell_w - 8)
            room_h = rng.randint(11, cell_h - 8)
            room_x = WALL_MARGIN + column * cell_w + rng.randint(3, cell_w - room_w - 3)
            room_y = WALL_MARGIN + row * cell_h + rng.randint(3, cell_h - room_h - 3)
            rooms.append((room_x, room_y, room_w, room_h))

    return rooms


def connect(dungeon, first, second, rng):
    """L-образный коридор между комнатами; в середине отрезка — дверь."""
    ax, ay = centre(first)
    bx, by = centre(second)

    # Ось отрезка нужна, чтобы проём перерезал коридор поперёк, а не вырезал
    # в стене квадратную камеру.
    segments = []

    if rng.random() < 0.5:
        dungeon.carve_v(ay, by, ax)
        segments.append(([(ax, y) for y in range(min(ay, by), max(ay, by) + 1)], "v"))
        dungeon.carve_h(ax, bx, by)
        segments.append(([(x, by) for x in range(min(ax, bx), max(ax, bx) + 1)], "h"))
    else:
        dungeon.carve_h(ax, bx, ay)
        segments.append(([(x, ay) for x in range(min(ax, bx), max(ax, bx) + 1)], "h"))
        dungeon.carve_v(ay, by, bx)
        segments.append(([(bx, y) for y in range(min(ay, by), max(ay, by) + 1)], "v"))

    # Дверь ставится в середине того отрезка, который проходит вне комнат:
    # у короткого отрезка середина может оказаться внутри комнаты.
    for cells, axis in segments:
        outside = [cell for cell in cells if not dungeon.in_room(*cell)]

        if outside:
            x, y = outside[len(outside) // 2]
            dungeon.doors.append((x, y, axis))

            return


def generate(spec):
    rng = random.Random(spec["seed"])
    dungeon = Dungeon(spec["width"], spec["height"])
    dungeon.rooms = build_rooms(spec, rng)

    for room in dungeon.rooms:
        dungeon.carve_rect(*room, value=FLOOR)

    for index in range(len(dungeon.rooms) - 1):
        connect(dungeon, dungeon.rooms[index], dungeon.rooms[index + 1], rng)

    # Пара дополнительных связей — чтобы подземелье не было цепочкой.
    if len(dungeon.rooms) >= 6:
        connect(dungeon, dungeon.rooms[0], dungeon.rooms[3], rng)
        connect(dungeon, dungeon.rooms[2], dungeon.rooms[5], rng)

    for x, y, axis in dungeon.doors:
        if axis == "v":
            dungeon.carve_rect(x - CORRIDOR // 2, y, CORRIDOR, 1, DOORWAY)
        else:
            dungeon.carve_rect(x, y - CORRIDOR // 2, 1, CORRIDOR, DOORWAY)

    return dungeon


def build_layers(dungeon, spec, rng):
    """Раскладывает блоки по слоям карты."""
    width, height = dungeon.width, dungeon.height
    layers = {name: [0] * (width * height) for name in
              ("flor", "wall_horisontal", "wall_ver", "door", "trap", "price")}

    def put(layer, x, y, gid):
        layers[layer][y * width + x] = gid

    for y in range(height):
        for x in range(width):
            cell = dungeon.grid[y][x]

            if cell != SOLID:
                # Пол укладывается узором из трёх блоков.
                put("flor", x, y, GID["floor"][(x + y) % len(GID["floor"])])

            if cell == DOORWAY:
                put("door", x, y, GID["door"][0])
                continue

            if cell != SOLID:
                continue

            # Стена рисуется только там, где её видно из проходимой части:
            # глухая порода остаётся пустой и читается как темнота.
            if not (
                dungeon.is_floor(x, y - 1) or dungeon.is_floor(x, y + 1)
                or dungeon.is_floor(x - 1, y) or dungeon.is_floor(x + 1, y)
            ):
                continue

            put("wall_horisontal", x, y, GID["wall_body"][x % len(GID["wall_body"])])

    # Ловушки и призы — на полу, подальше от входа, выхода и дверей.
    free = [
        (x, y)
        for y in range(height)
        for x in range(width)
        if dungeon.grid[y][x] == FLOOR
    ]

    start = centre(dungeon.rooms[0])

    def far_from_start(point):
        return abs(point[0] - start[0]) + abs(point[1] - start[1]) > 8

    def far_from_doors(point):
        return all(
            abs(point[0] - door_x) + abs(point[1] - door_y) > 3
            for door_x, door_y, _ in dungeon.doors
        )

    candidates = [point for point in free if far_from_start(point) and far_from_doors(point)]
    rng.shuffle(candidates)

    for point in candidates[:spec["traps"]]:
        put("trap", point[0], point[1], GID["trap"][0])

    offset = spec["traps"]

    for point in candidates[offset:offset + spec["prizes"]]:
        put("price", point[0], point[1], GID["prize"][(point[0] + point[1]) % len(GID["prize"])])

    return layers


def build_objects(dungeon, spec):
    """Объекты карты: игрок, выход, противники и бонусы."""
    objects = []
    next_id = 1

    def add(name, kind, x, y):
        nonlocal next_id
        objects.append({
            "id": next_id,
            "name": name,
            "type": kind,
            "x": x * TILE + TILE // 2,
            "y": y * TILE + TILE // 2,
            "width": 0,
            "height": 0,
            "rotation": 0,
            "visible": True,
            "point": True
        })
        next_id += 1

    start_x, start_y = centre(dungeon.rooms[0])
    finish_x, finish_y = centre(dungeon.rooms[-1])

    add("player", "Player", start_x, start_y)
    add("exit", "Exit", finish_x, finish_y)

    rooms = dungeon.rooms[1:]

    for index in range(spec["enemies"]):
        room = rooms[index % len(rooms)]
        x, y, width, height = room
        offset = index // len(rooms)
        add(
            f"enemy_{index + 1}",
            "Enemy",
            x + width // 2 + (offset - 1) * 4,
            y + height // 2 + (offset - 1) * 3
        )

    for index in range(spec["bonuses"]):
        room = rooms[(index * 2) % len(rooms)]
        x, y, width, height = room
        add(f"bonus_{index + 1}", "Bonus", x + 2 + index, y + height - 3)

    return objects


def csv_data(data, width, height):
    rows = []

    for y in range(height):
        row = data[y * width:(y + 1) * width]
        rows.append(",".join(str(value) for value in row) + ",")

    return "\n".join(rows)


def write_tmx(spec, layers, objects, path):
    width, height = spec["width"], spec["height"]
    parts = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        f'<map version="1.10" tiledversion="1.12.2" orientation="orthogonal" '
        f'renderorder="right-down" width="{width}" height="{height}" '
        f'tilewidth="{TILE}" tileheight="{TILE}" infinite="0" nextlayerid="11" '
        f'nextobjectid="{sum(len(group) for group in objects.values()) + 1}">',
        ' <editorsettings>',
        f'  <export target="../public/assets/maps/level-{spec["id"]}.json" format="json"/>',
        ' </editorsettings>'
    ]

    for tileset in TILESETS:
        source = tileset["file"].replace(".png", ".tsx")
        parts.append(
            f' <tileset firstgid="{tileset["firstgid"]}" '
            f'source="../public/assets/images/tiles/{source}"/>'
        )

    layer_id = 1

    for name, data in layers.items():
        parts.append(f' <layer id="{layer_id}" name="{name}" width="{width}" height="{height}">')
        parts.append('  <data encoding="csv">')
        parts.append(csv_data(data, width, height))
        parts.append('</data>')
        parts.append(' </layer>')
        layer_id += 1

    for name, group in objects.items():
        parts.append(f'  <objectgroup id="{layer_id}" name="{name}">')

        for obj in group:
            parts.append(
                f'   <object id="{obj["id"]}" name="{obj["name"]}" type="{obj["type"]}" '
                f'x="{obj["x"]}" y="{obj["y"]}" width="0" height="0"/>'
            )

        parts.append("  </objectgroup>")
        layer_id += 1

    parts.append('</map>')

    path.write_text("\n".join(parts) + "\n", encoding="utf-8")


def write_json(spec, layers, objects, path):
    width, height = spec["width"], spec["height"]

    data = {
        "compressionlevel": -1,
        "height": height,
        "infinite": False,
        "layers": [],
        "nextlayerid": 11,
        "nextobjectid": sum(len(group) for group in objects.values()) + 1,
        "orientation": "orthogonal",
        "renderorder": "right-down",
        "tiledversion": "1.12.2",
        "tileheight": TILE,
        # В экспорте путь считается от каталога карты (/assets/maps/).
        "tilesets": [
            {
                "firstgid": tileset["firstgid"],
                "source": f'../images/tiles/{tileset["file"].replace(".png", ".tsx")}'
            }
            for tileset in TILESETS
        ],
        "tilewidth": TILE,
        "type": "map",
        "version": "1.10",
        "width": width
    }

    layer_id = 1

    for name, layer_data in layers.items():
        data["layers"].append({
            "data": layer_data,
            "height": height,
            "id": layer_id,
            "name": name,
            "opacity": 1,
            "type": "tilelayer",
            "visible": True,
            "width": width,
            "x": 0,
            "y": 0
        })
        layer_id += 1

    for name, group in objects.items():
        data["layers"].append({
            "id": layer_id,
            "name": name,
            "objects": group,
            "opacity": 1,
            "type": "objectgroup",
            "visible": True,
            "x": 0,
            "y": 0
        })
        layer_id += 1

    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


def render_preview(spec, layers, path):
    """Рисует карту в PNG — так видно, что получилось, до запуска игры."""
    width, height = spec["width"], spec["height"]
    images = {}

    for tileset in TILESETS:
        image = Image.open(ROOT / "public/assets/images/tiles" / tileset["file"]).convert("RGBA")
        images[tileset["firstgid"]] = (image, tileset["columns"], tileset["count"])

    canvas = Image.new("RGBA", (width * TILE, height * TILE), (18, 14, 20, 255))

    for name in ("flor", "wall_horisontal", "wall_ver", "door", "trap", "price"):
        for index, gid in enumerate(layers[name]):
            if gid == 0:
                continue

            for firstgid in sorted(images, reverse=True):
                if gid < firstgid:
                    continue

                image, columns, count = images[firstgid]
                local = gid - firstgid

                if local >= count:
                    break

                sx = (local % columns) * TILE
                sy = (local // columns) * TILE
                tile = image.crop((sx, sy, sx + TILE, sy + TILE))
                # Блок накладывается как маска: у стен прозрачные поля,
                # и сквозь них должна быть видна подложка — как в игре.
                canvas.paste(tile, ((index % width) * TILE, (index // width) * TILE), tile)
                break

    canvas.save(path)

    return path


def build_level(spec, preview=None):
    rng = random.Random(spec["seed"] + 1)
    dungeon = generate(spec)
    layers = build_layers(dungeon, spec, rng)

    # Идентификаторы объектов сквозные по всей карте, а по слоям они
    # раскладываются по типу — имя слоя совпадает с типом в нижнем регистре.
    placed = build_objects(dungeon, spec)
    objects = {name: [] for name in ("player", "enemy", "bonus", "exit")}

    for index, obj in enumerate(placed, start=1):
        obj["id"] = index
        objects[obj["type"].lower()].append(obj)

    tmx = ROOT / f'tiled_prj/level-{spec["id"]}.tmx'
    exported = ROOT / f'public/assets/maps/level-{spec["id"]}.json'

    write_tmx(spec, layers, objects, tmx)
    write_json(spec, layers, objects, exported)

    print(f'уровень {spec["id"]}: {spec["title"]}')
    print(f'  карта    : {spec["width"]}×{spec["height"]} блоков = '
          f'{spec["width"] * TILE}×{spec["height"] * TILE} px')
    print(f'  комнат   : {len(dungeon.rooms)}')
    print(f'  дверей   : {sum(1 for gid in layers["door"] if gid)}')
    print(f'  ловушек  : {sum(1 for gid in layers["trap"] if gid)}')
    print(f'  призов   : {sum(1 for gid in layers["price"] if gid)}')
    print(f'  объектов : ' + ", ".join(
        f"{name} — {len(group)}" for name, group in objects.items()))
    print(f'  исходник : {tmx.relative_to(ROOT)}')
    print(f'  экспорт  : {exported.relative_to(ROOT)}')

    if preview:
        render_preview(spec, layers, preview)
        print(f"  превью   : {preview}")


def main():
    parser = argparse.ArgumentParser(description="Сборка карт уровней")
    parser.add_argument("--level", type=int, help="собрать только один уровень")
    parser.add_argument("--preview", help="куда сохранить PNG-превью (с --level)")
    arguments = parser.parse_args()

    if arguments.preview and not arguments.level:
        parser.error("--preview требует --level: превью рисуется для одной карты")

    chosen = LEVELS

    if arguments.level:
        chosen = [spec for spec in LEVELS if spec["id"] == arguments.level]

        if not chosen:
            parser.error(f"нет уровня с номером {arguments.level}")

    for index, spec in enumerate(chosen):
        if index > 0:
            print()

        build_level(spec, arguments.preview if arguments.level else None)


if __name__ == "__main__":
    main()
