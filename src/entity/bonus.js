import Entity from "./entity.js";
import { registry } from "../managers/registry.js";
import soundManager from "../managers/soundManager.js";
import { SOUNDS } from "../config/constants.js";

/**
 * Виды бонусов. Внешний вид и эффект выбираются по номеру в имени объекта
 * (`bonus_1`, `bonus_2`, …), потому что в Tiled у всех один тип — `Bonus`.
 */
const VARIANTS = {
    heal: { sprite: "bonus_heal", score: 10 },
    score: { sprite: "bonus_score", score: 50 },
    key: { sprite: "bonus_key", score: 25 },
    speed: { sprite: "bonus_speed", score: 15 }
};

const ORDER = ["key", "heal", "score", "speed"];

export default class Bonus extends Entity {
    constructor() {
        super();

        this.kind = "bonus";
        this.size_x = 24;
        this.size_y = 24;
        this.spriteName = "bonus_heal";
    }

    get variant() {
        const number = Number(this.name.replace(/\D/g, ""));
        const index = Number.isFinite(number) && number > 0 ? number - 1 : 0;

        return ORDER[index % ORDER.length];
    }

    update() {
        this.spriteName = VARIANTS[this.variant].sprite;
    }

    /** Применяет эффект к игроку и исчезает. */
    applyTo(player) {
        const variant = this.variant;

        if (variant === "heal") {
            player.lifetime = Math.min(player.maxLifetime, player.lifetime + 30);
        } else if (variant === "key") {
            player.keys += 1;
        } else if (variant === "speed") {
            player.speed = Math.min(player.speed + 1, 8);
        }

        registry.addScore(VARIANTS[variant].score);
        soundManager.play(SOUNDS.pickup);
        this.kill();

        return variant;
    }
}