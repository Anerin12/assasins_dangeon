import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import gameManager from "../src/managers/gameManager.js";
import mapManager from "../src/managers/mapManager.js";
import eventsManager from "../src/managers/eventsManager.js";
import Player from "../src/entity/player.js";
import Rocket from "../src/entity/rocket.js";
import { registry } from "../src/managers/registry.js";
import { ACTIONS, LAYERS } from "../src/config/constants.js";

const SIZE = 10;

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
    mapManager.view = { x: 0, y: 0, w: 320, h: 240 };

    registry.entities.length = 0;
    gameManager.player = null;
    gameManager.laterKill = [];
    gameManager.score = 0;
    gameManager.lives = 3;
    gameManager.state = "playing";
    gameManager.message = "";
    gameManager.fireNum = 0;
    gameManager.levelStart = { x: 32, y: 32 };
    eventsManager.reset();
}

function usePlayer() {
    const player = new Player();

    player.name = "player";
    player.pos_x = 32;
    player.pos_y = 32;
    gameManager.initPlayer(player);
    registry.entities.push(player);

    return player;
}

beforeEach(() => {
    useWorld();
});

test("gameManager.update: действие задаёт направление игрока", () => {
    const player = usePlayer();

    eventsManager.action[ACTIONS.UP] = true;
    gameManager.update();

    assert.equal(player.move_y, -1);
    assert.equal(player.move_x, 0);
    assert.ok(player.pos_y < 32, "игрок сдвинулся вверх");
});

test("gameManager.update: без действий игрок стоит", () => {
    const player = usePlayer();

    gameManager.update();

    assert.equal(player.move_x, 0);
    assert.equal(player.move_y, 0);
    assert.equal(player.pos_x, 32);
    assert.equal(player.pos_y, 32);
});

test("gameManager.update: действие fire создаёт снаряд", () => {
    const player = usePlayer();

    player.facing = "right";
    eventsManager.action[ACTIONS.FIRE] = true;
    gameManager.update();

    const rockets = gameManager.entities.filter(entity => entity instanceof Rocket);

    assert.equal(rockets.length, 1);
});

test("gameManager.update: уничтоженные объекты удаляются после такта", () => {
    usePlayer();

    const doomed = new Rocket();

    doomed.name = "rocket1";
    gameManager.entities.push(doomed);
    doomed.kill();

    gameManager.update();

    assert.equal(gameManager.entities.includes(doomed), false);
    assert.equal(gameManager.laterKill.length, 0, "очередь очищена");
});

test("gameManager.update: ошибка в одном объекте не останавливает такт", () => {
    const player = usePlayer();
    const broken = new Rocket();

    broken.name = "broken";
    broken.update = () => { throw new Error("поломка"); };
    gameManager.entities.push(broken);

    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) => warnings.push(args.join(" "));

    try {
        assert.doesNotThrow(() => gameManager.update());
    } finally {
        console.warn = originalWarn;
    }

    assert.equal(warnings.length, 1);
    assert.equal(player.pos_x, 32);
});

test("gameManager.update: без игрока такт ничего не делает", () => {
    assert.doesNotThrow(() => gameManager.update());
});

test("gameManager.addScore: очки суммируются", () => {
    assert.equal(gameManager.addScore(50), 50);
    assert.equal(gameManager.addScore(25), 75);
});

test("gameManager.playerDied: теряется жизнь и игрок возрождается", () => {
    const player = usePlayer();

    player.lifetime = 0;
    player.pos_x = 200;
    gameManager.playerDied();

    assert.equal(gameManager.lives, 2);
    assert.equal(gameManager.state, "playing");
    assert.equal(player.lifetime, player.maxLifetime);
    assert.equal(player.pos_x, gameManager.levelStart.x);
});

test("gameManager.playerDied: на последней жизни партия заканчивается", () => {
    usePlayer();
    gameManager.lives = 1;

    gameManager.playerDied();

    assert.equal(gameManager.lives, 0);
    assert.equal(gameManager.state, "dead");
});

test("gameManager.tryCompleteLevel: без ключа выход закрыт", () => {
    const player = usePlayer();

    player.keys = 0;

    assert.equal(gameManager.tryCompleteLevel(), false);
    assert.equal(gameManager.pendingNextLevel, false);
    assert.match(gameManager.message, /ключ/i);
});

test("gameManager.tryCompleteLevel: с ключом запрашивается следующий уровень", () => {
    const player = usePlayer();

    player.keys = 1;

    assert.equal(gameManager.tryCompleteLevel(), true);
    assert.equal(gameManager.pendingNextLevel, true);
});

test("gameManager.togglePause: переключает состояние", () => {
    usePlayer();

    assert.equal(gameManager.togglePause(), "paused");
    assert.equal(gameManager.togglePause(), "playing");
});

test("gameManager.loop: на паузе такт не выполняется", () => {
    const player = usePlayer();

    gameManager.state = "paused";
    eventsManager.action[ACTIONS.RIGHT] = true;
    gameManager.loop();

    assert.equal(player.pos_x, 32);
});

test("gameManager.hudState: отдаёт состояние для индикаторов", () => {
    const player = usePlayer();

    player.keys = 2;
    gameManager.addScore(40);

    const state = gameManager.hudState();

    assert.equal(state.score, 40);
    assert.equal(state.lives, 3);
    assert.equal(state.keys, 2);
    assert.equal(state.levelIndex, 0);
    assert.equal(state.levels >= 2, true);
});

test("gameManager.createEntity: неизвестный тип — null", () => {
    assert.equal(gameManager.createEntity("Неизвестно"), null);
    assert.ok(gameManager.createEntity("Player") instanceof Player);
});