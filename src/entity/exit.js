import Entity from "./entity.js";

/** Выход с уровня: два кадра мерцания, как и остальные объекты. */
export default class Exit extends Entity {
    constructor() {
        super();

        this.kind = "exit";
        this.size_x = 32;
        this.size_y = 32;
        this.spriteName = "exit_1";
    }

    update() {
        this.frame = this.frame === 1 ? 2 : 1;
        this.spriteName = `exit_${this.frame}`;
    }
}