import test from "node:test";
import assert from "node:assert/strict";

import { MockContext } from "./helpers/mockContext.js";
import { installMockImage } from "./helpers/mockImage.js";
import { installMockFetch } from "./helpers/mockFetch.js";
import { createMockElement, installMockDom } from "./helpers/mockDom.js";
import { installMockStorage } from "./helpers/mockStorage.js";
import { installMockAudio } from "./helpers/mockAudio.js";

// --- MockContext --------------------------------------------------------

test("MockContext: записывает вызовы в порядке обращения", () => {
    const ctx = new MockContext();

    ctx.clearRect(0, 0, 1280, 768);
    ctx.drawImage("a", 0, 0);
    ctx.fillRect(1, 2, 3, 4);

    assert.deepEqual(ctx.methods(), ["clearRect", "drawImage", "fillRect"]);
});

test("MockContext: callsOf возвращает аргументы указанного метода", () => {
    const ctx = new MockContext();

    ctx.clearRect(0, 0, 10, 10);
    ctx.drawImage("первый", 1, 2);
    ctx.drawImage("второй", 3, 4);

    assert.deepEqual(ctx.callsOf("drawImage"), [
        ["первый", 1, 2],
        ["второй", 3, 4]
    ]);
});

test("MockContext: countOf считает только указанный метод", () => {
    const ctx = new MockContext();

    ctx.clearRect(0, 0, 10, 10);
    ctx.drawImage("a");
    ctx.drawImage("b");
    ctx.fillRect(1, 2, 3, 4);

    assert.equal(ctx.countOf("drawImage"), 2);
    assert.equal(ctx.countOf("fillRect"), 1);
    assert.equal(ctx.countOf("save"), 0);
});

test("MockContext: reset очищает журнал", () => {
    const ctx = new MockContext();

    ctx.clearRect(0, 0, 10, 10);
    assert.equal(ctx.countOf("clearRect"), 1);

    ctx.reset();
    assert.deepEqual(ctx.methods(), []);
});

test("MockContext: хранит холст и записываемые свойства", () => {
    const ctx = new MockContext({ width: 320, height: 240 });

    assert.deepEqual(ctx.canvas, { width: 320, height: 240 });
    assert.equal(ctx.globalAlpha, 1);

    ctx.globalAlpha = 0.5;
    assert.equal(ctx.globalAlpha, 0.5);
});

test("MockContext: measureText возвращает ширину без шрифтов", () => {
    const ctx = new MockContext();

    const metrics = ctx.measureText("abcd");

    assert.equal(typeof metrics.width, "number");
    assert.ok(metrics.width > 0);
});

// --- installMockImage ---------------------------------------------------

test("installMockImage: new Image() даёт размеры и вызывает onload", async (t) => {
    const images = installMockImage({ width: 96, height: 128 });
    t.after(() => images.restore());

    const image = new Image();
    assert.equal(image.width, 96);
    assert.equal(image.height, 128);
    assert.equal(image.naturalWidth, 96);

    await new Promise((resolve) => {
        image.onload = resolve;
        image.src = "player.png";
    });

    assert.equal(image.src, "player.png");
    assert.equal(image.complete, true);
});

test("installMockImage: путь из fail вызывает onerror", async (t) => {
    const images = installMockImage({ fail: ["broken"] });
    t.after(() => images.restore());

    const image = new Image();

    await assert.rejects(
        new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = reject;
            image.src = "/assets/images/tiles/broken.png";
        }),
        /Не удалось загрузить изображение/
    );
});

test("installMockImage: fail сравнивается по вхождению, а не целиком", async (t) => {
    const images = installMockImage({ fail: ["dungeon-01"] });
    t.after(() => images.restore());

    const image = new Image();

    await assert.rejects(
        new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = reject;
            image.src = "http://localhost:3001/assets/images/tiles/dungeon-01.png";
        }),
        /Не удалось загрузить изображение/
    );
});

test("installMockImage: onload вызывается после текущего блока кода", async (t) => {
    const images = installMockImage();
    t.after(() => images.restore());

    const image = new Image();
    let loaded = false;

    image.src = "player.png";
    image.onload = () => { loaded = true; };

    // До микротаски обработчик ещё не вызван.
    assert.equal(loaded, false);

    await Promise.resolve();
    assert.equal(loaded, true);
});

