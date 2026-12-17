import { LAYERS, SOLID_LAYERS, TILE_EMPTY } from "../config/constants.js";
import { parseTileset } from "./tilesetReader.js";
import { buildGrid } from "../ai/pathfinding.js";
import { registry } from "./registry.js";

/**
 * Менеджер карты (глава 2 учебного пособия).
 *
 * Поля повторяют описанные в п. 2.2: `mapData`, `xCount`, `yCount`, `tSize`,
 * `mapSize`, `tilesets`, признаки загрузки и видимая область `view`.
 *
 * Отличие от пособия одно: вместо единственного слоя `tLayer` хранятся все
 * тайловые слои в `tLayers` (это упражнение 1 к главе 2). Карта уровней
 * содержит шесть слоёв — пол, две стены, дверь, ловушки и призы, — и
 * проходимость нужно проверять по конкретному слою.
 *
 * Файлы `.tsx` читаются отдельно: Tiled 1.12 выносит описания наборов блоков
 * из карты, тогда как в пособии они встроены в JSON.
 */

/** Загружает изображение и разрешается, когда оно готово к отрисовке. */
function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();

        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Не удалось загрузить изображение: ${src}`));

        image.src = src;
    });
}

class MapManager {
    constructor() {
        this.mapData = null;          // разобранный JSON карты
        this.tLayers = new Map();     // тайловые слои по именам
        this.xCount = 0;              // блоков по горизонтали
        this.yCount = 0;              // блоков по вертикали
        this.tSize = { x: 0, y: 0 };  // размер блока в пикселах
        this.mapSize = { x: 0, y: 0 };// размер карты в пикселах
        this.tilesets = [];           // описания наборов блоков
        this.imgLoadCount = 0;        // сколько изображений загружено
        this.imgLoaded = false;       // все изображения загружены
        this.jsonLoaded = false;      // описание карты разобрано

        // Видимая область: координаты левого верхнего угла и размеры.
        this.view = { x: 0, y: 0, w: 0, h: 0 };

        this.solidGrid = null;        // кэш сетки проходимости для поиска пути
    }

    /** Возвращает менеджер в исходное состояние перед загрузкой новой карты. */
    reset() {
        this.mapData = null;
        this.tLayers = new Map();
        this.xCount = 0;
        this.yCount = 0;
        this.tSize = { x: 0, y: 0 };
        this.mapSize = { x: 0, y: 0 };
        this.tilesets = [];
        this.imgLoadCount = 0;
        this.imgLoaded = false;
        this.jsonLoaded = false;
        this.solidGrid = null;
    }

    /**
     * Загружает карту и все её наборы блоков.
     *
     * В пособии (п. 2.2) загрузка идёт через `XMLHttpRequest` и вызывается
     * синхронно с проверками готовности внутри `draw`. Здесь тот же порядок
     * выражен через `async/await`: к моменту завершения промиса карта и
     * изображения готовы, а флаги `jsonLoaded` и `imgLoaded` выставлены.
     */
    async loadMap(path) {
        this.reset();

        const response = await fetch(path);

        if (!response.ok) {
            throw new Error(`Не удалось загрузить карту: ${path}`);
        }

        this.parseMap(await response.json());
        await this.loadTilesets(path);

        return this.mapData;
    }

    /**
     * Разбирает описание карты: размеры, размер блока, слои.
     * Принимает и строку JSON, и уже разобранный объект.
     */
    parseMap(json) {
        this.mapData = typeof json === "string" ? JSON.parse(json) : json;

        this.xCount = this.mapData.width;
        this.yCount = this.mapData.height;
        this.tSize.x = this.mapData.tilewidth;
        this.tSize.y = this.mapData.tileheight;
        this.mapSize.x = this.xCount * this.tSize.x;
        this.mapSize.y = this.yCount * this.tSize.y;

        this.tLayers = new Map();

        for (const layer of this.mapData.layers) {
            if (layer.type === "tilelayer") {
                this.tLayers.set(layer.name, layer);
            }
        }

        this.jsonLoaded = true;
        this.solidGrid = null;

        return this.mapData;
    }

    /**
     * Загружает наборы блоков, на которые ссылается карта.
     *
     * `mapPath` нужен, чтобы разрешить относительные пути внутри `.tsx`:
     * карта ссылается на файл набора, а тот — на своё изображение.
     */
    async loadTilesets(mapPath) {
        const mapUrl = new URL(mapPath, window.location.href);

        for (const info of this.mapData.tilesets) {
            if (!info.source) {
                throw new Error(
                    `Набор блоков ${info.firstgid} не ссылается на файл .tsx: ` +
                    "в Tiled нужно экспортировать карту с внешними наборами"
                );
            }

            const tilesetUrl = new URL(info.source, mapUrl);
            const response = await fetch(tilesetUrl.href);

            if (!response.ok) {
                throw new Error(`Не удалось загрузить Tileset: ${tilesetUrl.href}`);
            }

            const description = parseTileset(await response.text());
            const imageUrl = new URL(description.imageSource, tilesetUrl);
            const image = await loadImage(imageUrl.href);

            this.tilesets.push({
                firstgid: info.firstgid,
                name: description.name,
                image,
                tileWidth: description.tileWidth,
                tileHeight: description.tileHeight,
                columns: description.columns,
                tileCount: description.tileCount
            });

            this.imgLoadCount += 1;
        }

        this.tilesets.sort((a, b) => a.firstgid - b.firstgid);
        this.imgLoaded = true;
    }

    /**
     * Набор блоков, которому принадлежит блок с номером `gid`.
     *
     * Поиск идёт с конца: наборы упорядочены по возрастанию `firstgid`,
     * поэтому первый подходящий при обходе справа — искомый.
     */
    getTileset(gid) {
        for (let index = this.tilesets.length - 1; index >= 0; index -= 1) {
            if (this.tilesets[index].firstgid <= gid) {
                return this.tilesets[index];
            }
        }

        return null;
    }

    /**
     * Блок для отрисовки: изображение и координаты внутри него.
     *
     * Возвращает `null` для пустого блока и для блока, которому не нашлось
     * набора — вызывающий код просто пропускает такой блок.
     */
    getTile(gid) {
        if (gid === TILE_EMPTY) {
            return null;
        }

        const tileset = this.getTileset(gid);

        if (tileset === null) {
            return null;
        }

        const localId = gid - tileset.firstgid;

        return {
            img: tileset.image,
            px: (localId % tileset.columns) * tileset.tileWidth,
            py: Math.floor(localId / tileset.columns) * tileset.tileHeight
        };
    }

    /** Тайловый слой по имени или `null`, если такого слоя на карте нет. */
    getTileLayer(name) {
        return this.tLayers.get(name) ?? null;
    }

    /** Точка внутри карты? Координаты заданы в пикселах. */
    isInside(x, y) {
        return x >= 0 && y >= 0 && x < this.mapSize.x && y < this.mapSize.y;
    }

    /**
     * Попадает ли прямоугольник в видимую область (условие из п. 2.2 УП).
     * Блок виден, пока его левый верхний угол не правее и не ниже границы.
     */
    isVisible(x, y, width, height) {
        return !(
            x + width < this.view.x ||
            y + height < this.view.y ||
            x > this.view.x + this.view.w ||
            y > this.view.y + this.view.h
        );
    }

    /**
     * Номер блока в точке карты — по нему физика определяет, что перед
     * объектом. По умолчанию читается слой пола, как единственный слой
     * в п. 2.3 УП; остальные слои запрашиваются по имени.
     */
    getTilesetIdx(x, y, layerName = LAYERS.FLOOR) {
        if (!this.isInside(x, y)) {
            return TILE_EMPTY;
        }

        const layer = this.getTileLayer(layerName);

        if (layer === null) {
            return TILE_EMPTY;
        }

        const index =
            Math.floor(y / this.tSize.y) * this.xCount +
            Math.floor(x / this.tSize.x);

        return layer.data[index] ?? TILE_EMPTY;
    }

    /**
     * Препятствие ли в этой точке карты.
     * Возвращает слой и номер блока, чтобы физика могла передать их объекту.
     */
    solidTileAt(x, y) {
        for (const name of SOLID_LAYERS) {
            const gid = this.getTilesetIdx(x, y, name);

            if (gid !== TILE_EMPTY) {
                return { layer: name, gid };
            }
        }

        return null;
    }

    /** Препятствие ли в этой точке карты (стены; двери проверяются отдельно). */
    isSolidTile(x, y) {
        return this.solidTileAt(x, y) !== null;
    }

    /** Сетка проходимости для поиска пути; строится один раз на карту. */
    getSolidGrid() {
        if (this.solidGrid === null) {
            this.solidGrid = buildGrid(this);
        }

        return this.solidGrid;
    }

    /**
     * Создаёт объекты игры по слоям `objectgroup` (п. 2.3 УП).
     *
     * Тип объекта в Tiled совпадает с ключом фабрики `gameManager.factory`,
     * а имя `player` помечает управляемый объект. Объекты расставлены
     * точками, поэтому точка считается центром объекта — из неё вычисляется
     * левый верхний угол, с которым работает вся остальная логика.
     */
    parseEntities() {
        registry.entities.length = 0;
        registry.initPlayer(null);

        if (this.mapData === null) {
            return [];
        }

        for (const layer of this.mapData.layers) {
            if (layer.type !== "objectgroup" || layer.visible === false) {
                continue;
            }

            for (const object of layer.objects) {
                const type = object.class ?? object.type;
                const entity = registry.createEntity(type);

                if (entity === null) {
                    console.warn(`Неизвестный тип объекта: ${type}`);
                    continue;
                }

                entity.name = object.name ?? "";

                if (object.width) {
                    entity.size_x = object.width;
                }

                if (object.height) {
                    entity.size_y = object.height;
                }

                entity.pos_x = object.x - entity.size_x / 2;
                entity.pos_y = object.y - entity.size_y / 2;

                registry.entities.push(entity);

                if (entity.name === "player") {
                    registry.initPlayer(entity);
                }
            }
        }

        return registry.entities;
    }

    /**
     * Ставит камеру так, чтобы точка `(x, y)` оказалась в её центре.
     * У краёв карты камера прижимается, за пределы карты не выходит.
     */
    centerAt(x, y) {
        this.view.x = this.#cameraPosition(x, this.mapSize.x, this.view.w);
        this.view.y = this.#cameraPosition(y, this.mapSize.y, this.view.h);
    }

    #cameraPosition(value, mapLength, viewLength) {
        if (value < viewLength / 2) {
            return 0;
        }

        if (value > mapLength - viewLength / 2) {
            // Карта может быть меньше окна — тогда камера остаётся в нуле,
            // иначе координаты ушли бы в минус.
            return Math.max(0, mapLength - viewLength);
        }

        return value - viewLength / 2;
    }

    /**
     * Рисует все тайловые слои карты.
     *
     * Холст здесь не очищается: по п. 6 УП это делает `gameManager.draw`,
     * иначе карта затирала бы уже нарисованное.
     */
    draw(ctx) {
        if (this.mapData === null) {
            return;
        }

        for (const layer of this.mapData.layers) {
            if (layer.type !== "tilelayer" || layer.visible === false) {
                continue;
            }

            this.drawLayer(ctx, layer);
        }
    }

    drawLayer(ctx, layer) {
        ctx.globalAlpha = layer.opacity ?? 1;

        for (let index = 0; index < layer.data.length; index += 1) {
            const gid = layer.data[index];

            if (gid === TILE_EMPTY) {
                continue;
            }

            const x = (index % this.xCount) * this.tSize.x;
            const y = Math.floor(index / this.xCount) * this.tSize.y;

            if (!this.isVisible(x, y, this.tSize.x, this.tSize.y)) {
                continue;
            }

            const tile = this.getTile(gid);

            if (tile === null) {
                continue;
            }

            ctx.drawImage(
                tile.img,
                tile.px,
                tile.py,
                this.tSize.x,
                this.tSize.y,
                x - this.view.x,
                y - this.view.y,
                this.tSize.x,
                this.tSize.y
            );
        }

        ctx.globalAlpha = 1;
    }
}

const mapManager = new MapManager();

export default mapManager;
