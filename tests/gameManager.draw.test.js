import test from "node:test";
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

test("GameManager: создает entities из карты Tiled", () => {
    gameManager.entities = [];
    gameManager.player = null;

    const mapData = {
        layers: [
            {
                type: "objectgroup",
                visible: true,
                objects: [
                    { id: 1, class: "Player", x: 100, y: 120 },
                    { id: 2, class: "Enemy", x: 200, y: 220 },
                    { id: 3, class: "Enemy", x: 300, y: 320 },
                    { id: 4, class: "Bonus", x: 400, y: 420 },
                    { id: 5, class: "Exit", x: 500, y: 520 }
                ]
            }
        ]
    };

    gameManager.createEntitiesFromMap(mapData);

    assert.equal(gameManager.entities.length, 5);
    assert.ok(gameManager.player);
    assert.equal(gameManager.player.x, 100);
    assert.equal(gameManager.player.y, 120);
});

test("GameManager: вызывает draw каждой entity", () => {
    gameManager.entities = [];
    gameManager.player = null;

    gameManager.createEntitiesFromMap({
        layers: [{
            type: "objectgroup",
            visible: true,
            objects: [
                { id: 1, class: "Player", x: 10, y: 20 },
                { id: 2, class: "Enemy", x: 30, y: 40 }
            ]
        }]
    });

    const drawn = [];

    for (const entity of gameManager.entities) {
        entity.draw = (ctx) => drawn.push(ctx);
    }

    const ctx = new MockContext();
    gameManager.ctx = ctx;
    gameManager.canvas = {
        width: 1280,
        height: 768
    };

    const originalDraw = mapManager.draw;
    mapManager.draw = () => {};

    try {
        gameManager.draw();
    } finally {
        mapManager.draw = originalDraw;
    }

    assert.equal(drawn.length, 2);
    assert.ok(drawn.every(context => context === ctx));
});

test("GameManager: сначала очищает Canvas, затем рисует карту и entities", () => {
    const ctx = new MockContext();

    gameManager.ctx = ctx;
    gameManager.canvas = {
        width: 1280,
        height: 768
    };

    // Маркеры различимы по аргументам, поэтому порядок читается прямо из журнала.
    gameManager.entities = [{
        draw(context) {
            context.fillText("entity", 0, 0);
        }
    }];

    const originalDraw = mapManager.draw;

    mapManager.draw = (context) => {
        context.fillText("map", 0, 0);
    };

    try {
        gameManager.draw();
    } finally {
        mapManager.draw = originalDraw;
    }

    assert.deepEqual(ctx.methods(), ["clearRect", "fillText", "fillText"]);
    assert.deepEqual(
        ctx.callsOf("fillText").map(args => args[0]),
        ["map", "entity"]
    );
});

test("GameManager: кадр реального уровня — холст очищен один раз, карта нарисована", async (t) => {
    const dom = installMockDom();
    const images = installMockImage();
    const net = installMockFetch({
        "/assets/maps/level-1.json": { json: readJson("public/assets/maps/level-1.json") },
        "dungeon-01.tsx": { text: readText("public/assets/images/tiles/dungeon-01.tsx") },
        "dungeon-02.tsx": { text: readText("public/assets/images/tiles/dungeon-02.tsx") },
        "dungeon-03.tsx": { text: readText("public/assets/images/tiles/dungeon-03.tsx") }
    });

    t.after(() => {
        images.restore();
        net.restore();
        dom.restore();
        mapManager.reset();
    });

    await mapManager.loadMap("/assets/maps/level-1.json");

    const ctx = new MockContext();

    gameManager.ctx = ctx;
    gameManager.canvas = { width: 1280, height: 768 };
    gameManager.entities = [];
    gameManager.player = null;

    gameManager.draw();

    assert.equal(ctx.countOf("clearRect"), 1, "холст очищается ровно один раз");
    assert.ok(ctx.countOf("drawImage") > 0, "блоки карты должны быть нарисованы");
});
