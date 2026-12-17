import mapManager from "./mapManager.js";
import spriteManager from "./spriteManager.js";
import eventsManager from "./eventsManager.js";
import soundManager from "./soundManager.js";
import recordManager from "./recordManager.js";
import { registry } from "./registry.js";
import hud from "../ui/hud.js";

import Player from "../entity/player.js";
import Enemy from "../entity/enemy.js";
import Bonus from "../entity/bonus.js";
import Exit from "../entity/exit.js";
import Rocket from "../entity/rocket.js";

import { ATLAS, ACTIONS, SOUNDS, TICK_MS, WORLD_SCALE } from "../config/constants.js";
import { LEVELS } from "../config/levels.js";

/**
 * Менеджер игры (глава 6 учебного пособия).
 *
 * Поля повторяют книгу: `factory`, `entities`, `fireNum`, `player`,
 * `laterKill`. Сверх пособия добавлено состояние партии (`score`, `lives`,
 * `levelIndex`, `state`) — очков, жизней и уровней в книге нет, а задание
 * их требует.
 *
 * Главный цикл, как в п. 6 УП, идёт через `setInterval(updateWorld, 100)`:
 * шаг фиксирован, физика детерминирована. Отдельного `requestAnimationFrame`
 * нет — именно так устроено пособие.
 */
class GameManager {
    constructor() {
        // Фабрика объектов: ключ совпадает с типом объекта в Tiled.
        this.factory = { Player, Enemy, Bonus, Exit, Rocket };

        this.entities = [];
        this.fireNum = 0;
        this.player = null;
        this.laterKill = [];

        this.score = 0;
        this.lives = 3;
        this.levelIndex = 0;
        this.state = "menu"; // menu | loading | playing | paused | dead | won
        this.message = "";
        this.messageTicks = 0;

        this.intervalId = null;
        this.canvas = null;
        this.ctx = null;

        this.levelStart = { x: 0, y: 0 };
        this.pendingNextLevel = false;
        this.pendingRestart = false;
        this.onStateChange = null;

        this.loop = this.loop.bind(this);

        this.#syncRegistry();
    }

