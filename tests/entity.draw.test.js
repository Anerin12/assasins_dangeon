import test from "node:test";
import assert from "node:assert/strict";

import Entity from "../src/entity/entity.js";
import spriteManager from "../src/managers/spriteManager.js";
import { MockContext } from "./helpers/mockContext.js";

test("Entity.draw передаёт менеджеру спрайтов имя кадра и координаты", () => {
    const entity = new Entity();

    entity.pos_x = 100;
    entity.pos_y = 200;
    entity.spriteName = "player_left_1";

    const originalDrawSprite = spriteManager.drawSprite;
    let receivedArgs;

    spriteManager.drawSprite = (...args) => {
        receivedArgs = args;
    };

    try {
        const ctx = new MockContext();

        entity.draw(ctx);

        assert.deepEqual(receivedArgs, [ctx, "player_left_1", 100, 200]);
    } finally {
        spriteManager.drawSprite = originalDrawSprite;
    }
});

test("Entity.draw ничего не рисует без имени спрайта", () => {
    const entity = new Entity();

    const originalDrawSprite = spriteManager.drawSprite;
    let called = false;

    spriteManager.drawSprite = () => {
        called = true;
    };

    try {
        entity.draw(new MockContext());

        assert.equal(called, false);
    } finally {
        spriteManager.drawSprite = originalDrawSprite;
    }
});
test("Entity.draw: кадр прижимается к низу объекта и центрируется", () => {
    const entity = new Entity();

    entity.pos_x = 100;
    entity.pos_y = 200;
    entity.size_x = 16;
    entity.size_y = 16;
    entity.spriteName = "player_down_1";

    const originalGetSprite = spriteManager.getSprite;
    const originalDrawSprite = spriteManager.drawSprite;
    let receivedArgs;

    // Кадр персонажа выше самого объекта: 16×28 при объекте 16×16.
    spriteManager.getSprite = () => ({ name: "player_down_1", x: 0, y: 0, w: 16, h: 28 });
    spriteManager.drawSprite = (...args) => {
        receivedArgs = args;
    };

    try {
        const ctx = new MockContext();

        entity.draw(ctx);

        assert.deepEqual(receivedArgs, [ctx, "player_down_1", 100, 188]);
    } finally {
        spriteManager.getSprite = originalGetSprite;
        spriteManager.drawSprite = originalDrawSprite;
    }
});
