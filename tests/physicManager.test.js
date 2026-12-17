import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import physicManager from "../src/managers/physicManager.js";
import mapManager from "../src/managers/mapManager.js";
import Entity from "../src/entity/entity.js";
import { registry } from "../src/managers/registry.js";
import { LAYERS } from "../src/config/constants.js";

const TILESET = {
    firstgid: 1,
    name: "min",
    image: {},
    tileWidth: 16,
    tileHeight: 16,
    columns: 2,
    tileCount: 4
};

function tileLayer(name, data, width) {
    return {
        name,
        type: "tilelayer",
        width,
        height: data.length / width,
        opacity: 1,
        visible: true,
        data
    };
}

/** Карта 8×4: пол везде, стена в блоке (4, 1), шипы в блоке (2, 1). */
function useWorld() {
    const width = 8;

    mapManager.reset();
    mapManager.parseMap({
        width,
        height: 4,
        tilewidth: 16,
        tileheight: 16,
        layers: [
            tileLayer(LAYERS.FLOOR, new Array(width * 4).fill(1), width),
            tileLayer(LAYERS.WALL_HORIZONTAL, [
                0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 0, 0, 9, 0, 0, 0,
                0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 0, 0, 0, 0, 0, 0
            ], width),
            tileLayer(LAYERS.TRAP, [
                0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 7, 0, 0, 0, 0, 0,
                0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 0, 0, 0, 0, 0, 0
            ], width)
        ]
    });
    mapManager.tilesets = [{ ...TILESET }];
    mapManager.view = { x: 0, y: 0, w: 1280, h: 768 };

    registry.entities.length = 0;
}

function makeEntity(x, y) {
    const entity = new Entity();

    entity.name = "test";
    entity.pos_x = x;
    entity.pos_y = y;
    entity.size_x = 16;
    entity.size_y = 16;
    entity.speed = 4;

    registry.entities.push(entity);

    return entity;
}

beforeEach(() => {
    useWorld();
});

test("physicManager.update: без движения — код stop", () => {
    const entity = makeEntity(0, 0);

    assert.equal(physicManager.update(entity), "stop");
});

test("physicManager.update: свободный блок — объект сдвигается", () => {
    const entity = makeEntity(0, 0);

    entity.move_x = 1;

    assert.equal(physicManager.update(entity), "move");
    assert.equal(entity.pos_x, 4);
});

test("physicManager.update: стена останавливает объект и вызывает onTouchMap", () => {
    const entity = makeEntity(40, 16);

    // Шаг достаточный, чтобы центр объекта вошёл в блок стены (4, 1).
    entity.speed = 16;
    entity.move_x = 1;

    let touched = null;
    entity.onTouchMap = gid => { touched = gid; };

    assert.equal(physicManager.update(entity), "break");
    assert.equal(entity.pos_x, 40, "позиция не изменилась");
    assert.equal(touched, 9, "передан номер блока стены");
});

test("physicManager.update: объект на пути вызывает onTouchEntity", () => {
    const entity = makeEntity(0, 0);
    const other = makeEntity(16, 0);

    other.name = "other";
    entity.move_x = 1;

    let met = null;
    entity.onTouchEntity = target => { met = target; };

    assert.equal(physicManager.update(entity), "break");
    assert.equal(met, other);
});

test("physicManager.update: граница карты непроходима", () => {
    const entity = makeEntity(0, 0);

    entity.speed = 16;
    entity.move_x = -1;

    let blocked = false;
    entity.onTouchMap = () => { blocked = true; };

    assert.equal(physicManager.update(entity), "break");
    assert.equal(entity.pos_x, 0);
    assert.equal(blocked, true);
});

test("physicManager: шаг на ловушку не мешает движению, но ранит", () => {
    const entity = makeEntity(16, 16);

    entity.speed = 16;
    entity.move_x = 1;

    const traps = [];
    entity.onTouchTrap = gid => traps.push(gid);

    assert.equal(physicManager.update(entity), "move", "ловушка не блокирует движение");
    assert.equal(entity.pos_x, 32);
    assert.deepEqual(traps, [], "на прежнем блоке шипов не было");

    physicManager.update(entity);

    assert.deepEqual(traps, [7], "стоя на шипах, объект получает урон");
});

test("physicManager: шипы под стоящим объектом срабатывают без движения", () => {
    const entity = makeEntity(32, 16);

    let trapped = null;
    entity.onTouchTrap = gid => { trapped = gid; };

    assert.equal(physicManager.update(entity), "stop");
    assert.equal(trapped, 7, "проверка идёт до выхода по нулевой скорости");
});

test("physicManager: на обычном полу ловушка не срабатывает", () => {
    const entity = makeEntity(0, 16);

    let trapped = false;
    entity.onTouchTrap = () => { trapped = true; };

    physicManager.update(entity);
    entity.move_x = 1;
    physicManager.update(entity);

    assert.equal(trapped, false);
});

test("physicManager.entityAtXY: находит пересечение и пропускает себя", () => {
    const entity = makeEntity(0, 0);
    const other = makeEntity(32, 0);

    other.name = "other";

    assert.equal(physicManager.entityAtXY(entity, 16, 0), other);
    assert.equal(physicManager.entityAtXY(entity, 0, 0), null, "сам объект не считается");
    assert.equal(physicManager.entityAtXY(entity, 200, 0), null);
});

test("physicManager.entityAtXY: касание границ не считается столкновением", () => {
    const entity = makeEntity(0, 0);
    const other = makeEntity(16, 0);

    other.name = "other";

    // Объект шириной 16 в точке 0 занимает 0..16, сосед начинается с 16.
    assert.equal(physicManager.entityAtXY(entity, 0, 0), other);
    assert.equal(physicManager.entityAtXY(entity, -16, 0), null);
});