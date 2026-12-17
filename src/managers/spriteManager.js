import mapManager from "./mapManager.js";

/**
 * Менеджер спрайтов (п. 3.2 учебного пособия).
 *
 * Работает с атласом: одним изображением, внутри которого упакованы все кадры,
 * и JSON-описанием в формате JSON-TPHASH. Кадр выбирается по имени, а не по
 * номеру строки и столбца — так имя спрайта может зависеть от направления
 * движения (`player_left_1`), как и советует пособие.
 *
 * Поля повторяют описанные в п. 3.2: `image`, `sprites`, `imgLoaded`,
 * `jsonLoaded`.
 */

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();

        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Не удалось загрузить изображение: ${src}`));

        image.src = src;
    });
}

class SpriteManager {
    constructor() {
        this.image = null;       // изображение атласа
        this.sprites = [];       // описания кадров: { name, x, y, w, h }
        this.imgLoaded = false;  // изображение загружено
        this.jsonLoaded = false; // описание разобрано
    }

    reset() {
        this.image = null;
        this.sprites = [];
        this.imgLoaded = false;
        this.jsonLoaded = false;
    }

    /**
     * Загружает атлас: описание и изображение.
     *
     * В пособии загрузка идёт через `XMLHttpRequest` с проверкой готовности
     * внутри `drawSprite`; здесь тот же порядок выражен через `async/await`,
     * а флаги выставляются по завершении.
     */
    async loadAtlas(atlasJson, atlasImg) {
        this.reset();

        const response = await fetch(atlasJson);

        if (!response.ok) {
            throw new Error(`Не удалось загрузить атлас: ${atlasJson}`);
        }

        this.parseAtlas(await response.text());
        this.image = await loadImage(atlasImg);
        this.imgLoaded = true;

        return this.sprites;
    }

    /**
     * Разбирает JSON-описание атласа.
     *
     * В описании у каждого кадра есть объект `frame` с координатами внутри
     * изображения — их и запоминаем. Поворот и обрезка кадров
     * (`rotated`, `trimmed`) в пособии не обрабатываются и здесь тоже.
     */
    parseAtlas(atlasJson) {
        const atlas = typeof atlasJson === "string" ? JSON.parse(atlasJson) : atlasJson;

        this.sprites = Object.entries(atlas.frames).map(([name, description]) => ({
            name,
            x: description.frame.x,
            y: description.frame.y,
            w: description.frame.w,
            h: description.frame.h
        }));

        this.jsonLoaded = true;

        return this.sprites;
    }

    /** Кадр по имени или `null`, если такого кадра в атласе нет. */
    getSprite(name) {
        return this.sprites.find(sprite => sprite.name === name) ?? null;
    }

    /**
     * Рисует кадр в координатах карты.
     *
     * Спрайт, оказавшийся за пределами видимой области, пропускается —
     * проверка и сдвиг на `view` берутся из п. 3.2 УП.
     */
    drawSprite(ctx, name, x, y) {
        const sprite = this.getSprite(name);

        if (sprite === null) {
            console.warn(`Спрайт не найден в атласе: ${name}`);
            return;
        }

        if (!mapManager.isVisible(x, y, sprite.w, sprite.h)) {
            return;
        }

        ctx.drawImage(
            this.image,
            sprite.x,
            sprite.y,
            sprite.w,
            sprite.h,
            x - mapManager.view.x,
            y - mapManager.view.y,
            sprite.w,
            sprite.h
        );
    }
}

const spriteManager = new SpriteManager();

export default spriteManager;