test("installMockImage: restore возвращает исходный глобальный Image", (t) => {
    const before = globalThis.Image;
    const images = installMockImage();

    assert.notEqual(globalThis.Image, before);

    images.restore();
    assert.equal(globalThis.Image, before);
});

// --- installMockFetch ---------------------------------------------------

test("installMockFetch: отдаёт json для известного пути", async (t) => {
    const net = installMockFetch({
        "/assets/maps/level-1.json": { json: { width: 80, height: 48 } }
    });
    t.after(() => net.restore());

    const response = await fetch("/assets/maps/level-1.json");

    assert.equal(response.ok, true);
    assert.deepEqual(await response.json(), { width: 80, height: 48 });
});

test("installMockFetch: отдаёт text для известного пути", async (t) => {
    const net = installMockFetch({
        "tileset-min.tsx": { text: "<tileset name=\"min\"/>" }
    });
    t.after(() => net.restore());

    const response = await fetch("tileset-min.tsx");

    assert.equal(await response.text(), "<tileset name=\"min\"/>");
});

test("installMockFetch: неизвестный путь — 404", async (t) => {
    const net = installMockFetch({});
    t.after(() => net.restore());

    const response = await fetch("/нет-такого-файла.json");

    assert.equal(response.ok, false);
    assert.equal(response.status, 404);
});

test("installMockFetch: сопоставляет по окончанию адреса", async (t) => {
    const net = installMockFetch({
        "dungeon-01.tsx": { text: "<tileset/>" }
    });
    t.after(() => net.restore());

    // mapManager запрашивает тайлсет уже собранным абсолютным URL.
    const response = await fetch("http://localhost:3001/assets/images/tiles/dungeon-01.tsx");

    assert.equal(response.ok, true);
    assert.equal(await response.text(), "<tileset/>");
});

test("installMockFetch: запоминает запрошенные адреса", async (t) => {
    const net = installMockFetch({
        "a.json": { json: {} },
        "b.tsx": { text: "" }
    });
    t.after(() => net.restore());

    await fetch("a.json");
    await fetch("b.tsx");
    await fetch("a.json");

    assert.deepEqual(net.urls(), ["a.json", "b.tsx"]);
});

// --- installMockDom -----------------------------------------------------

test("installMockDom: window.location.href доступен для new URL", (t) => {
    const dom = installMockDom();
    t.after(() => dom.restore());

    const url = new URL("/assets/maps/level-1.json", window.location.href);

    assert.equal(url.href, "http://localhost:3001/assets/maps/level-1.json");
});

test("installMockDom: getElementById находит переданные элементы", (t) => {
    const canvas = createMockElement("canvas", { width: 1280, height: 768 });
    const dom = installMockDom({ elements: { "game-canvas": canvas } });
    t.after(() => dom.restore());

    assert.equal(document.getElementById("game-canvas"), canvas);
    assert.equal(document.getElementById("нет-такого"), null);
});

test("installMockDom: элемент хранит слушателей и доставляет события", (t) => {
    const canvas = createMockElement("canvas");
    const dom = installMockDom({ elements: { "game-canvas": canvas } });
    t.after(() => dom.restore());

    const received = [];
    const handler = event => received.push(event);

    canvas.addEventListener("mousedown", handler);
    assert.deepEqual(canvas.listenersOf("mousedown"), [handler]);

    canvas.dispatch("mousedown", { clientX: 10, clientY: 20 });
    assert.deepEqual(received, [{ clientX: 10, clientY: 20 }]);

    canvas.removeEventListener("mousedown", handler);
    canvas.dispatch("mousedown", {});
    assert.equal(received.length, 1);
});

test("installMockDom: getBoundingClientRect отдаёт размеры холста", (t) => {
    const canvas = createMockElement("canvas", { width: 1280, height: 768 });
    const dom = installMockDom({ elements: { "game-canvas": canvas } });
    t.after(() => dom.restore());

    assert.deepEqual(canvas.getBoundingClientRect(), {
        left: 0,
        top: 0,
        width: 1280,
        height: 768,
        right: 1280,
        bottom: 768
    });
});

