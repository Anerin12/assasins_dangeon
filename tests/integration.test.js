import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import gameManager from "../src/managers/gameManager.js";
import mapManager from "../src/managers/mapManager.js";
import spriteManager from "../src/managers/spriteManager.js";
import soundManager from "../src/managers/soundManager.js";
import eventsManager from "../src/managers/eventsManager.js";
import { registry } from "../src/managers/registry.js";
import { RecordManager } from "../src/managers/recordManager.js";
import { ACTIONS, LAYERS, SOUNDS } from "../src/config/constants.js";
import { LEVELS } from "../src/config/levels.js";
import { MockContext } from "./helpers/mockContext.js";
import { createMockElement, installMockDom } from "./helpers/mockDom.js";
import { installMockFetch } from "./helpers/mockFetch.js";
import { installMockImage } from "./helpers/mockImage.js";
import { installMockAudio } from "./helpers/mockAudio.js";
import { installMockStorage } from "./helpers/mockStorage.js";

/**
 * Проверка всей игры целиком на подставных браузерных объектах:
 * загрузка, такт, подбор ключа, переход на второй уровень, гибель и
 * попадание результата в таблицу рекордов.
 */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

const readJson = path => JSON.parse(readFileSync(`${ROOT}${path}`, "utf8"));
const readText = path => readFileSync(`${ROOT}${path}`, "utf8");

function installBrowser(t) {
    const canvas = createMockElement("canvas", {
        width: 1280,
        height: 768,
        context: new MockContext({ width: 1280, height: 768 })
    });
    const dom = installMockDom({ elements: { "game-canvas": canvas } });
    const images = installMockImage();
    const audio = installMockAudio();
    const storage = installMockStorage();

    const routes = {
        "/assets/images/characters/atlas.json": {
            text: readText("public/assets/images/characters/atlas.json")
        },
        "/assets/maps/level-1.json": { json: readJson("public/assets/maps/level-1.json") },
        "/assets/maps/level-2.json": { json: readJson("public/assets/maps/level-2.json") },
        "dungeon-01.tsx": { text: readText("public/assets/images/tiles/dungeon-01.tsx") },
        "dungeon-02.tsx": { text: readText("public/assets/images/tiles/dungeon-02.tsx") },
        "dungeon-03.tsx": { text: readText("public/assets/images/tiles/dungeon-03.tsx") }
    };

    for (const path of Object.values(SOUNDS)) {
        routes[path] = { arrayBuffer: new ArrayBuffer(16) };
    }

    const net = installMockFetch(routes);

    t.after(() => {
        net.restore();
        storage.restore();
        audio.restore();
        images.restore();
        dom.restore();
        mapManager.reset();
        spriteManager.reset();
        soundManager.reset();
        gameManager.stop();
    });

    return { canvas, dom };
}

/** Даёт асинхронным шагам завершиться. */
const settle = () => new Promise(resolve => setImmediate(resolve));

beforeEach(() => {
    gameManager.stop();
    gameManager.entities.length = 0;
    gameManager.player = null;
    gameManager.laterKill = [];
    gameManager.score = 0;
    gameManager.lives = 3;
    gameManager.levelIndex = 0;
    gameManager.state = "menu";
    gameManager.pendingNextLevel = false;
    eventsManager.reset();
});

test("игра: загрузка поднимает первый уровень и объекты на нём", async (t) => {
    const { canvas } = installBrowser(t);

    gameManager.init(canvas);
    await gameManager.loadAll();

    assert.equal(gameManager.state, "playing");
    assert.equal(gameManager.levelIndex, 0);
    assert.ok(gameManager.player, "игрок создан");
    assert.equal(gameManager.player.name, "player");
    assert.ok(gameManager.entities.length > 5, "на карте есть противники и бонусы");
    assert.equal(spriteManager.sprites.length, 74, "атлас загружен");
    assert.equal(soundManager.loaded, true, "звуки загружены");
});

test("игра: управление двигает игрока", async (t) => {
    const { canvas } = installBrowser(t);

    gameManager.init(canvas);
    await gameManager.loadAll();

    const startX = gameManager.player.pos_x;

    eventsManager.action[ACTIONS.RIGHT] = true;
    gameManager.update();

    assert.ok(gameManager.player.pos_x > startX, "игрок сдвинулся вправо");
});

