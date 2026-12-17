import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import eventsManager from "../src/managers/eventsManager.js";
import { ACTIONS } from "../src/config/constants.js";
import { createMockElement, installMockDom } from "./helpers/mockDom.js";

function setup(t) {
    const canvas = createMockElement("canvas", { width: 1280, height: 768 });
    const dom = installMockDom({ elements: { "game-canvas": canvas } });

    t.after(() => {
        eventsManager.teardown?.();
        dom.restore();
        eventsManager.reset();
    });

    eventsManager.setup(canvas);

    return { canvas, dom };
}

beforeEach(() => {
    eventsManager.reset();
});

test("eventsManager: коды клавиш взяты из constants", () => {
    assert.equal(eventsManager.bind[87], ACTIONS.UP);
    assert.equal(eventsManager.bind[65], ACTIONS.LEFT);
    assert.equal(eventsManager.bind[83], ACTIONS.DOWN);
    assert.equal(eventsManager.bind[68], ACTIONS.RIGHT);
    assert.equal(eventsManager.bind[32], ACTIONS.FIRE);
});

test("eventsManager.setup: клавиатура на body, мышь на холсте", (t) => {
    const { canvas } = setup(t);

    assert.equal(canvas.listenersOf("mousedown").length, 1);
    assert.equal(canvas.listenersOf("mouseup").length, 1);
    assert.equal(canvas.listenersOf("mousemove").length, 1);
    assert.equal(document.body.listenersOf("keydown").length, 1);
    assert.equal(document.body.listenersOf("keyup").length, 1);
});

test("eventsManager: нажатие и отпускание клавиши меняют действие", (t) => {
    setup(t);

    eventsManager.onKeyDown({ keyCode: 87 });
    assert.equal(eventsManager.action[ACTIONS.UP], true);

    eventsManager.onKeyUp({ keyCode: 87 });
    assert.equal(eventsManager.action[ACTIONS.UP], false);
});

test("eventsManager: неизвестная клавиша игнорируется", (t) => {
    setup(t);

    assert.doesNotThrow(() => eventsManager.onKeyDown({ keyCode: 999 }));
    assert.deepEqual(eventsManager.action, {});
});

test("eventsManager: пробел и стрелки не прокручивают страницу", (t) => {
    setup(t);

    let prevented = 0;
    const event = { keyCode: 32, preventDefault: () => { prevented += 1; } };

    eventsManager.onKeyDown(event);
    eventsManager.onKeyDown({ keyCode: 999, preventDefault: () => { prevented += 1; } });

    assert.equal(prevented, 1);
});

test("eventsManager: несколько клавиш на одно действие", (t) => {
    setup(t);

    eventsManager.onKeyDown({ keyCode: 87 });  // w
    eventsManager.onKeyDown({ keyCode: 38 });  // стрелка вверх

    assert.equal(eventsManager.action[ACTIONS.UP], true);
});

test("eventsManager: кнопки мыши включают выстрел", (t) => {
    const { canvas } = setup(t);

    canvas.dispatch("mousedown", {});
    assert.equal(eventsManager.action[ACTIONS.FIRE], true);

    canvas.dispatch("mouseup", {});
    assert.equal(eventsManager.action[ACTIONS.FIRE], false);
});

test("eventsManager: координаты мыши переводятся в систему холста", (t) => {
    const { canvas } = setup(t);

    canvas.getBoundingClientRect = () => ({
        left: 10, top: 20, width: 640, height: 384, right: 650, bottom: 404
    });

    eventsManager.onMouseMove({ clientX: 330, clientY: 212 });

    // Холст 1280×768 растянут до 640×384 — масштаб 2.
    assert.equal(eventsManager.mouse.x, 640);
    assert.equal(eventsManager.mouse.y, 384);
});

test("eventsManager.reset: сбрасывает все действия", (t) => {
    setup(t);

    eventsManager.onKeyDown({ keyCode: 87 });
    eventsManager.reset();

    assert.deepEqual(eventsManager.action, {});
});