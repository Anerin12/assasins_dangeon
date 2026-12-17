import spriteManager from "../managers/spriteManager.js";
import physicManager from "../managers/physicManager.js";
import { registry } from "../managers/registry.js";
import { WALK_FRAMES } from "../config/constants.js";

/** Направление движения по вектору `move_x`/`move_y` (п. 3.1 УП). */
export function directionName(moveX, moveY) {
    if (moveY < 0) {
        return "up";
    }

    if (moveY > 0) {
        return "down";
    }

    if (moveX < 0) {
        return "left";
    }

    if (moveX > 0) {
        return "right";
    }

    return "down";
}

/**
 * Базовый объект игры (п. 3.1 учебного пособия).
 *
 * Поля и методы повторяют описанные в книге: уникальное имя, координаты
 * и размеры в пикселах, вектор движения, скорость, время жизни, а также
 * `update`, `draw`, `onTouchEntity`, `onTouchMap`, `kill` и `fire`.
 *
 * Отличие от пособия одно: объекты описаны классами, а не через
 * `Object.create` и `Entity.extend`. Поля остались те же, а наследование
 * и значения по умолчанию берёт на себя язык.
 */
export default class Entity {
    constructor() {
        this.name = "";
        this.kind = "entity";

        this.pos_x = 0;      // левый верхний угол
        this.pos_y = 0;
        this.size_x = 32;
        this.size_y = 32;

        this.move_x = 0;     // -1, 0 или 1
        this.move_y = 0;
        this.speed = 2;

        this.lifetime = 100;
        this.spriteName = "";
        this.frame = 1;          // номер кадра, начиная с единицы
        this.frameCount = WALK_FRAMES;
        this.facing = "down";
    }

    /** Центр объекта — по нему проверяется проходимость блока. */
    get centerX() {
        return this.pos_x + this.size_x / 2;
    }

    get centerY() {
        return this.pos_y + this.size_y / 2;
    }

    /** Позиция в координатах блока карты. */
    get tileX() {
        return Math.floor(this.centerX / 16);
    }

    get tileY() {
        return Math.floor(this.centerY / 16);
    }

    /** По умолчанию объект просто двигается. */
    update() {
        physicManager.update(this);
    }

    /** Следующий кадр анимации — по кругу, от 1 до `frameCount`. */
    nextFrame() {
        this.frame = this.frame >= this.frameCount ? 1 : this.frame + 1;
    }

    /**
     * По умолчанию рисуется спрайт, имя которого задал объект.
     *
     * Кадр кладётся по центру объекта и прижимается к его низу — «к ногам»,
     * как это принято в играх с видом сверху. Персонажи набора выше своего
     * объекта (16×28 при объекте 16×16), поэтому голова выступает вверх, а
     * низ кадра совпадает с низом объекта.
     */
    draw(ctx) {
        if (this.spriteName === "") {
            return;
        }

        const sprite = spriteManager.getSprite(this.spriteName);

        // Атлас ещё не загружен — рисуем как умеем, координаты объекта.
        if (sprite === null) {
            spriteManager.drawSprite(ctx, this.spriteName, this.pos_x, this.pos_y);

            return;
        }

        spriteManager.drawSprite(
            ctx,
            this.spriteName,
            this.pos_x + (this.size_x - sprite.w) / 2,
            this.pos_y + this.size_y - sprite.h
        );
    }

    /** Столкновение с другим объектом — разбирает наследник. */
    onTouchEntity() {}

    /** Столкновение с непроходимым блоком — разбирает наследник. */
    onTouchMap() {}

    /** Объект оказался на шипах — разбирает наследник. */
    onTouchTrap() {}

    /** Уничтожение ставится в очередь, чтобы не портить перебор массива. */
    kill() {
        registry.kill(this);
    }

    fire() {}
}