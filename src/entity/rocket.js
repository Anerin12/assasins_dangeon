import Entity, { directionName } from "./entity.js";
import physicManager from "../managers/physicManager.js";

/** Снаряд игрока: летит, пока не встретит противника или стену. */
export default class Rocket extends Entity {
    constructor() {
        super();

        this.kind = "rocket";
        this.size_x = 16;
        this.size_y = 16;
        this.speed = 6;
        this.damage = 25;
        this.lifetime = 40;

        this.spriteName = "rocket_up";
    }

    update() {
        this.spriteName = `rocket_${directionName(this.move_x, this.move_y)}`;

        this.lifetime -= 1;

        if (this.lifetime <= 0) {
            this.kill();
            return;
        }

        physicManager.update(this);
    }

    onTouchEntity(other) {
        if (other.kind === "enemy") {
            other.hurt(this.damage);
        }

        this.kill();
    }

    onTouchMap() {
        this.kill();
    }
}