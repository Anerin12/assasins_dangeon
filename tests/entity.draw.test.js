import test from "node:test";
import assert from "node:assert/strict";

import Entity from "../src/entity/entity.js";
import spriteManager from "../src/managers/spriteManager.js";
import { MockContext } from "./helpers/mockContext.js";

test("Entity.draw вызывает SpriteManager с правильными координатами", () => {
    const entity = new Entity(100, 200, {
        spriteName: "player",
        frameX: 1,
        frameY: 2,
        width: 32,
        height: 32
    });

    const originalDrawSprite = spriteManager.drawSprite;
    let receivedArgs;

    spriteManager.drawSprite = (...args) => {
        receivedArgs = args;
    };

    try {
        const ctx = new MockContext();

        entity.draw(ctx);

        assert.deepEqual(receivedArgs, [
            ctx,
            "player",
            1,
            2,
            84,
            184,
            32,
            32
        ]);
    } finally {
        spriteManager.drawSprite = originalDrawSprite;
    }
});

test("Entity.draw ничего не делает без spriteName", () => {
    const entity = new Entity(100, 200);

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
