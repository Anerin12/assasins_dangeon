
import spriteManager from "../managers/spriteManager.js";

class Entity {
    constructor(x, y, properties = {}) {
        this.x = x;
        this.y = y;
        this.properties = properties;

        this.width = properties.width ?? 32;
        this.height = properties.height ?? 32;

        this.spriteName = properties.spriteName ?? null;
        this.frameX = properties.frameX ?? 0;
        this.frameY = properties.frameY ?? 0;
    }

    update(deltaTime) {

    }

    draw(ctx) {
        if (!this.spriteName) return;

        spriteManager.drawSprite(
            ctx,
            this.spriteName,
            this.frameX,
            this.frameY,
            this.x - this.width / 2,
            this.y - this.height / 2,
            this.width,
            this.height
        );
    }
}

export default Entity;
