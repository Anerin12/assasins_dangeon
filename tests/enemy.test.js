import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import Enemy from "../src/entity/enemy.js";
import Player from "../src/entity/player.js";
import gameManager from "../src/managers/gameManager.js";
import mapManager from "../src/managers/mapManager.js";
import { registry } from "../src/managers/registry.js";
import { LAYERS } from "../src/config/constants.js";

const SIZE = 20;

function useWorld() {
    mapManager.reset();
    mapManager.parseMap({
        width: SIZE,
        height: SIZE,
        tilewidth: 16,
        tileheight: 16,
        layers: [{
            name: LAYERS.FLOOR,
            type: "tilelayer",
            width: SIZE,
            height: SIZE,
            opacity: 1,
            visible: true,
            data: new Array(SIZE * SIZE).fill(1)
        }]
    });
    mapManager.tilesets = [];

    registry.entities.length = 0;
}

function makePlayer(x, y) {
    const player = new Player();

    player.name = "player";
    player.pos_x = x;
    player.pos_y = y;
    gameManager.initPlayer(player);
    registry.entities.push(player);

    return player;
}

function makeEnemy(x, y) {
    const enemy = new Enemy();

    enemy.name = "enemy_1";
    enemy.pos_x = x;
    enemy.pos_y = y;
    enemy.speed = 4;
    registry.entities.push(enemy);

    return enemy;
}

beforeEach(() => {
    useWorld();
    gameManager.player = null;
});

test("Enemy: игрок в радиусе видимости — враг строит маршрут и идёт", () => {
    makePlayer(16 * 10, 16 * 5);
    const enemy = makeEnemy(16 * 3, 16 * 5);

    enemy.repathIn = 0;
    enemy.update();

    assert.ok(enemy.path.length > 0, "маршрут найден");
    assert.equal(enemy.move_x, 1, "враг движется вправо, к игроку");
    assert.equal(enemy.state, "chase");
});

test("Enemy: игрок далеко — маршрута нет и враг стоит", () => {
    makePlayer(16 * 18, 16 * 18);
    const enemy = makeEnemy(16 * 1, 16 * 1);

    enemy.repathIn = 0;
    enemy.update();

    assert.deepEqual(enemy.path, []);
    assert.equal(enemy.move_x, 0);
    assert.equal(enemy.move_y, 0);
    assert.equal(enemy.state, "patrol");
});

test("Enemy: без игрока на карте враг не двигается", () => {
    const enemy = makeEnemy(16 * 3, 16 * 5);

    enemy.repathIn = 0;
    enemy.update();

    assert.deepEqual(enemy.path, []);
    assert.equal(enemy.move_x, 0);
});

test("Enemy: маршрут пересчитывается не каждый такт", () => {
    makePlayer(16 * 10, 16 * 5);
    const enemy = makeEnemy(16 * 3, 16 * 5);

    enemy.repathIn = 0;
    enemy.update();

    const pathAfterFirstTick = enemy.path;

    assert.equal(enemy.repathIn, enemy.repathDelay, "после пересчёта задержка полная");

    enemy.update();

    assert.equal(enemy.path, pathAfterFirstTick, "на следующем такте маршрут не пересчитан");
    assert.equal(enemy.repathIn, enemy.repathDelay - 1);
});

test("Enemy: мёртвый враг не двигается", () => {
    makePlayer(16 * 10, 16 * 5);
    const enemy = makeEnemy(16 * 3, 16 * 5);

    enemy.lifetime = 0;
    enemy.repathIn = 0;
    enemy.update();

    assert.equal(enemy.move_x, 0);
});

test("Enemy: маршрут ведёт к игроку по проходимым блокам", () => {
    const player = makePlayer(16 * 10, 16 * 5);
    const enemy = makeEnemy(16 * 3, 16 * 5);

    enemy.planPath();

    assert.deepEqual(
        enemy.path[enemy.path.length - 1],
        { x: player.tileX, y: player.tileY }
    );
});