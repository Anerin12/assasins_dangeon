import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LEVELS, nextLevel } from "../src/config/levels.js";

const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));

test("levels: список уровней не пуст", () => {
    assert.ok(Array.isArray(LEVELS));
    assert.ok(LEVELS.length >= 1);
});

test("levels: у каждого уровня заполнены обязательные поля", () => {
    for (const level of LEVELS) {
        assert.equal(typeof level.id, "number", `id уровня ${JSON.stringify(level)}`);
        assert.ok(level.id > 0, "id должен быть положительным");
        assert.equal(typeof level.title, "string");
        assert.ok(level.title.length > 0, "название уровня не должно быть пустым");
        assert.match(level.map, /^\/assets\/maps\/.+\.json$/, `путь карты: ${level.map}`);
    }
});

test("levels: идентификаторы уровней уникальны", () => {
    const ids = LEVELS.map(level => level.id);

    assert.equal(new Set(ids).size, ids.length, `повторы в ${ids.join(", ")}`);
});

test("levels: файл карты каждого уровня существует", () => {
    for (const level of LEVELS) {
        const path = join(PUBLIC, level.map);

        assert.ok(existsSync(path), `нет файла ${path}`);
    }
});

test("levels: файл карты каждого уровня — корректный JSON", () => {
    for (const level of LEVELS) {
        const map = JSON.parse(readFileSync(join(PUBLIC, level.map), "utf8"));

        assert.equal(typeof map.width, "number");
        assert.equal(typeof map.height, "number");
        assert.ok(Array.isArray(map.layers));
    }
});

test("levels: nextLevel последнего уровня возвращает null", () => {
    const last = LEVELS[LEVELS.length - 1];

    assert.equal(nextLevel(last.id), null);
});

test("levels: nextLevel неизвестного уровня возвращает null", () => {
    assert.equal(nextLevel(9999), null);
});

test("levels: nextLevel возвращает следующий уровень по порядку", () => {
    for (let index = 0; index < LEVELS.length - 1; index += 1) {
        assert.equal(nextLevel(LEVELS[index].id).id, LEVELS[index + 1].id);
    }
});
