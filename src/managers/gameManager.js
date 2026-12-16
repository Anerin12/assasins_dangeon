import mapManager from "./mapManager.js";
import Player from "../entity/player.js";
import Enemy from "../entity/enemy.js";
import Bonus from "../entity/bonus.js";
import Exit from "../entity/exit.js";

class GameManager {
    constructor() {
        this.entities = [];
        this.player = null;

        this.factory = {
          Player: Player,
          Enemy: Enemy,
          Bonus: Bonus,
          Exit: Exit
        }

        this.isPlaying = false;
        this.lastTime = 0;
        this.animationId = null;

        this.canvas = null;
        this.ctx = null;

        // Сохраняем контекст this для callback
        this.loop = this.loop.bind(this);
    }

    init(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");

        if (!this.ctx) {
            throw new Error("Не удалось получить Canvas 2D context");
        }
    }

    play() {
        if (this.isPlaying) return;

        this.isPlaying = true;
        this.lastTime = performance.now();

        this.animationId = requestAnimationFrame(this.loop);
    }

    pause() {
        this.isPlaying = false;

        if (this.animationId !== null) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }

    loop(timestamp) {
        if (!this.isPlaying) return;

        // Время между кадрами в секундах
        let deltaTime = (timestamp - this.lastTime) / 1000;

        // Ограничиваем скачок времени после задержки вкладки
        deltaTime = Math.min(deltaTime, 0.05);

        this.lastTime = timestamp;

        this.update(deltaTime);
        this.draw();

        if (this.isPlaying) {
            this.animationId = requestAnimationFrame(this.loop);
        }
    }

    update(deltaTime) {
        // Обновление игровых объектов
        for (const entity of this.entities) {
            entity.update?.(deltaTime);
        }

        // Здесь позднее добавим:
        // - обработку физики;
        // - перемещение игрока;
        // - поиск пути BFS для врагов;
        // - обработку атак и столкновений.
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        mapManager.draw(this.ctx);

        for (const entity of this.entities) {
            entity.draw(this.ctx);
        }
    }

  createEntitiesFromMap(mapData) {
    this.entities = [];
    this.player = null;

    for (const layer of mapData.layers) {
      if (layer.type !== "objectgroup" || !layer.visible) {
        continue;
      }

      for (const object of layer.objects) {
        const type = object.class || object.type;
        const Constructor = this.factory[type];

        if (!Constructor) {
          console.warn("Неизвестный тип объекта: ", type);
          continue;
        }

        const properties = {};

        for (const property of object.properties ?? []) {
          properties[property.name] = property.value;
        }

        const entity = new Constructor(object.x, object.y, { ...properties, name: object.name, objectId: object.id, rotation: object.rotation });
        this.entities.push(entity);

        if (type === "Player") {
          if (this.player) {
            throw new Error("На карте обноружено несколько игроков");
          }
          this.player = entity;
        }

      }
    }

    if (!this.player) {
            throw new Error("На карте не найден Player");
    }
  }
}

const gameManager = new GameManager();

export default gameManager;
