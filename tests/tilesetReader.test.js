import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { parseTileset } from "../src/managers/tilesetReader.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const readFixture = () => readFileSync(`${ROOT}tests/fixtures/tileset-min.tsx`, "utf8");
const readTileset = name => readFileSync(`${ROOT}public/assets/images/tiles/${name}`, "utf8");

test("tilesetReader: читает размеры блока из <tileset>", () => {
    const tileset = parseTileset(readFixture());

    assert.equal(tileset.name, "min");
    assert.equal(tileset.tileWidth, 16);
    assert.equal(tileset.tileHeight, 16);
    assert.equal(tileset.tileCount, 4);
    assert.equal(tileset.columns, 2);
});

test("tilesetReader: читает изображение из <image>", () => {
    const tileset = parseTileset(readFixture());

    assert.equal(tileset.imageSource, "min.png");
    assert.equal(tileset.imageWidth, 32);
    assert.equal(tileset.imageHeight, 32);
});

test("tilesetReader: не зависит от порядка атрибутов", () => {
    const xml = [
        "<tileset columns=\"8\" tilecount=\"136\" tileheight=\"16\" tilewidth=\"16\" name=\"перемешано\">",
        "  <image height=\"272\" width=\"128\" source=\"x.png\"/>",
        "</tileset>"
    ].join("\n");

    const tileset = parseTileset(xml);

    assert.equal(tileset.name, "перемешано");
    assert.equal(tileset.columns, 8);
    assert.equal(tileset.tileCount, 136);
    assert.equal(tileset.imageSource, "x.png");
    assert.equal(tileset.imageWidth, 128);
    assert.equal(tileset.imageHeight, 272);
});

test("tilesetReader: без объявления XML в начале файла", () => {
    const tileset = parseTileset(readTileset("dungeon-01.tsx"));

    assert.equal(tileset.name, "dungeon-01");
    assert.equal(tileset.tileCount, 32);
    assert.equal(tileset.columns, 4);
    assert.equal(tileset.imageSource, "dungeon-01.png");
});

test("tilesetReader: сообщает об отсутствии элемента <tileset>", () => {
    assert.throws(
        () => parseTileset("<map></map>"),
        /нет элемента <tileset>/
    );
});

test("tilesetReader: сообщает об отсутствии элемента <image>", () => {
    assert.throws(
        () => parseTileset('<tileset name="x" tilewidth="16">'),
        /нет элемента <image>/
    );
});

test("tilesetReader: сообщает об отсутствии обязательного атрибута", () => {
    assert.throws(
        () => parseTileset('<tileset name="x"><image source="a.png" width="16" height="16"/></tileset>'),
        /tilewidth/
    );
});

test("tilesetReader: читает тайлсеты проекта", () => {
    const expected = [
        ["dungeon-01.tsx", 32, 4, 64, 128],
        ["dungeon-02.tsx", 136, 8, 128, 272],
        ["dungeon-03.tsx", 49, 7, 112, 112]
    ];

    for (const [file, tileCount, columns, imageWidth, imageHeight] of expected) {
        const tileset = parseTileset(readTileset(file));

        assert.equal(tileset.tileCount, tileCount, `${file}: tilecount`);
        assert.equal(tileset.columns, columns, `${file}: columns`);
        assert.equal(tileset.imageWidth, imageWidth, `${file}: ширина изображения`);
        assert.equal(tileset.imageHeight, imageHeight, `${file}: высота изображения`);
    }
});