test("installMockDom: requestAnimationFrame не выполняет колбэк сам", (t) => {
    const dom = installMockDom();
    t.after(() => dom.restore());

    const timestamps = [];
    window.requestAnimationFrame(timestamp => timestamps.push(timestamp));

    // Цикл игры не должен раскручиваться сам — иначе тест не завершится.
    assert.equal(window.pendingFrames.length, 1);
    assert.deepEqual(timestamps, []);

    window.runFrames(1, 16);
    assert.deepEqual(timestamps, [16]);
    assert.equal(window.pendingFrames.length, 0);
});

test("installMockDom: cancelAnimationFrame убирает кадр из очереди", (t) => {
    const dom = installMockDom();
    t.after(() => dom.restore());

    let called = false;
    const id = window.requestAnimationFrame(() => { called = true; });

    window.cancelAnimationFrame(id);
    window.runFrames(1);

    assert.equal(called, false);
});

test("installMockDom: restore убирает подменённые глобальные объекты", () => {
    const dom = installMockDom();

    assert.equal(typeof globalThis.document, "object");
    assert.equal(typeof globalThis.window, "object");

    dom.restore();

    assert.equal(globalThis.document, undefined);
    assert.equal(globalThis.window, undefined);
});

// --- installMockStorage -------------------------------------------------

test("installMockStorage: читает начальные значения и записывает новые", (t) => {
    const storage = installMockStorage({ initial: { records: "[]" } });
    t.after(() => storage.restore());

    assert.equal(localStorage.getItem("records"), "[]");
    assert.equal(localStorage.getItem("нет-такого"), null);

    localStorage.setItem("records", "[1]");
    assert.equal(localStorage.getItem("records"), "[1]");
    assert.equal(storage.store.getItem("records"), "[1]");

    localStorage.removeItem("records");
    assert.equal(localStorage.getItem("records"), null);
});

test("installMockStorage: в режиме throws любой доступ бросает", (t) => {
    const storage = installMockStorage({ throws: true });
    t.after(() => storage.restore());

    assert.throws(() => localStorage.getItem("records"), /запрещён/);
    assert.throws(() => localStorage.setItem("records", "[]"), /запрещён/);
    assert.throws(() => localStorage.length, /запрещён/);
});

test("installMockStorage: restore возвращает исходное состояние", () => {
    const before = globalThis.localStorage;
    const storage = installMockStorage();

    storage.restore();

    assert.equal(globalThis.localStorage, before);
});

// --- installMockAudio ---------------------------------------------------

test("installMockAudio: init создаёт контекст и узел громкости", (t) => {
    const audio = installMockAudio();
    t.after(() => audio.restore());

    const context = new AudioContext();
    const gainNode = context.createGain();

    gainNode.connect(context.destination);

    assert.equal(gainNode.gain.value, 1);
    assert.deepEqual(gainNode.connected, [{ name: "destination", connected: [] }]);
    assert.equal(audio.contexts.length, 1);
});

test("installMockAudio: есть устаревший createGainNode", (t) => {
    const audio = installMockAudio();
    t.after(() => audio.restore());

    const context = new AudioContext();
    const gainNode = context.createGainNode();

    assert.equal(typeof gainNode.connect, "function");
    assert.equal(gainNode.gain.value, 1);
});

test("installMockAudio: источник буфера запускается и знает о looping", (t) => {
    const audio = installMockAudio();
    t.after(() => audio.restore());

    const context = new AudioContext();
    const source = context.createBufferSource();

    source.buffer = { decoded: true };
    source.loop = true;
    source.connect(context.gainNodes[0] ?? context.createGain());
    source.start(0);

    assert.deepEqual(source.started, [0]);
    assert.equal(source.loop, true);
    assert.equal(source.buffer.decoded, true);
});

test("installMockAudio: decodeAudioData вызывает переданный обработчик", (t) => {
    const audio = installMockAudio();
    t.after(() => audio.restore());

    const context = new AudioContext();
    let decoded = null;

    context.decodeAudioData({ byteLength: 32 }, buffer => { decoded = buffer; });

    assert.equal(decoded.decoded, true);
    assert.equal(decoded.byteLength, 32);
});

test("installMockAudio: restore убирает подменённый AudioContext", () => {
    const before = globalThis.AudioContext;
    const audio = installMockAudio();

    assert.notEqual(globalThis.AudioContext, before);

    audio.restore();

    assert.equal(globalThis.AudioContext, before);
});
