import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Фикстуры — это тоже данные, на которых держатся тесты: если в них
 * опечатка, тесты менеджеров упадут по непонятной причине. Поэтому
 * проверяем их форму отдельно и не зависим от карт, которые правятся в Tiled.
 */
const FIXTURES = fileURLToPath(new URL("./fixtures/", import.meta.url));

function readJson(name) {
    return JSON.parse(readFileSync(FIXTURES + name, "utf8"));
}

function readText(name) {
    return readFileSync(FIXTURES + name, "utf8");
}

test("fixtures/map-min.json: размеры карты и блоков", () => {
    const map = readJson("map-min.json");

    assert.equal(map.width, 2);
    assert.equal(map.height, 2);
    assert.equal(map.tilewidth, 16);
    assert.equal(map.tileheight, 16);
});

test("fixtures/map-min.json: есть слой блоков и слой объектов", () => {
    const map = readJson("map-min.json");

    const tileLayers = map.layers.filter(layer => layer.type === "tilelayer");
    const objectLayers = map.layers.filter(layer => layer.type === "objectgroup");

    assert.equal(tileLayers.length, 1);
    assert.equal(objectLayers.length, 1);
    assert.equal(tileLayers[0].data.length, map.width * map.height);
});

test("fixtures/map-min.json: объекты несут имя и тип для фабрики", () => {
    const map = readJson("map-min.json");
    const [objects] = map.layers.filter(layer => layer.type === "objectgroup");

    const player = objects.objects.find(object => object.type === "Player");

    assert.ok(player, "на карте должен быть объект типа Player");
    assert.equal(player.name, "player");
    assert.equal(objects.objects.length, 2);
});

test("fixtures/map-min.json: тайлсет подключён внешним файлом", () => {
    const map = readJson("map-min.json");

    assert.equal(map.tilesets.length, 1);
    assert.equal(map.tilesets[0].firstgid, 1);
    assert.equal(map.tilesets[0].source, "tileset-min.tsx");
});

test("fixtures/tileset-min.tsx: атрибуты читаются регулярным выражением", () => {
    const xml = readText("tileset-min.tsx");

    const tileset = xml.match(/<tileset\b[^>]*>/)[0];
    const image = xml.match(/<image\b[^>]*>/)[0];

    const attribute = (source, name) =>
        Number(source.match(new RegExp(`${name}="([^"]+)"`))[1]);

    assert.equal(attribute(tileset, "tilewidth"), 16);
    assert.equal(attribute(tileset, "tileheight"), 16);
    assert.equal(attribute(tileset, "tilecount"), 4);
    assert.equal(attribute(tileset, "columns"), 2);
    assert.equal(attribute(image, "width"), 32);
    assert.equal(attribute(image, "height"), 32);
    assert.ok(image.includes('source="min.png"'));
});

test("fixtures/atlas-min.json: кадры в формате JSON-TPHASH", () => {
    const atlas = readJson("atlas-min.json");

    const names = Object.keys(atlas.frames);
    assert.deepEqual(names, ["player_left_1", "player_left_2", "bonus_key"]);

    for (const name of names) {
        const frame = atlas.frames[name].frame;

        assert.equal(typeof frame.x, "number", `${name}: x`);
        assert.equal(typeof frame.y, "number", `${name}: y`);
        assert.ok(frame.w > 0, `${name}: w`);
        assert.ok(frame.h > 0, `${name}: h`);
    }
});

test("fixtures/atlas-min.json: кадры укладываются в размер атласа", () => {
    const atlas = readJson("atlas-min.json");
    const { w: atlasWidth, h: atlasHeight } = atlas.meta.size;

    for (const [name, { frame }] of Object.entries(atlas.frames)) {
        assert.ok(frame.x + frame.w <= atlasWidth, `${name}: выход за ширину`);
        assert.ok(frame.y + frame.h <= atlasHeight, `${name}: выход за высоту`);
    }
});
