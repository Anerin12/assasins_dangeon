import Entity, { directionName } from "./entity.js";
import physicManager from "../managers/physicManager.js";
import { registry } from "../managers/registry.js";
import soundManager from "../managers/soundManager.js";
import { SOUNDS, TRAP_DAMAGE, TRAP_REPEAT } from "../config/constants.js";

export default class Player extends Entity {
    constructor() {
        super();

        this.kind = "player";

        // Объект равен одному блоку карты: кадр персонажа — 16×28, и его низ
        // совпадает с низом объекта (см. `Entity.draw`).
        this.size_x = 16;
        this.size_y = 16;
        this.speed = 4;

        this.lifetime = 100;
        this.maxLifetime = 100;
        this.keys = 0;
        this.damageCooldown = 0;
        this.fireCooldown = 0;

        this.onTrap = false;   // стоит ли игрок на шипах прямо сейчас
        this.trapTile = null;  // блок шипов, с которого получен урон
        this.trapRepeat = 0;   // тактов до повторного урона на том же блоке

        this.spriteName = "player_down_1";
    }

    update() {
        const moving = this.move_x !== 0 || this.move_y !== 0;

        if (moving) {
            this.facing = directionName(this.move_x, this.move_y);
        }

        // Пока объект двигается, кадры цикла ходьбы идут по кругу.
        if (moving) {
            this.nextFrame();
        } else {
            this.frame = 1;
        }

        this.spriteName = `player_${this.facing}_${this.frame}`;

        if (this.fireCooldown > 0) {
            this.fireCooldown -= 1;
        }

        // Пауза после урона обязана истекать, иначе игрок становится
        // неуязвимым после первого же попадания.
        if (this.damageCooldown > 0) {
            this.damageCooldown -= 1;
        }

        // Физика сообщит о шипах под ногами, если они там есть.
        this.onTrap = false;
        physicManager.update(this);

        if (!this.onTrap) {
            this.trapTile = null;
        }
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

    /**
     * Шипы из слоя `trap`.
     *
     * Вход на новый блок шипов ранит сразу, а пока игрок стоит на том же
     * блоке — раз в `TRAP_REPEAT` тактов. Общая пауза после урона
     * (`damageCooldown`) здесь не применяется: иначе шаг с одних шипов
     * на другие не наносил бы урона.
     */
    onTouchTrap() {
        this.onTrap = true;

        const tile = `${this.tileX}:${this.tileY}`;

        if (this.trapTile !== tile) {
            this.trapTile = tile;
            this.trapRepeat = TRAP_REPEAT;
            this.hurtByTrap();

            return;
        }

        this.trapRepeat -= 1;

        if (this.trapRepeat <= 0) {
            this.trapRepeat = TRAP_REPEAT;
            this.hurtByTrap();
        }
    }

    /** Урон от шипов: без общей паузы, её роль играет счётчик блока. */
    hurtByTrap() {
        this.lifetime -= TRAP_DAMAGE;
        soundManager.play(SOUNDS.trap);

        if (this.lifetime <= 0) {
            this.lifetime = 0;
            registry.playerDied();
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