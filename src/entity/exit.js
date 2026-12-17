import Entity from "./entity.js";

/** Выход с уровня: дверь набора тайлов, закрытая и открытая. */
export default class Exit extends Entity {
    constructor() {
        super();

        this.kind = "exit";
        this.size_x = 32;
        this.size_y = 32;
        this.frameCount = 2;
        this.spriteName = "exit_1";
    }

    update() {
        this.nextFrame();
        this.spriteName = `exit_${this.frame}`;
    }
}