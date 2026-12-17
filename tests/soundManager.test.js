import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import soundManager from "../src/managers/soundManager.js";
import { SOUNDS } from "../src/config/constants.js";
import { installMockAudio } from "./helpers/mockAudio.js";
import { installMockFetch } from "./helpers/mockFetch.js";

const ROUTES = Object.fromEntries(
    Object.values(SOUNDS).map(path => [path, { arrayBuffer: new ArrayBuffer(16) }])
);

function setup(t) {
    const audio = installMockAudio();
    const net = installMockFetch(ROUTES);

    t.after(() => {
        net.restore();
        audio.restore();
        soundManager.reset();
    });

    return { audio, net };
}

beforeEach(() => {
    soundManager.reset();
});

test("soundManager.init: создаёт контекст и узел громкости", (t) => {
    setup(t);

    const context = soundManager.init();

    assert.ok(context);
    assert.ok(soundManager.gainNode);
    assert.equal(soundManager.gainNode.gain.value, 1);
});

test("soundManager.init: повторный вызов не создаёт второй контекст", (t) => {
    const { audio } = setup(t);

    soundManager.init();
    soundManager.init();

    assert.equal(audio.contexts.length, 1);
});

test("soundManager.loadArray: загружает все звуки", async (t) => {
    setup(t);
    soundManager.init();

    const loaded = await soundManager.loadArray(Object.values(SOUNDS));

    assert.equal(loaded, true);
    assert.equal(soundManager.loaded, true);
    assert.equal(Object.keys(soundManager.clips).length, Object.keys(SOUNDS).length);
});

test("soundManager.load: повторная загрузка не создаёт второй клип", async (t) => {
    setup(t);
    soundManager.init();

    const first = await soundManager.load(SOUNDS.fire);
    const second = await soundManager.load(SOUNDS.fire);

    assert.equal(first, second);
    assert.equal(Object.keys(soundManager.clips).length, 1);
});

test("soundManager.load: отсутствующий файл не роняет загрузку", async (t) => {
    const audio = installMockAudio();
    const net = installMockFetch({});
    t.after(() => { net.restore(); audio.restore(); });

    soundManager.init();

    assert.equal(await soundManager.load("/assets/sounds/нет.wav"), null);
});

test("soundManager.play: до инициализации звук не играет", () => {
    assert.equal(soundManager.play(SOUNDS.fire), false);
});

test("soundManager.play: неизвестный путь — false", async (t) => {
    setup(t);
    soundManager.init();
    await soundManager.loadArray([SOUNDS.fire]);

    assert.equal(soundManager.play("/assets/sounds/нет.wav"), false);
});

test("soundManager.play: известный звук запускается", async (t) => {
    const { audio } = setup(t);
    soundManager.init();
    await soundManager.loadArray([SOUNDS.fire]);

    assert.equal(soundManager.play(SOUNDS.fire), true);
    assert.equal(audio.context.bufferSources.length, 1);
    assert.deepEqual(audio.context.bufferSources[0].started, [0]);
});

test("soundManager.play: громкость берётся из настроек", async (t) => {
    setup(t);
    soundManager.init();
    await soundManager.loadArray([SOUNDS.fire]);

    soundManager.play(SOUNDS.fire, { volume: 0.25 });

    assert.equal(soundManager.gainNode.gain.value, 0.25);
});

test("soundManager.toggleMute: переключает громкость", async (t) => {
    setup(t);
    soundManager.init();
    await soundManager.loadArray([SOUNDS.fire]);

    assert.equal(soundManager.toggleMute(), true);
    assert.equal(soundManager.gainNode.gain.value, 0);

    assert.equal(soundManager.toggleMute(), false);
    assert.equal(soundManager.gainNode.gain.value, 1);
});

test("soundManager.playWorldSound: рядом с игроком громко", async (t) => {
    setup(t);
    soundManager.init();
    await soundManager.loadArray([SOUNDS.fire]);

    soundManager.configure({
        listener: () => ({ pos_x: 0, pos_y: 0 }),
        view: { w: 1000, h: 800 }
    });

    assert.equal(soundManager.playWorldSound(SOUNDS.fire, 0, 0), true);
    assert.equal(soundManager.gainNode.gain.value, 1);
});

test("soundManager.playWorldSound: на краю области не слышно", async (t) => {
    setup(t);
    soundManager.init();
    await soundManager.loadArray([SOUNDS.fire]);

    soundManager.configure({
        listener: () => ({ pos_x: 0, pos_y: 0 }),
        view: { w: 1000, h: 800 }
    });

    // viewSize = 800: на этом расстоянии громкость нулевая.
    assert.equal(soundManager.playWorldSound(SOUNDS.fire, 800, 0), false);
});

test("soundManager.playWorldSound: без слушателя не играет", async (t) => {
    setup(t);
    soundManager.init();
    await soundManager.loadArray([SOUNDS.fire]);

    assert.equal(soundManager.playWorldSound(SOUNDS.fire, 0, 0), false);
});