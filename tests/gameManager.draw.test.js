import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import gameManager from "../src/managers/gameManager.js";
import mapManager from "../src/managers/mapManager.js";
import { MockContext } from "./helpers/mockContext.js";
import { installMockDom } from "./helpers/mockDom.js";
import { installMockFetch } from "./helpers/mockFetch.js";
import { installMockImage } from "./helpers/mockImage.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const readJson = path => JSON.parse(readFileSync(`${ROOT}${path}`, "utf8"));
const readText = path => readFileSync(`${ROOT}${path}`, "utf8");

const FIXTURE_MAP = "tests/fixtures/map-min.json";
const REAL_MAP = "public/assets/maps/level-1.json";

/** Загружает фикстуру карты и создаёт по ней объекты. */
function loadFixture() {
    mapManager.reset();
    mapManager.parseMap(readJson(FIXTURE_MAP));
    mapManager.view = { x: 0, y: 0, w: 1280, h: 768 };
    mapManager.parseEntities();

    return mapManager;
}

function installNetwork(t, routes) {
    const dom = installMockDom();
    const images = installMockImage();
    const net = installMockFetch(routes);

    t.after(() => {
        images.restore();
        net.restore();
        dom.restore();
        mapManager.reset();
    });

    return net;
}

beforeEach(() => {
    gameManager.entities.length = 0;
    gameManager.player = null;
    gameManager.laterKill = [];
});

test("mapManager.parseEntities: создаёт объекты из слоя objectgroup", () => {
    loadFixture();

    assert.equal(gameManager.entities.length, 2);
    assert.ok(gameManager.player);
    assert.equal(gameManager.player.name, "player");
});

test("mapManager.parseEntities: точка Tiled становится центром объекта", () => {
    loadFixture();

    // В фикстуре игрок стоит в точке (16, 16); объект 32×32.
    assert.equal(gameManager.player.pos_x, 0);
    assert.equal(gameManager.player.pos_y, 0);
    assert.equal(gameManager.player.centerX, 16);
    assert.equal(gameManager.player.centerY, 16);
});

test("mapManager.parseEntities: неизвестный тип пропускается без падения", () => {
    mapManager.reset();
    mapManager.parseMap({
        width: 2,
        height: 2,
        tilewidth: 16,
        tileheight: 16,
        layers: [{
            type: "objectgroup",
            visible: true,
            objects: [
                { name: "player", type: "Player", x: 16, y: 16 },
                { name: "чужой", type: "Неизвестно", x: 8, y: 8 }
            ]
        }]
    });

    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) => warnings.push(args.join(" "));

    try {
        mapManager.parseEntities();
    } finally {
        console.warn = originalWarn;
    }

    assert.equal(gameManager.entities.length, 1);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Неизвестно/);
});

test("GameManager.draw: очищает холст и рисует карту, затем объекты", () => {
    loadFixture();

    const ctx = new MockContext();

    gameManager.ctx = ctx;
    gameManager.canvas = { width: 1280, height: 768 };

    const order = [];
    const originalMapDraw = mapManager.draw;

    mapManager.draw = () => order.push("map");

    for (const entity of gameManager.entities) {
        entity.draw = () => order.push(entity.name);
    }

    try {
        gameManager.draw();
    } finally {
        mapManager.draw = originalMapDraw;
    }

    assert.equal(ctx.methods()[0], "clearRect", "первым делом холст очищается");
    assert.equal(ctx.countOf("clearRect"), 1);
    assert.deepEqual(order, ["map", "player", "enemy_1"]);
});

test("GameManager.draw: кадр реального уровня очищает холст один раз и рисует карту", async (t) => {
    installNetwork(t, {
        "/assets/maps/level-1.json": { json: readJson(REAL_MAP) },
        "dungeon-01.tsx": { text: readText("public/assets/images/tiles/dungeon-01.tsx") },
        "dungeon-02.tsx": { text: readText("public/assets/images/tiles/dungeon-02.tsx") },
        "dungeon-03.tsx": { text: readText("public/assets/images/tiles/dungeon-03.tsx") }
    });

    await mapManager.loadMap("/assets/maps/level-1.json");

    const ctx = new MockContext();

    gameManager.ctx = ctx;
    gameManager.canvas = { width: 1280, height: 768 };
    gameManager.entities.length = 0;
    gameManager.player = null;

    gameManager.draw();

    assert.equal(ctx.countOf("clearRect"), 1);
    assert.ok(ctx.countOf("drawImage") > 0, "блоки карты должны быть нарисованы");
    assert.ok(ctx.countOf("fillText") > 0, "HUD должен быть нарисован");
});