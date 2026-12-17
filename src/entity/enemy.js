import Entity, { directionName } from "./entity.js";
import physicManager from "../managers/physicManager.js";
import mapManager from "../managers/mapManager.js";
import soundManager from "../managers/soundManager.js";
import { findPath } from "../ai/pathfinding.js";
import { registry } from "../managers/registry.js";
import { SOUNDS } from "../config/constants.js";

const STYLES = ["skeleton", "goblin", "ghost"];

/**
 * Противник с поиском пути.
 *
 * Раз в несколько тактов враг перестраивает маршрут до игрока (BFS по сетке)
 * и идёт по нему. Если игрок дальше радиуса видимости, маршрут сбрасывается
 * и враг остаётся на месте.
 */
export default class Enemy extends Entity {
    constructor() {
        super();

        this.kind = "enemy";
        this.size_x = 32;
        this.size_y = 32;
        this.speed = 2;

        this.lifetime = 60;
        this.damage = 10;

        this.sight = 12;        // радиус обнаружения в блоках
        this.repathDelay = 4;   // как часто пересчитывать маршрут, в тактах
        this.repathIn = 0;

        this.path = [];
        this.state = "patrol";

        this.spriteName = "enemy_skeleton_down_1";
    }

    /**
     * Внешний вид выбирается по номеру в имени: `enemy_1`, `enemy_2`, …
     * Так на карте оказываются противники трёх видов, хотя тип в Tiled
     * у них один — `Enemy`.
     */
    get style() {
        const number = Number(this.name.replace(/\D/g, ""));
        const index = Number.isFinite(number) && number > 0 ? number - 1 : 0;

        return STYLES[index % STYLES.length];
    }

    update() {
        if (this.lifetime <= 0) {
            return;
        }

        this.repathIn -= 1;

        if (this.repathIn <= 0) {
            this.planPath();
            this.repathIn = this.repathDelay;
        }

        this.followPath();

        const moving = this.move_x !== 0 || this.move_y !== 0;

        if (moving) {
            this.facing = directionName(this.move_x, this.move_y);
            this.frame = this.frame === 1 ? 2 : 1;
        } else {
            this.frame = 1;
        }

        this.spriteName = `enemy_${this.style}_${this.facing}_${this.frame}`;

        physicManager.update(this);
    }

    /** Пересчитывает маршрут до игрока. */
    planPath() {
        const player = registry.player();

        this.move_x = 0;
        this.move_y = 0;

        if (player === null || player.lifetime <= 0) {
            this.path = [];
            this.state = "patrol";

            return;
        }

        const distance =
            Math.abs(player.tileX - this.tileX) + Math.abs(player.tileY - this.tileY);

        if (distance > this.sight) {
            this.path = [];
            this.state = "patrol";

            return;
        }

        const path = findPath(
            mapManager.getSolidGrid(),
            { x: this.tileX, y: this.tileY },
            { x: player.tileX, y: player.tileY }
        );

        this.path = path ?? [];
        this.state = this.path.length > 0 ? "chase" : "patrol";
    }

    /** Делает один шаг по маршруту. */
    followPath() {
        this.move_x = 0;
        this.move_y = 0;

        if (this.path.length === 0) {
            return;
        }

        // Блок считается пройденным, когда центр объекта оказался в нём.
        while (
            this.path.length > 0 &&
            this.path[0].x === this.tileX &&
            this.path[0].y === this.tileY
        ) {
            this.path.shift();
        }

        if (this.path.length === 0) {
            return;
        }

        const next = this.path[0];

        if (next.x !== this.tileX) {
            this.move_x = Math.sign(next.x - this.tileX);
        } else if (next.y !== this.tileY) {
            this.move_y = Math.sign(next.y - this.tileY);
        }
    }

    hurt(amount) {
        this.lifetime -= amount;

        if (this.lifetime <= 0) {
            this.lifetime = 0;
            registry.addScore(50);
            soundManager.play(SOUNDS.enemyDown);
            this.kill();
        }
    }

    onTouchEntity(other) {
        if (other.kind === "player") {
            other.hurt(this.damage);
        }
    }
}