    /**
     * Связывает объекты игры с менеджером через посредника.
     *
     * Прямой импорт `gameManager` из объектов дал бы цикл
     * `entity → gameManager → player → entity`, в котором класс игрока
     * наследуется от ещё не инициализированного `Entity`.
     */
    #syncRegistry() {
        registry.entities = this.entities;
        registry.player = () => this.player;
        registry.kill = obj => this.kill(obj);
        registry.addScore = amount => this.addScore(amount);
        registry.createEntity = type => this.createEntity(type);
        registry.initPlayer = obj => this.initPlayer(obj);
        registry.nextFireNum = () => {
            this.fireNum += 1;

            return this.fireNum;
        };
        registry.playerDied = () => this.playerDied();
        registry.completeLevel = () => this.tryCompleteLevel();
    }

    // --- инициализация и загрузка --------------------------------------

    init(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");

        if (!this.ctx) {
            throw new Error("Не удалось получить Canvas 2D context");
        }

        return this;
    }

    /** Порядок загрузки из п. 6 УП: карта, атлас, фабрика, объекты, события. */
    async loadAll(levelIndex = 0) {
        this.#setState("loading");

        eventsManager.setup(this.canvas);
        soundManager.init();
        soundManager.configure({
            listener: () => this.player,
            view: mapManager.view
        });

        await soundManager.loadArray(Object.values(SOUNDS));
        await spriteManager.loadAtlas(ATLAS.json, ATLAS.image);
        await this.loadLevel(levelIndex);

        return this;
    }

    /** Загружает уровень по номеру в списке `LEVELS`. */
    async loadLevel(index) {
        const level = LEVELS[index];

        if (level === undefined) {
            throw new Error(`Нет уровня с номером ${index + 1}`);
        }

        this.levelIndex = index;
        this.entities.length = 0;
        this.fireNum = 0;
        this.laterKill = [];
        this.player = null;

        // Камера видит столько логических пикселов, сколько помещается на
        // холсте при текущем масштабе отрисовки (см. `WORLD_SCALE`).
        mapManager.view = {
            x: 0,
            y: 0,
            w: Math.floor(this.canvas.width / WORLD_SCALE),
            h: Math.floor((this.canvas.height - hud.height) / WORLD_SCALE)
        };

        await mapManager.loadMap(level.map);
        mapManager.parseEntities();

        if (this.player !== null) {
            this.levelStart = { x: this.player.pos_x, y: this.player.pos_y };
            mapManager.centerAt(this.player.centerX, this.player.centerY);
        }

        this.#setState("playing");

        return level;
    }

    initPlayer(obj) {
        this.player = obj;
    }

    kill(obj) {
        this.laterKill.push(obj);
    }

    /** Создаёт объект по имени типа из фабрики. */
    createEntity(type) {
        const Constructor = this.factory[type];

        if (Constructor === undefined) {
            return null;
        }

        return new Constructor();
    }

    // --- состояние партии ----------------------------------------------

    addScore(amount) {
        this.score += amount;

        return this.score;
    }

    setMessage(text, ticks = 15) {
        this.message = text;
        this.messageTicks = ticks;
    }

    playerDied() {
        if (this.state !== "playing") {
            return;
        }

        this.lives -= 1;
        soundManager.play(SOUNDS.hurt);

        if (this.lives <= 0) {
            this.#finish(false);

            return;
        }

        this.setMessage("Вы ранены", 10);
        this.#respawn();
    }

    /**
     * Попытка выйти с уровня. Дверь выхода требует ключ — так выполняется
     * требование о «препятствиях» и взаимодействии с бонусами.
     */
    tryCompleteLevel() {
        if (this.state !== "playing") {
            return false;
        }

        if ((this.player?.keys ?? 0) < 1) {
            this.setMessage("Нужен ключ, чтобы открыть выход", 12);

            return false;
        }

        this.setMessage("Уровень пройден", 10);
        this.pendingNextLevel = true;

        return true;
    }

    restart() {
        this.score = 0;
        this.lives = 3;
        this.levelIndex = 0;
        this.pendingRestart = true;
    }

    // --- цикл -----------------------------------------------------------

    play() {
        if (this.intervalId !== null) {
            return;
        }

        this.intervalId = setInterval(this.loop, TICK_MS);
    }

    stop() {
        if (this.intervalId !== null) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
    }

    pause() {
        if (this.state === "playing") {
            this.#setState("paused");
        }
    }

    resume() {
        if (this.state === "paused") {
            this.#setState("playing");
        }
    }

    togglePause() {
        if (this.state === "playing") {
            this.pause();
        } else if (this.state === "paused") {
            this.resume();
        }

        return this.state;
    }

    loop() {
        if (this.state !== "playing") {
            return;
        }

        this.update();
        this.draw();

        if (this.pendingNextLevel) {
            this.pendingNextLevel = false;
            this.#advanceLevel();
        }

        if (this.pendingRestart) {
            this.pendingRestart = false;
            this.#restartGame();
        }
    }

    /**
     * Один такт: ввод, обновление объектов, отложенное удаление, камера.
     * Ввод читается из `eventsManager.action` — как в п. 6 УП.
     */
    update() {
        if (this.player === null) {
            return;
        }

        this.player.move_x = 0;
        this.player.move_y = 0;

        if (eventsManager.action[ACTIONS.UP]) {
            this.player.move_y = -1;
        }

        if (eventsManager.action[ACTIONS.DOWN]) {
            this.player.move_y = 1;
        }

        if (eventsManager.action[ACTIONS.LEFT]) {
            this.player.move_x = -1;
        }

        if (eventsManager.action[ACTIONS.RIGHT]) {
            this.player.move_x = 1;
        }

        if (eventsManager.action[ACTIONS.FIRE]) {
            this.player.fire();
        }

        for (const entity of this.entities) {
            try {
                entity.update();
            } catch (error) {
                // Один сломанный объект не должен останавливать игру (п. 6 УП).
                console.warn(`Ошибка обновления ${entity.name}:`, error);
            }
        }

        this.#processKills();

        mapManager.centerAt(this.player.centerX, this.player.centerY);

        if (this.messageTicks > 0) {
            this.messageTicks -= 1;

            if (this.messageTicks === 0) {
                this.message = "";
            }
        }
    }

    draw() {
        const { ctx, canvas } = this;

        if (ctx === null) {
            return;
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Мир рисуется в масштабе и начинается под полосой индикаторов:
        // координаты объектов остаются в блоках по 16 пикселов, а холст
        // растягивает их до размера экрана. Сглаживание выключено, иначе
        // пиксельная графика «мылится».
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.setTransform(WORLD_SCALE, 0, 0, WORLD_SCALE, 0, hud.height);
        ctx.beginPath();
        ctx.rect(
            0,
            0,
            canvas.width / WORLD_SCALE,
            (canvas.height - hud.height) / WORLD_SCALE
        );
        ctx.clip();

        mapManager.draw(ctx);

        for (const entity of this.entities) {
            entity.draw(ctx);
        }

        ctx.restore();

        hud.draw(ctx, this.hudState());
    }

    hudState() {
        return {
            player: this.player,
            score: this.score,
            lives: this.lives,
            levelIndex: this.levelIndex,
            levelTitle: LEVELS[this.levelIndex]?.title ?? "",
            levels: LEVELS.length,
            keys: this.player?.keys ?? 0,
            message: this.message
        };
    }

    // --- внутреннее -----------------------------------------------------

    #processKills() {
        if (this.laterKill.length === 0) {
            return;
        }

        for (const dead of this.laterKill) {
            const index = this.entities.indexOf(dead);

            if (index !== -1) {
                this.entities.splice(index, 1);
            }
        }

        this.laterKill.length = 0;
    }

    #respawn() {
        if (this.player === null) {
            return;
        }

        this.player.lifetime = this.player.maxLifetime;
        this.player.keys = 0;
        this.player.pos_x = this.levelStart.x;
        this.player.pos_y = this.levelStart.y;
        this.player.move_x = 0;
        this.player.move_y = 0;
        this.player.damageCooldown = 10;
    }

    async #advanceLevel() {
        if (this.levelIndex + 1 >= LEVELS.length) {
            this.#finish(true);

            return;
        }

        this.#setState("loading");

        try {
            await this.loadLevel(this.levelIndex + 1);
            soundManager.play(SOUNDS.exit);
        } catch (error) {
            console.error("Не удалось загрузить уровень:", error);
            this.#finish(false);
        }
    }

    async #restartGame() {
        this.#setState("loading");
        this.score = 0;
        this.lives = 3;

        try {
            await this.loadLevel(0);
        } catch (error) {
            console.error("Не удалось перезапустить игру:", error);
            this.#finish(false);
        }
    }

    #finish(won) {
        this.#setState(won ? "won" : "dead");
        this.stop();
        soundManager.play(won ? SOUNDS.win : SOUNDS.gameOver);
    }

    #setState(state) {
        this.state = state;
        this.onStateChange?.(state, this.hudState());
    }
}

const gameManager = new GameManager();

export default gameManager;