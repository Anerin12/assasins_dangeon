import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
    ACTIONS,
    DIRECTIONS,
    KEY_BIND,
    LAYERS,
    SOLID_LAYERS,
    TICK_MS,
    TILE_EMPTY
} from "../src/config/constants.js";
import { LEVELS } from "../src/config/levels.js";

const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));

const MOVE_ACTIONS = [ACTIONS.UP, ACTIONS.DOWN, ACTIONS.LEFT, ACTIONS.RIGHT];

test("constants: пустой блок карты — это 0", () => {
    assert.equal(TILE_EMPTY, 0);
});

test("constants: коды клавиш совпадают с учебным пособием (п. 4.3)", () => {
    // УП сопоставляет именно эти коды: w, a, s, d и пробел.
    assert.equal(KEY_BIND[87], ACTIONS.UP);
    assert.equal(KEY_BIND[65], ACTIONS.LEFT);
    assert.equal(KEY_BIND[83], ACTIONS.DOWN);
    assert.equal(KEY_BIND[68], ACTIONS.RIGHT);
    assert.equal(KEY_BIND[32], ACTIONS.FIRE);
});

test("constants: стрелки, Esc и Enter тоже назначены", () => {
    assert.equal(KEY_BIND[38], ACTIONS.UP);
    assert.equal(KEY_BIND[40], ACTIONS.DOWN);
    assert.equal(KEY_BIND[37], ACTIONS.LEFT);
    assert.equal(KEY_BIND[39], ACTIONS.RIGHT);
    assert.equal(KEY_BIND[27], ACTIONS.PAUSE);
    assert.equal(KEY_BIND[13], ACTIONS.CONFIRM);
});

test("constants: все назначения клавиш — известные действия", () => {
    const known = Object.values(ACTIONS);

    for (const [code, action] of Object.entries(KEY_BIND)) {
        assert.ok(known.includes(action), `код ${code} ведёт на неизвестное действие ${action}`);
    }
});

test("constants: на каждое действие движения назначено не меньше двух клавиш", () => {
    for (const action of MOVE_ACTIONS) {
        const codes = Object.entries(KEY_BIND)
            .filter(([, value]) => value === action)
            .map(([code]) => Number(code));

        assert.ok(codes.length >= 2, `действие ${action}: ожидалось WASD и стрелка`);
    }
});

test("constants: направление движения задано ровно одной координатой", () => {
    for (const action of MOVE_ACTIONS) {
        const { x, y } = DIRECTIONS[action];

        assert.ok([-1, 0, 1].includes(x), `${action}: x = ${x}`);
        assert.ok([-1, 0, 1].includes(y), `${action}: y = ${y}`);
        assert.notEqual(x === 0, y === 0, `${action}: ненулевой должна быть ровно одна координата`);
    }
});

test("constants: направления смотрят в правильные стороны", () => {
    assert.deepEqual(DIRECTIONS[ACTIONS.UP], { x: 0, y: -1 });
    assert.deepEqual(DIRECTIONS[ACTIONS.DOWN], { x: 0, y: 1 });
    assert.deepEqual(DIRECTIONS[ACTIONS.LEFT], { x: -1, y: 0 });
    assert.deepEqual(DIRECTIONS[ACTIONS.RIGHT], { x: 1, y: 0 });
});

test("constants: в списке непроходимых слоёв нет пола, ловушек и призов", () => {
    assert.ok(SOLID_LAYERS.length >= 2);

    for (const layer of [LAYERS.FLOOR, LAYERS.TRAP, LAYERS.PRIZE]) {
        assert.ok(!SOLID_LAYERS.includes(layer), `${layer} не должен быть непроходимым`);
    }
});

test("constants: дверь не входит в непроходимые слои (она открывается)", () => {
    assert.ok(!SOLID_LAYERS.includes(LAYERS.DOOR));
});

test("constants: шаг игрового цикла — 100 мс, как в учебном пособии", () => {
    assert.equal(TICK_MS, 100);
});

test("constants: имена слоёв совпадают со слоями карт уровней", () => {
    for (const level of LEVELS) {
        const map = JSON.parse(readFileSync(PUBLIC + level.map, "utf8"));
        const tileLayers = map.layers
            .filter(layer => layer.type === "tilelayer")
            .map(layer => layer.name);

        for (const layer of Object.values(LAYERS)) {
            assert.ok(
                tileLayers.includes(layer),
                `${level.map}: нет слоя "${layer}" (есть: ${tileLayers.join(", ")})`
            );
        }
    }
});
