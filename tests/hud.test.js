import test from "node:test";
import assert from "node:assert/strict";

import hud from "../src/ui/hud.js";
import { MockContext } from "./helpers/mockContext.js";

function state(overrides = {}) {
    return {
        player: { lifetime: 100, maxLifetime: 100, keys: 0 },
        score: 0,
        lives: 3,
        levelIndex: 0,
        levelTitle: "Подземелья",
        levels: 2,
        keys: 0,
        message: "",
        ...overrides
    };
}

test("hud.draw: рисует панель и показатели", () => {
    const ctx = new MockContext({ width: 1280, height: 768 });

    hud.draw(ctx, state({ score: 120 }));

    assert.ok(ctx.countOf("fillRect") >= 2, "панель и полоса здоровья");
    assert.ok(ctx.countOf("fillText") >= 4, "очки, уровень, жизни, ключи");

    const texts = ctx.callsOf("fillText").map(args => args[0]);

    assert.ok(texts.some(text => text.includes("120")), "очки в HUD");
    assert.ok(texts.some(text => text.includes("3")), "жизни в HUD");
    assert.ok(texts.some(text => text.includes("1/2")), "номер уровня");
});

test("hud.draw: полоса здоровья сжимается по доле", () => {
    const ctx = new MockContext({ width: 1280, height: 768 });

    hud.draw(ctx, state({ player: { lifetime: 50, maxLifetime: 100, keys: 1 } }));

    // Среди заливок есть фон полосы (220 px) и её заполненная половина (110 px).
    const widths = ctx.callsOf("fillRect").map(args => args[2]);

    assert.ok(widths.includes(220), "фон полосы здоровья");
    assert.ok(widths.includes(110), "половина полосы здоровья");
    assert.ok(widths.includes(1280), "панель HUD во всю ширину");
});

test("hud.draw: без игрока не падает", () => {
    const ctx = new MockContext({ width: 1280, height: 768 });

    assert.doesNotThrow(() => hud.draw(ctx, state({ player: null, keys: 0 })));
});

test("hud.draw: сообщение выводится на экран", () => {
    const ctx = new MockContext({ width: 1280, height: 768 });

    hud.draw(ctx, state({ message: "Нужен ключ" }));

    const texts = ctx.callsOf("fillText").map(args => args[0]);

    assert.ok(texts.includes("Нужен ключ"));
});

test("hud.draw: сохраняет и восстанавливает состояние контекста", () => {
    const ctx = new MockContext({ width: 1280, height: 768 });

    hud.draw(ctx, state());

    assert.equal(ctx.countOf("save"), 1);
    assert.equal(ctx.countOf("restore"), 1);
});