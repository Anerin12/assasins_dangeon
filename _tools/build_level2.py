#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка второго уровня игры «Assassin's Dungeon».

Скрипт создаёт исходник карты для редактора Tiled (`tiled_prj/level-2.tmx`)
и его экспорт в JSON (`public/assets/maps/level-2.json`), который читает игра.
Готовый `.tmx` открывается в Tiled и правится как обычная карта.

Карта сознательно сделана больше холста 1280×768: на ней работает прокрутка
из п. 2.2 учебного пособия (`view`, `centerAt`, `isVisible`). Первый уровень
умещается на экран целиком, второй — нет.

Запуск:
    python3 -I _tools/build_level2.py
    python3 -I _tools/build_level2.py --preview /tmp/level2.png
"""

import argparse
import json
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

WIDTH, HEIGHT = 120, 80        # размер карты в блоках: 1920×1280 пикселов
TILE = 16                      # размер блока
CORRIDOR = 3                   # ширина коридора в блоках
ROOM_COLUMNS, ROOM_ROWS = 3, 2 # комнаты расставляются по этой сетке
WALL_MARGIN = 4                # отступ карты от крайних комнат

SEED = 20261217                # фиксированное зерно: карта воспроизводима

# Номера блоков повторяют те, что уже использует первый уровень.
#
# Кромки стен (34–36, 115, 116) намеренно не используются: они нарисованы
# с прозрачным фоном и рассчитаны на подложку, которой на втором уровне нет.
# Без подложки они читаются как светлые полосы в пустоте, а кирпичная кладка
# (42–44) самодостаточна и хорошо отличима от пола.
GID = {
    "floor": [74, 75, 76],
    "wall_body": [42, 43, 44],
    "door": [134],
    "trap": [133],
    "prize": [138, 139, 140, 141],
}

TILESETS = [
    {"firstgid": 1, "source": "../public/assets/images/tiles/dungeon-01.tsx",
     "file": "dungeon-01.png", "count": 32, "columns": 4},
    {"firstgid": 33, "source": "../public/assets/images/tiles/dungeon-02.tsx",
     "file": "dungeon-02.png", "count": 136, "columns": 8},
    {"firstgid": 169, "source": "../public/assets/images/tiles/dungeon-03.tsx",
     "file": "dungeon-03.png", "count": 49, "columns": 7},
]

FLOOR, SOLID, DOORWAY = 0, 1, 2

ENEMY_COUNT = 7
BONUS_COUNT = 5
TRAP_COUNT = 24
PRIZE_COUNT = 10


class Dungeon:
    """Прямоугольная сетка: пол, стены и дверные проёмы."""

    def __init__(self):
        self.grid = [[SOLID] * WIDTH for _ in range(HEIGHT)]
        self.rooms = []
        self.doors = []

    def inside(self, x, y):
        return 0 <= x < WIDTH and 0 <= y < HEIGHT

    def is_floor(self, x, y):
        return self.inside(x, y) and self.grid[y][x] != SOLID

    def carve_rect(self, x, y, width, height, value=FLOOR):
        for row in range(y, y + height):
            for col in range(x, x + width):
                if self.inside(col, row):
                    self.grid[row][col] = value

    def in_room(self, x, y):
        """Точка внутри какой-нибудь комнаты (а не в коридоре)."""
        return any(
            room_x <= x < room_x + room_w and room_y <= y < room_y + room_h
            for room_x, room_y, room_w, room_h in self.rooms
        )

    def carve_h(self, x1, x2, y, value=FLOOR):
        for x in range(min(x1, x2), max(x1, x2) + 1):
            self.carve_rect(x, y - CORRIDOR // 2, 1, CORRIDOR, value)

    def carve_v(self, y1, y2, x, value=FLOOR):
        for y in range(min(y1, y2), max(y1, y2) + 1):
            self.carve_rect(x - CORRIDOR // 2, y, CORRIDOR, 1, value)


def build_rooms(rng):
    """Комнаты по сетке: так они гарантированно не пересекаются."""
    cell_w = (WIDTH - 2 * WALL_MARGIN) // ROOM_COLUMNS
    cell_h = (HEIGHT - 2 * WALL_MARGIN) // ROOM_ROWS
    rooms = []

    for row in range(ROOM_ROWS):
        for column in range(ROOM_COLUMNS):
            room_w = rng.randint(14, cell_w - 8)
            room_h = rng.randint(11, cell_h - 8)
            room_x = WALL_MARGIN + column * cell_w + rng.randint(3, cell_w - room_w - 3)
            room_y = WALL_MARGIN + row * cell_h + rng.randint(3, cell_h - room_h - 3)
            rooms.append((room_x, room_y, room_w, room_h))

    return rooms


def connect(dungeon, first, second, rng):
    """L-образный коридор между комнатами; в середине первого отрезка — дверь."""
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


def centre(room):
    x, y, width, height = room
    return x + width // 2, y + height // 2


def generate():
    rng = random.Random(SEED)
    dungeon = Dungeon()
    dungeon.rooms = build_rooms(rng)

    for room in dungeon.rooms:
        dungeon.carve_rect(*room, value=FLOOR)

    for index in range(len(dungeon.rooms) - 1):
        connect(dungeon, dungeon.rooms[index], dungeon.rooms[index + 1], rng)

    # Пара дополнительных связей — чтобы подземелье не было цепочкой.
    connect(dungeon, dungeon.rooms[0], dungeon.rooms[3], rng)
    connect(dungeon, dungeon.rooms[2], dungeon.rooms[5], rng)

    for x, y, axis in dungeon.doors:
        if axis == "v":
            dungeon.carve_rect(x - CORRIDOR // 2, y, CORRIDOR, 1, DOORWAY)
        else:
            dungeon.carve_rect(x, y - CORRIDOR // 2, 1, CORRIDOR, DOORWAY)

    return dungeon


def build_layers(dungeon, rng):
    """Раскладывает блоки по слоям карты."""
    layers = {name: [0] * (WIDTH * HEIGHT) for name in
              ("flor", "wall_horisontal", "wall_ver", "door", "trap", "price")}

    def put(layer, x, y, gid):
        layers[layer][y * WIDTH + x] = gid

    for y in range(HEIGHT):
        for x in range(WIDTH):
            cell = dungeon.grid[y][x]

            if cell != SOLID:
                # Пол укладывается узором из трёх блоков, как на первом уровне.
                put("flor", x, y, GID["floor"][(x + y) % len(GID["floor"])])

            if cell == DOORWAY:
                put("door", x, y, GID["door"][0])
                continue

            if cell != SOLID:
                continue

            # Стена рисуется только там, где её видно из проходимой части:
            # глухая порода остаётся пустой и читается как темнота.
            #
            # Используется только кирпичная кладка (42–44). Кромки 34–36 и
            # 115/116 нарисованы с прозрачным фоном и рассчитаны на подложку —
            # без неё они читаются как светлые полосы в пустоте. Кладка
            # самодостаточна и хорошо отличима от пола.
            if not (
                dungeon.is_floor(x, y - 1) or dungeon.is_floor(x, y + 1)
                or dungeon.is_floor(x - 1, y) or dungeon.is_floor(x + 1, y)
            ):
                continue

            put("wall_horisontal", x, y, GID["wall_body"][x % len(GID["wall_body"])])

    # Ловушки и призы — на полу, подальше от входа и выхода.
    free = [
        (x, y)
        for y in range(HEIGHT)
        for x in range(WIDTH)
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

    taken = set()

    for point in candidates[:TRAP_COUNT]:
        put("trap", point[0], point[1], GID["trap"][0])
        taken.add(point)

    for point in candidates[TRAP_COUNT:TRAP_COUNT + PRIZE_COUNT]:
        put("price", point[0], point[1], GID["prize"][(point[0] + point[1]) % len(GID["prize"])])
        taken.add(point)

    return layers, taken


def build_objects(dungeon, rng):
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
            "point": True,
        })
        next_id += 1

    start_x, start_y = centre(dungeon.rooms[0])
    finish_x, finish_y = centre(dungeon.rooms[-1])

    add("player", "Player", start_x, start_y)
    add("exit", "Exit", finish_x, finish_y)

    # Противники: по комнатам, кроме стартовой.
    rooms = dungeon.rooms[1:]
    for index in range(ENEMY_COUNT):
        room = rooms[index % len(rooms)]
        x, y, width, height = room
        offset = index // len(rooms)
        add(
            f"enemy_{index + 1}",
            "Enemy",
            x + width // 2 + (offset - 1) * 4,
            y + height // 2 + (offset - 1) * 3,
        )

    for index in range(BONUS_COUNT):
        room = rooms[(index * 2) % len(rooms)]
        x, y, width, height = room
        add(f"bonus_{index + 1}", "Bonus", x + 2 + index, y + height - 3)

    return objects


def csv_data(data):
    rows = []
    for y in range(HEIGHT):
        row = data[y * WIDTH:(y + 1) * WIDTH]
        rows.append(",".join(str(value) for value in row) + ",")
    return "\n".join(rows)


def objectgroup_xml(name, objects, layer_id):
    lines = [f'  <objectgroup id="{layer_id}" name="{name}">']
    for obj in objects:
        lines.append(
            f'   <object id="{obj["id"]}" name="{obj["name"]}" type="{obj["type"]}" '
            f'x="{obj["x"]}" y="{obj["y"]}" width="0" height="0"/>'
        )
    lines.append("  </objectgroup>")
    return "\n".join(lines)


def write_tmx(layers, objects, path):
    parts = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        f'<map version="1.10" tiledversion="1.12.2" orientation="orthogonal" '
        f'renderorder="right-down" width="{WIDTH}" height="{HEIGHT}" '
        f'tilewidth="{TILE}" tileheight="{TILE}" infinite="0" nextlayerid="11" '
        f'nextobjectid="{sum(len(value) for value in objects.values()) + 1}">',
        ' <editorsettings>',
        '  <export target="../public/assets/maps/level-2.json" format="json"/>',
        ' </editorsettings>',
    ]

    for tileset in TILESETS:
        parts.append(f' <tileset firstgid="{tileset["firstgid"]}" source="{tileset["source"]}"/>')

    layer_id = 1
    for name, data in layers.items():
        parts.append(
            f' <layer id="{layer_id}" name="{name}" width="{WIDTH}" height="{HEIGHT}">'
        )
        parts.append('  <data encoding="csv">')
        parts.append(csv_data(data))
        parts.append('</data>')
        parts.append(' </layer>')
        layer_id += 1

    for name, group in objects.items():
        parts.append(objectgroup_xml(name, group, layer_id))
        layer_id += 1

    parts.append('</map>')

    path.write_text("\n".join(parts) + "\n", encoding="utf-8")


def write_json(layers, objects, path):
    data = {
        "compressionlevel": -1,
        "height": HEIGHT,
        "infinite": False,
        "layers": [],
        "nextlayerid": 11,
        "nextobjectid": sum(len(value) for value in objects.values()) + 1,
        "orientation": "orthogonal",
        "renderorder": "right-down",
        "tiledversion": "1.12.2",
        "tileheight": TILE,
        # В экспорте путь считается от каталога карты (/assets/maps/), а не
        # от каталога проекта: ровно так выглядит экспорт первого уровня.
        "tilesets": [
            {"firstgid": tileset["firstgid"],
             "source": tileset["source"].replace("../public/assets", "..")}
            for tileset in TILESETS
        ],
        "tilewidth": TILE,
        "type": "map",
        "version": "1.10",
        "width": WIDTH,
    }

    layer_id = 1
    for name, layer_data in layers.items():
        data["layers"].append({
            "data": layer_data,
            "height": HEIGHT,
            "id": layer_id,
            "name": name,
            "opacity": 1,
            "type": "tilelayer",
            "visible": True,
            "width": WIDTH,
            "x": 0,
            "y": 0,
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
            "y": 0,
        })
        layer_id += 1

    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


def render_preview(layers, objects, path):
    """Рисует карту в PNG — так видно, что получилось, до запуска игры."""
    images = {}
    for tileset in TILESETS:
        image = Image.open(ROOT / "public/assets/images/tiles" / tileset["file"]).convert("RGBA")
        images[tileset["firstgid"]] = (image, tileset["columns"], tileset["count"])

    canvas = Image.new("RGBA", (WIDTH * TILE, HEIGHT * TILE), (18, 14, 20, 255))

    for name in ("flor", "wall_horisontal", "wall_ver", "door", "trap", "price"):
        data = layers[name]
        for index, gid in enumerate(data):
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
                canvas.paste(tile, ((index % WIDTH) * TILE, (index // WIDTH) * TILE), tile)
                break

    canvas.save(path)
    return path


def main():
    parser = argparse.ArgumentParser(description="Сборка второго уровня")
    parser.add_argument("--preview", help="куда сохранить PNG-превью карты")
    arguments = parser.parse_args()

    rng = random.Random(SEED + 1)
    dungeon = generate()
    layers, _ = build_layers(dungeon, rng)

    # Идентификаторы объектов сквозные по всей карте, а по слоям они
    # раскладываются по типу — имя слоя совпадает с типом в нижнем регистре.
    placed = build_objects(dungeon, rng)
    objects = {name: [] for name in ("player", "enemy", "bonus", "exit")}

    for index, obj in enumerate(placed, start=1):
        obj["id"] = index
        objects[obj["type"].lower()].append(obj)

    tmx = ROOT / "tiled_prj/level-2.tmx"
    exported = ROOT / "public/assets/maps/level-2.json"

    write_tmx(layers, objects, tmx)
    write_json(layers, objects, exported)

    print(f"карта      : {WIDTH}×{HEIGHT} блоков = {WIDTH * TILE}×{HEIGHT * TILE} px")
    print(f"комнат     : {len(dungeon.rooms)}")
    print(f"дверей     : {sum(1 for gid in layers['door'] if gid)}")
    print(f"ловушек    : {sum(1 for gid in layers['trap'] if gid)}")
    print(f"призов     : {sum(1 for gid in layers['price'] if gid)}")
    print(f"объектов   : {', '.join(f'{name} — {len(group)}' for name, group in objects.items())}")
    print(f"исходник   : {tmx.relative_to(ROOT)}")
    print(f"экспорт    : {exported.relative_to(ROOT)}")

    if arguments.preview:
        render_preview(layers, objects, arguments.preview)
        print(f"превью     : {arguments.preview}")


if __name__ == "__main__":
    main()