test("игра: бонус-ключ попадает в счётчик игрока", async (t) => {
    const { canvas } = installBrowser(t);

    gameManager.init(canvas);
    await gameManager.loadAll();

    const key = gameManager.entities.find(entity => entity.variant === "key");

    assert.ok(key, "на карте есть бонус-ключ");

    // На исходной карте бонусы стоят кучно, и шаг может задеть соседний,
    // поэтому оставляем только игрока и нужный бонус.
    gameManager.entities.length = 0;
    gameManager.entities.push(gameManager.player, key);

    // Физика разбирает столкновения только при движении: становимся на шаг
    // левее бонуса и делаем шаг в него.
    gameManager.player.pos_x = key.pos_x - gameManager.player.speed;
    gameManager.player.pos_y = key.pos_y;
    gameManager.player.move_x = 1;
    gameManager.player.update();

    assert.equal(gameManager.player.keys, 1);
    assert.ok(gameManager.score > 0, "за бонус начислены очки");
});

test("игра: шипы на карте ранят игрока", async (t) => {
    const { canvas } = installBrowser(t);

    gameManager.init(canvas);
    await gameManager.loadAll();

    // Первый блок шипов на карте.
    const traps = mapManager.getTileLayer(LAYERS.TRAP);
    const index = traps.data.findIndex(gid => gid !== 0);

    assert.ok(index >= 0, "на карте есть шипы");

    const x = (index % mapManager.xCount) * mapManager.tSize.x;
    const y = Math.floor(index / mapManager.xCount) * mapManager.tSize.y;

    // Ставим игрока так, чтобы его центр оказался на блоке шипов.
    gameManager.player.pos_x = x + mapManager.tSize.x / 2 - gameManager.player.size_x / 2;
    gameManager.player.pos_y = y + mapManager.tSize.y / 2 - gameManager.player.size_y / 2;
    gameManager.player.damageCooldown = 0;

    const before = gameManager.player.lifetime;

    gameManager.player.update();

    assert.equal(gameManager.player.lifetime, before - 10, "шипы отняли здоровье");
});

test("игра: выход без ключа не срабатывает", async (t) => {
    const { canvas } = installBrowser(t);

    gameManager.init(canvas);
    await gameManager.loadAll();

    const exit = gameManager.entities.find(entity => entity.kind === "exit");

    gameManager.entities.length = 0;
    gameManager.entities.push(gameManager.player, exit);

    gameManager.player.keys = 0;
    gameManager.player.pos_x = exit.pos_x - gameManager.player.speed;
    gameManager.player.pos_y = exit.pos_y;
    gameManager.player.move_x = 1;
    gameManager.player.update();

    assert.equal(gameManager.pendingNextLevel, false);
    assert.match(gameManager.message, /ключ/i);
});

test("игра: с ключом открывается переход на второй уровень", async (t) => {
    const { canvas } = installBrowser(t);

    gameManager.init(canvas);
    await gameManager.loadAll();

    const exit = gameManager.entities.find(entity => entity.kind === "exit");

    gameManager.entities.length = 0;
    gameManager.entities.push(gameManager.player, exit);

    gameManager.player.keys = 1;
    gameManager.player.pos_x = exit.pos_x - gameManager.player.speed;
    gameManager.player.pos_y = exit.pos_y;
    gameManager.player.move_x = 1;
    gameManager.player.update();

    assert.equal(gameManager.pendingNextLevel, true);

    gameManager.loop();
    await settle();
    await settle();

    assert.equal(gameManager.levelIndex, 1);
    assert.equal(gameManager.state, "playing");
    assert.equal(mapManager.mapSize.x, 120 * 16, "загружена большая карта второго уровня");
});

test("игра: смерть на последней жизни завершает партию", async (t) => {
    const { canvas } = installBrowser(t);

    gameManager.init(canvas);
    await gameManager.loadAll();

    gameManager.lives = 1;
    gameManager.player.lifetime = 0;
    gameManager.playerDied();

    assert.equal(gameManager.state, "dead");
    assert.equal(gameManager.intervalId, null, "цикл остановлен");
});

test("игра: результат попадает в таблицу рекордов", async (t) => {
    const storage = installMockStorage();
    t.after(() => storage.restore());

    const records = new RecordManager();

    gameManager.score = 260;

    records.add({ name: "Александр", score: gameManager.score, level: 2 });

    const table = records.load();

    assert.equal(table.length, 1);
    assert.equal(table[0].score, 260);
    assert.equal(table[0].level, 2);
});

test("игра: два уровня описаны и оба загружаются", async (t) => {
    const { canvas } = installBrowser(t);

    gameManager.init(canvas);
    await gameManager.loadAll();

    for (let index = 0; index < LEVELS.length; index += 1) {
        await gameManager.loadLevel(index);

        assert.equal(gameManager.levelIndex, index);
        assert.ok(gameManager.player, `на уровне ${index + 1} есть игрок`);
        assert.ok(gameManager.entities.length > 0);
    }

    assert.equal(registry.entities, gameManager.entities, "объекты и физика смотрят на один массив");
});