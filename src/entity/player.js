import Entity, { directionName } from "./entity.js";
import physicManager from "../managers/physicManager.js";
import { registry } from "../managers/registry.js";
import soundManager from "../managers/soundManager.js";
import { SOUNDS, TRAP_DAMAGE } from "../config/constants.js";

export default class Player extends Entity {
    constructor() {
        super();

        this.kind = "player";
        this.size_x = 32;
        this.size_y = 32;
        this.speed = 4;

        this.lifetime = 100;
        this.maxLifetime = 100;
        this.keys = 0;
        this.damageCooldown = 0;
        this.fireCooldown = 0;

        this.spriteName = "player_down_1";
    }

    update() {
        const moving = this.move_x !== 0 || this.move_y !== 0;

        if (moving) {
            this.facing = directionName(this.move_x, this.move_y);
        }

        // Два кадра шага: пока объект двигается, они чередуются.
        if (moving) {
            this.frame = this.frame === 1 ? 2 : 1;
        } else {
            this.frame = 1;
        }

        this.spriteName = `player_${this.facing}_${this.frame}`;

        if (this.fireCooldown > 0) {
            this.fireCooldown -= 1;
        }

        physicManager.update(this);
    }

    /** Выстрел в сторону взгляда: снаряд появляется у края объекта. */
    fire() {
        if (this.fireCooldown > 0) {
            return null;
        }

        const rocket = registry.createEntity("Rocket");

        if (rocket === null) {
            return null;
        }

        // Направление берётся из движения, а стоя на месте — из взгляда.
        let stepX = this.move_x;
        let stepY = this.move_y;

        if (stepX === 0 && stepY === 0) {
            const facing = {
                up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]
            }[this.facing];

            stepX = facing[0];
            stepY = facing[1];
        }

        this.fireCooldown = 3;
        rocket.name = `rocket${registry.nextFireNum()}`;
        rocket.move_x = stepX;
        rocket.move_y = stepY;

        // Снаряд появляется за краем игрока: если выпустить его из центра,
        // он в тот же такт столкнётся с самим игроком и исчезнет.
        const distance = this.size_x / 2 + rocket.size_x / 2;

        rocket.pos_x = this.centerX + stepX * distance - rocket.size_x / 2;
        rocket.pos_y = this.centerY + stepY * distance - rocket.size_y / 2;

        registry.entities.push(rocket);
        soundManager.play(SOUNDS.fire);

        return rocket;
    }

    /**
     * Урон с короткой паузой, чтобы не терять здоровье за такт.
     * Возвращает `true`, если урон действительно прошёл.
     */
    hurt(amount) {
        if (this.damageCooldown > 0) {
            return false;
        }

        this.damageCooldown = 6;
        this.lifetime -= amount;

        if (this.lifetime <= 0) {
            this.lifetime = 0;
            registry.playerDied();
        }

        return true;
    }

    /** Шипы из слоя `trap`: урон с той же паузой, что и от противника. */
    onTouchTrap() {
        if (this.hurt(TRAP_DAMAGE)) {
            soundManager.play(SOUNDS.trap);
        }
    }

    onTouchEntity(other) {
        if (other.kind === "enemy") {
            this.hurt(other.damage);
            return;
        }

        if (other.kind === "bonus") {
            other.applyTo(this);
            return;
        }

        if (other.kind === "exit") {
            registry.completeLevel();
        }
    }
}