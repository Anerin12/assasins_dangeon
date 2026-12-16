import test from "node:test";
import assert from "node:assert/strict";

import spriteManager from "../src/managers/spriteManager.js";
import { MockContext } from "./helpers/mockContext.js";
import { installMockImage } from "./helpers/mockImage.js";

// Размеры по умолчанию (96×128) при кадре 32×32 дают 3 столбца и 4 строки.
function withMockImages(t, options) {
    const images = installMockImage(options);

    t.after(() => {
        images.restore();
        spriteManager.sprites.clear();
    });

    return images;
}

test("SpriteManager загружает изображение", async (t) => {
    withMockImages(t);

    await spriteManager.loadSprite("player", "player.png", 32, 32);

    const sprite = spriteManager.sprites.get("player");

    assert.ok(sprite);
    assert.equal(sprite.columns, 3);
    assert.equal(sprite.rows, 4);
});

test("SpriteManager сообщает об ошибке загрузки", async (t) => {
    withMockImages(t, { fail: ["error.png"] });

    await assert.rejects(
        spriteManager.loadSprite("broken", "error.png", 32, 32),
        /Не удалось загрузить спрайт/
    );
});

test("SpriteManager выбирает правильный кадр", async (t) => {
    withMockImages(t);

    await spriteManager.loadSprite("player", "player.png", 32, 32);

    const ctx = new MockContext();

    spriteManager.drawSprite(ctx, "player", 1, 2, 100, 200, 32, 32);

    assert.deepEqual(ctx.callsOf("drawImage"), [[
        spriteManager.sprites.get("player").image,
        32, 64, 32, 32,
        100, 200, 32, 32
    ]]);
});
