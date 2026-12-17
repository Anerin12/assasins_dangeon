import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import spriteManager from "../src/managers/spriteManager.js";
import mapManager from "../src/managers/mapManager.js";
import { ATLAS, SPRITE_NAMES } from "../src/config/constants.js";
import { MockContext } from "./helpers/mockContext.js";
import { installMockDom } from "./helpers/mockDom.js";
import { installMockFetch } from "./helpers/mockFetch.js";
import { installMockImage } from "./helpers/mockImage.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const readText = path => readFileSync(`${ROOT}${path}`, "utf8");

const ATLAS_JSON = "public/assets/images/characters/atlas.json";

function installAtlas(t, options = {}) {
    const dom = installMockDom();
    const images = installMockImage(options);
    // loadAtlas читает описание как текст и разбирает его в parseAtlas,
    // как в п. 3.2 УП.
    const net = installMockFetch({ "atlas.json": { text: readText(ATLAS_JSON) } });

    t.after(() => {
        images.restore();
        net.restore();
        dom.restore();
        spriteManager.reset();
    });

    return { dom, images, net };
}

beforeEach(() => {
    spriteManager.reset();
    mapManager.view = { x: 0, y: 0, w: 1000, h: 800 };
});

// --- parseAtlas ---------------------------------------------------------

test("spriteManager.parseAtlas: заполняет спрайты кадрами атласа", () => {
    spriteManager.parseAtlas(readText("tests/fixtures/atlas-min.json"));

    assert.equal(spriteManager.sprites.length, 3);
    assert.deepEqual(spriteManager.sprites[0], {
        name: "player_left_1",
        x: 0,
        y: 0,
        w: 32,
        h: 32
    });
});

test("spriteManager.parseAtlas: отмечает, что описание разобрано", () => {
    assert.equal(spriteManager.jsonLoaded, false);

    spriteManager.parseAtlas(readText("tests/fixtures/atlas-min.json"));

    assert.equal(spriteManager.jsonLoaded, true);
});

// --- getSprite ----------------------------------------------------------

test("spriteManager.getSprite: находит кадр по имени", () => {
    spriteManager.parseAtlas(readText("tests/fixtures/atlas-min.json"));

    const sprite = spriteManager.getSprite("bonus_key");

    assert.equal(sprite.name, "bonus_key");
    assert.deepEqual([sprite.x, sprite.y, sprite.w, sprite.h], [0, 32, 32, 32]);
});

test("spriteManager.getSprite: возвращает null для неизвестного имени", () => {
    spriteManager.parseAtlas(readText("tests/fixtures/atlas-min.json"));

    assert.equal(spriteManager.getSprite("нет-такого"), null);
});

// --- loadAtlas ----------------------------------------------------------

test("spriteManager.loadAtlas: загружает описание и изображение", async (t) => {
    installAtlas(t);

    await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);

    assert.equal(spriteManager.jsonLoaded, true);
    assert.equal(spriteManager.imgLoaded, true);
    assert.ok(spriteManager.sprites.length > 0);
});

test("spriteManager.loadAtlas: повторная загрузка не дублирует кадры", async (t) => {
    installAtlas(t);

    await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);
    const count = spriteManager.sprites.length;

    await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);

    assert.equal(spriteManager.sprites.length, count);
});

test("spriteManager.loadAtlas: сообщает об ошибке загрузки описания", async (t) => {
    const dom = installMockDom();
    const images = installMockImage();
    const net = installMockFetch({});
    t.after(() => { images.restore(); net.restore(); dom.restore(); });

    await assert.rejects(
        spriteManager.loadAtlas(ATLAS.json, ATLAS.image),
        /Не удалось загрузить атлас/
    );
});

test("spriteManager.loadAtlas: сообщает об ошибке загрузки изображения", async (t) => {
    installAtlas(t, { fail: ["atlas.png"] });

    await assert.rejects(
        spriteManager.loadAtlas(ATLAS.json, ATLAS.image),
        /Не удалось загрузить изображение/
    );
});

// --- drawSprite ---------------------------------------------------------

test("spriteManager.drawSprite: рисует кадр атласа", async (t) => {
    installAtlas(t);
    await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);

    const sprite = spriteManager.getSprite("player_down_1");
    const ctx = new MockContext();

    spriteManager.drawSprite(ctx, "player_down_1", 100, 200);

    assert.deepEqual(ctx.callsOf("drawImage"), [[
        spriteManager.image,
        sprite.x, sprite.y, sprite.w, sprite.h,
        100, 200, sprite.w, sprite.h
    ]]);
});

test("spriteManager.drawSprite: сдвигает рисунок на положение камеры", async (t) => {
    installAtlas(t);
    await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);

    mapManager.view = { x: 40, y: 8, w: 1000, h: 800 };

    const sprite = spriteManager.getSprite("player_down_1");
    const ctx = new MockContext();

    spriteManager.drawSprite(ctx, "player_down_1", 100, 200);

    assert.deepEqual(ctx.callsOf("drawImage")[0].slice(5, 7), [60, 192]);
    assert.equal(ctx.countOf("drawImage"), 1);
    assert.ok(sprite);
});

test("spriteManager.drawSprite: не рисует спрайт за пределами видимой области", async (t) => {
    installAtlas(t);
    await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);

    mapManager.view = { x: 0, y: 0, w: 64, h: 64 };

    const ctx = new MockContext();
    spriteManager.drawSprite(ctx, "player_down_1", 2000, 2000);

    assert.equal(ctx.countOf("drawImage"), 0);
});

test("spriteManager.drawSprite: неизвестный кадр — предупреждение без исключения", async (t) => {
    installAtlas(t);
    await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);

    const ctx = new MockContext();
    const warnings = [];
    const originalWarn = console.warn;

    console.warn = (...args) => warnings.push(args.join(" "));

    try {
        assert.doesNotThrow(() => spriteManager.drawSprite(ctx, "нет-такого", 0, 0));
    } finally {
        console.warn = originalWarn;
    }

    assert.equal(ctx.countOf("drawImage"), 0);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /нет-такого/);
});

// --- reset и целостность атласа -----------------------------------------

test("spriteManager.reset: очищает загруженное", async (t) => {
    installAtlas(t);
    await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);

    spriteManager.reset();

    assert.deepEqual(spriteManager.sprites, []);
    assert.equal(spriteManager.jsonLoaded, false);
    assert.equal(spriteManager.imgLoaded, false);
});

test("атлас спрайтов: файлы на месте", () => {
    assert.ok(existsSync(ROOT + "public" + ATLAS.json), "нет atlas.json");
    assert.ok(existsSync(ROOT + "public" + ATLAS.image), "нет atlas.png");
});

test("атлас спрайтов: все нужные имена кадров есть", () => {
    const atlas = JSON.parse(readText(ATLAS_JSON));
    const missing = SPRITE_NAMES.filter(name => !(name in atlas.frames));

    assert.deepEqual(missing, [], "в атласе не хватает кадров");
});

test("атлас спрайтов: каждый кадр укладывается в изображение", () => {
    const atlas = JSON.parse(readText(ATLAS_JSON));
    const { w: width, h: height } = atlas.meta.size;

    for (const [name, { frame }] of Object.entries(atlas.frames)) {
        assert.ok(frame.x >= 0 && frame.x + frame.w <= width, `${name}: выход за ширину`);
        assert.ok(frame.y >= 0 && frame.y + frame.h <= height, `${name}: выход за высоту`);
        assert.ok(frame.w > 0 && frame.h > 0, `${name}: пустой кадр`);
    }
});