import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import mapManager from "../src/managers/mapManager.js";
import { LAYERS, TILE_EMPTY } from "../src/config/constants.js";
import { MockContext } from "./helpers/mockContext.js";
import { installMockDom } from "./helpers/mockDom.js";
import { installMockFetch } from "./helpers/mockFetch.js";
import { installMockImage } from "./helpers/mockImage.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const readJson = path => JSON.parse(readFileSync(`${ROOT}${path}`, "utf8"));
const readText = path => readFileSync(`${ROOT}${path}`, "utf8");

const FIXTURE_MAP = "tests/fixtures/map-min.json";
const REAL_MAP = "public/assets/maps/level-1.json";

const MIN_TILESET = {
    firstgid: 1,
    name: "min",
    image: { id: "min.png" },
    tileWidth: 16,
    tileHeight: 16,
    columns: 2,
    tileCount: 4
};

function makeLayer(name, data, width, extra = {}) {
    return {
        name,
        type: "tilelayer",
        width,
        height: data.length / width,
        opacity: 1,
        visible: true,
        data,
        ...extra
    };
}

/** Разбирает карту, собранную прямо в тесте, и подставляет один тайлсет. */
function useMap({ width = 2, height = 2, layers = [] }) {
    mapManager.reset();
    mapManager.parseMap({ width, height, tilewidth: 16, tileheight: 16, layers, tilesets: [] });
    mapManager.tilesets = [{ ...MIN_TILESET }];
    mapManager.imgLoaded = true;
    mapManager.view = { x: 0, y: 0, w: 1280, h: 768 };

    return mapManager;
}

/** Карта из фикстуры: 2×2 блока, слой пола 1,1,1,0. */
function useFixtureMap() {
    mapManager.reset();
    mapManager.parseMap(readJson(FIXTURE_MAP));
    mapManager.tilesets = [{ ...MIN_TILESET }];
    mapManager.imgLoaded = true;
    mapManager.view = { x: 0, y: 0, w: 1280, h: 768 };

    return mapManager;
}

function installNetwork(t) {
    const dom = installMockDom();
    const images = installMockImage();
    const net = installMockFetch({
        "/assets/maps/level-1.json": { json: readJson(REAL_MAP) },
        "dungeon-01.tsx": { text: readText("public/assets/images/tiles/dungeon-01.tsx") },
        "dungeon-02.tsx": { text: readText("public/assets/images/tiles/dungeon-02.tsx") },
        "dungeon-03.tsx": { text: readText("public/assets/images/tiles/dungeon-03.tsx") }
    });

    t.after(() => {
        images.restore();
        net.restore();
        dom.restore();
        mapManager.reset();
    });

    return { dom, images, net };
}

beforeEach(() => {
    mapManager.reset();
    mapManager.view = { x: 0, y: 0, w: 1280, h: 768 };
});

// --- parseMap -----------------------------------------------------------

test("mapManager.parseMap: размеры карты берутся из JSON", () => {
    mapManager.parseMap(readJson(FIXTURE_MAP));

    assert.equal(mapManager.xCount, 2);
    assert.equal(mapManager.yCount, 2);
    assert.deepEqual(mapManager.tSize, { x: 16, y: 16 });
});

test("mapManager.parseMap: размер карты в пикселах — произведение сторон", () => {
    mapManager.parseMap(readJson(FIXTURE_MAP));

    assert.deepEqual(mapManager.mapSize, { x: 32, y: 32 });
});

test("mapManager.parseMap: принимает и строку, и разобранный объект", () => {
    const json = readText(FIXTURE_MAP);

    mapManager.parseMap(json);
    const fromString = { ...mapManager.mapSize };

    mapManager.reset();
    mapManager.parseMap(JSON.parse(json));

    assert.deepEqual(mapManager.mapSize, fromString);
});

test("mapManager.parseMap: собирает тайловые слои по именам", () => {
    useMap({
        width: 2,
        layers: [
            makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2),
            makeLayer(LAYERS.TRAP, [0, 1, 0, 0], 2),
            { name: "objects", type: "objectgroup", objects: [], visible: true }
        ]
    });

    assert.deepEqual([...mapManager.tLayers.keys()], [LAYERS.FLOOR, LAYERS.TRAP]);
});

test("mapManager.parseMap: отмечает, что JSON разобран", () => {
    assert.equal(mapManager.jsonLoaded, false);

    mapManager.parseMap(readJson(FIXTURE_MAP));

    assert.equal(mapManager.jsonLoaded, true);
});

// --- getTileset / getTile ----------------------------------------------

test("mapManager.getTileset: находит набор по firstgid, поиск с конца", () => {
    mapManager.tilesets = [
        { ...MIN_TILESET, firstgid: 1 },
        { ...MIN_TILESET, firstgid: 33 },
        { ...MIN_TILESET, firstgid: 169 }
    ];

    assert.equal(mapManager.getTileset(1).firstgid, 1);
    assert.equal(mapManager.getTileset(32).firstgid, 1);
    assert.equal(mapManager.getTileset(33).firstgid, 33);
    assert.equal(mapManager.getTileset(200).firstgid, 169);
});

test("mapManager.getTileset: возвращает null для неизвестного блока", () => {
    mapManager.tilesets = [{ ...MIN_TILESET, firstgid: 1 }];

    assert.equal(mapManager.getTileset(0), null);
});

test("mapManager.getTile: переводит номер блока в координаты внутри картинки", () => {
    mapManager.tilesets = [{ ...MIN_TILESET, firstgid: 1, columns: 2 }];

    // При двух столбцах и блоке 16×16: блок 1 — левый верхний, блок 2 —
    // правый верхний, блок 3 — левый нижний.
    assert.deepEqual(mapManager.getTile(1), {
        img: MIN_TILESET.image,
        px: 0,
        py: 0
    });

    assert.deepEqual(mapManager.getTile(2), {
        img: MIN_TILESET.image,
        px: 16,
        py: 0
    });

    assert.deepEqual(mapManager.getTile(3), {
        img: MIN_TILESET.image,
        px: 0,
        py: 16
    });
});

test("mapManager.getTile: возвращает null для пустого блока", () => {
    mapManager.tilesets = [{ ...MIN_TILESET }];

    assert.equal(mapManager.getTile(TILE_EMPTY), null);
});

test("mapManager.getTile: возвращает null без подходящего набора", () => {
    mapManager.tilesets = [{ ...MIN_TILESET, firstgid: 10 }];

    assert.equal(mapManager.getTile(2), null);
});

// --- isVisible ----------------------------------------------------------

test("mapManager.isVisible: блок внутри видимой области виден", () => {
    mapManager.view = { x: 0, y: 0, w: 100, h: 100 };

    assert.equal(mapManager.isVisible(10, 10, 16, 16), true);
});

test("mapManager.isVisible: блок левее и выше области не виден", () => {
    mapManager.view = { x: 100, y: 100, w: 100, h: 100 };

    assert.equal(mapManager.isVisible(0, 10, 16, 16), false);
    assert.equal(mapManager.isVisible(10, 0, 16, 16), false);
});

test("mapManager.isVisible: блок правее и ниже области не виден", () => {
    mapManager.view = { x: 0, y: 0, w: 100, h: 100 };

    assert.equal(mapManager.isVisible(200, 10, 16, 16), false);
    assert.equal(mapManager.isVisible(10, 200, 16, 16), false);
});

// --- centerAt -----------------------------------------------------------

test("mapManager.centerAt: в середине карты камера центрируется", () => {
    useMap({ width: 100, height: 100 });
    mapManager.view = { x: 0, y: 0, w: 320, h: 240 };

    mapManager.centerAt(800, 800);

    assert.deepEqual(mapManager.view, { x: 640, y: 680, w: 320, h: 240 });
});

test("mapManager.centerAt: у левого и верхнего края камера прижата к нулю", () => {
    useMap({ width: 100, height: 100 });
    mapManager.view = { x: 0, y: 0, w: 320, h: 240 };

    mapManager.centerAt(0, 0);

    assert.equal(mapManager.view.x, 0);
    assert.equal(mapManager.view.y, 0);
});

test("mapManager.centerAt: у правого и нижнего края камера прижата к границе карты", () => {
    useMap({ width: 100, height: 100 });
    mapManager.view = { x: 0, y: 0, w: 320, h: 240 };

    mapManager.centerAt(mapManager.mapSize.x, mapManager.mapSize.y);

    assert.equal(mapManager.view.x, mapManager.mapSize.x - 320);
    assert.equal(mapManager.view.y, mapManager.mapSize.y - 240);
});

test("mapManager.centerAt: карта меньше окна не даёт отрицательных координат", () => {
    useMap({ width: 2, height: 2 });
    mapManager.view = { x: 0, y: 0, w: 1280, h: 768 };

    mapManager.centerAt(16, 16);

    assert.equal(mapManager.view.x, 0);
    assert.equal(mapManager.view.y, 0);
});

// --- getTilesetIdx / isInside ------------------------------------------

test("mapManager.getTilesetIdx: возвращает номер блока в точке карты", () => {
    useMap({
        width: 2,
        layers: [makeLayer(LAYERS.FLOOR, [1, 2, 3, 4], 2)]
    });

    assert.equal(mapManager.getTilesetIdx(0, 0), 1);
    assert.equal(mapManager.getTilesetIdx(16, 0), 2);
    assert.equal(mapManager.getTilesetIdx(0, 16), 3);
    assert.equal(mapManager.getTilesetIdx(16, 16), 4);
});

test("mapManager.getTilesetIdx: за пределами карты возвращает пустой блок", () => {
    useMap({ width: 2, layers: [makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2)] });

    assert.equal(mapManager.getTilesetIdx(-1, 0), TILE_EMPTY);
    assert.equal(mapManager.getTilesetIdx(0, -1), TILE_EMPTY);
    assert.equal(mapManager.getTilesetIdx(32, 0), TILE_EMPTY);
    assert.equal(mapManager.getTilesetIdx(0, 32), TILE_EMPTY);
});

test("mapManager.getTilesetIdx: читает названный слой, по умолчанию — пол", () => {
    useMap({
        width: 2,
        layers: [
            makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2),
            makeLayer(LAYERS.TRAP, [0, 0, 0, 9], 2)
        ]
    });

    assert.equal(mapManager.getTilesetIdx(16, 16), 1);
    assert.equal(mapManager.getTilesetIdx(16, 16, LAYERS.TRAP), 9);
});

test("mapManager.isInside: границы карты проверяются по размеру в пикселах", () => {
    useMap({ width: 2, height: 2 });

    assert.equal(mapManager.isInside(0, 0), true);
    assert.equal(mapManager.isInside(31, 31), true);
    assert.equal(mapManager.isInside(32, 0), false);
    assert.equal(mapManager.isInside(0, 32), false);
    assert.equal(mapManager.isInside(-1, 0), false);
});

// --- getTileLayer / isSolidTile ----------------------------------------

test("mapManager.getTileLayer: находит слой по имени и null для неизвестного", () => {
    useMap({ width: 2, layers: [makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2)] });

    assert.equal(mapManager.getTileLayer(LAYERS.FLOOR).name, LAYERS.FLOOR);
    assert.equal(mapManager.getTileLayer("нет-такого"), null);
});

test("mapManager.isSolidTile: стены непроходимы, пол проходим", () => {
    useMap({
        width: 2,
        layers: [
            makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2),
            makeLayer(LAYERS.WALL_HORIZONTAL, [0, 0, 5, 0], 2),
            makeLayer(LAYERS.WALL_VERTICAL, [0, 0, 0, 0], 2)
        ]
    });

    assert.equal(mapManager.isSolidTile(0, 16), true);
    assert.equal(mapManager.isSolidTile(0, 0), false);
});

test("mapManager.isSolidTile: ловушки и призы не считаются препятствием", () => {
    useMap({
        width: 2,
        layers: [
            makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2),
            makeLayer(LAYERS.TRAP, [7, 7, 7, 7], 2),
            makeLayer(LAYERS.PRIZE, [8, 8, 8, 8], 2)
        ]
    });

    assert.equal(mapManager.isSolidTile(0, 0), false);
    assert.equal(mapManager.isSolidTile(16, 16), false);
});

// --- draw ---------------------------------------------------------------

test("mapManager.draw: не очищает холст (это делает gameManager)", () => {
    useFixtureMap();
    const ctx = new MockContext();

    mapManager.draw(ctx);

    assert.equal(ctx.countOf("clearRect"), 0);
});

test("mapManager.draw: рисует блоки в порядке слоёв карты", () => {
    useMap({
        width: 2,
        layers: [
            makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2),
            makeLayer(LAYERS.TRAP, [2, 2, 2, 2], 2)
        ]
    });
    const ctx = new MockContext();

    mapManager.draw(ctx);

    // Блок 1 — первый в тайлсете (координаты 0,0), блок 2 — второй (16,0).
    // Сначала идут четыре блока пола, затем четыре блока ловушек.
    const sources = ctx.callsOf("drawImage").map(args => [args[1], args[2]]);

    assert.deepEqual(sources, [
        [0, 0], [0, 0], [0, 0], [0, 0],
        [16, 0], [16, 0], [16, 0], [16, 0]
    ]);
});

test("mapManager.draw: пропускает пустые блоки", () => {
    useFixtureMap(); // данные слоя: 1, 1, 1, 0 — последний блок пуст
    const ctx = new MockContext();

    mapManager.draw(ctx);

    assert.equal(ctx.countOf("drawImage"), 3);
});

test("mapManager.draw: сдвигает рисунок на положение камеры", () => {
    useMap({ width: 2, layers: [makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2)] });
    mapManager.view = { x: 16, y: 4, w: 1280, h: 768 };
    const ctx = new MockContext();

    mapManager.draw(ctx);

    const positions = ctx.callsOf("drawImage").map(args => [args[5], args[6]]);

    assert.deepEqual(positions, [
        [-16, -4],
        [0, -4],
        [-16, 12],
        [0, 12]
    ]);
});

test("mapManager.draw: не рисует блоки за пределами видимой области", () => {
    useMap({ width: 4, layers: [makeLayer(LAYERS.FLOOR, new Array(16).fill(1), 4)] });
    mapManager.view = { x: 0, y: 0, w: 16, h: 16 };
    const ctx = new MockContext();

    mapManager.draw(ctx);

    // Условие видимости взято из УП: блок виден, пока его левый верхний угол
    // не правее и не ниже границы области. При окне 16×16 из 16 блоков
    // попадают 2×2.
    assert.equal(ctx.countOf("drawImage"), 4);
});

test("mapManager.draw: учитывает прозрачность слоя", () => {
    useMap({
        width: 2,
        layers: [makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2, { opacity: 0.5 })]
    });

    const alphas = [];
    const ctx = new MockContext();
    const originalDrawImage = ctx.drawImage.bind(ctx);

    ctx.drawImage = (...args) => {
        alphas.push(ctx.globalAlpha);
        return originalDrawImage(...args);
    };

    mapManager.draw(ctx);

    assert.deepEqual(alphas, [0.5, 0.5, 0.5, 0.5]);
    assert.equal(ctx.globalAlpha, 1, "после отрисовки прозрачность возвращается");
});

test("mapManager.draw: невидимый слой не рисуется", () => {
    useMap({
        width: 2,
        layers: [
            makeLayer(LAYERS.FLOOR, [1, 1, 1, 1], 2, { visible: false }),
            makeLayer(LAYERS.TRAP, [2, 2, 2, 2], 2)
        ]
    });
    const ctx = new MockContext();

    mapManager.draw(ctx);

    assert.equal(ctx.countOf("drawImage"), 4);
});

test("mapManager.draw: без загруженной карты ничего не делает", () => {
    const ctx = new MockContext();

    mapManager.draw(ctx);

    assert.deepEqual(ctx.methods(), []);
});

// --- loadMap / loadTilesets --------------------------------------------

test("mapManager.loadMap: загружает карту уровня и её тайлсеты", async (t) => {
    installNetwork(t);

    await mapManager.loadMap("/assets/maps/level-1.json");

    // Размеры сверяются с самим файлом карты, а не с числами в тесте:
    // карты пересобираются скриптом, и их размер может меняться.
    const map = readJson(REAL_MAP);

    assert.equal(mapManager.xCount, map.width);
    assert.equal(mapManager.yCount, map.height);
    assert.deepEqual(mapManager.mapSize, {
        x: map.width * map.tilewidth,
        y: map.height * map.tileheight
    });
    assert.equal(mapManager.jsonLoaded, true);
    assert.equal(mapManager.imgLoaded, true);
    assert.equal(mapManager.tilesets.length, 3);
});

test("mapManager.loadMap: тайлсеты отсортированы по firstgid", async (t) => {
    installNetwork(t);

    await mapManager.loadMap("/assets/maps/level-1.json");

    assert.deepEqual(
        mapManager.tilesets.map(tileset => tileset.firstgid),
        [1, 33, 169]
    );
    assert.deepEqual(
        mapManager.tilesets.map(tileset => tileset.name),
        ["dungeon-01", "dungeon-02", "dungeon-03"]
    );
});

test("mapManager.loadMap: считает загруженные изображения", async (t) => {
    installNetwork(t);

    await mapManager.loadMap("/assets/maps/level-1.json");

    assert.equal(mapManager.imgLoadCount, 3);
});

test("mapManager.loadMap: повторная загрузка не дублирует тайлсеты", async (t) => {
    installNetwork(t);

    await mapManager.loadMap("/assets/maps/level-1.json");
    await mapManager.loadMap("/assets/maps/level-1.json");

    assert.equal(mapManager.tilesets.length, 3);
});

test("mapManager.loadMap: сообщает об ошибке загрузки карты", async (t) => {
    const dom = installMockDom();
    const net = installMockFetch({});
    t.after(() => { net.restore(); dom.restore(); });

    await assert.rejects(
        mapManager.loadMap("/assets/maps/нет-такой.json"),
        /Не удалось загрузить карту/
    );
});

test("mapManager.loadMap: сообщает об ошибке загрузки тайлсета", async (t) => {
    const dom = installMockDom();
    const images = installMockImage();
    const net = installMockFetch({
        "/assets/maps/level-1.json": { json: readJson(REAL_MAP) }
    });
    t.after(() => { images.restore(); net.restore(); dom.restore(); });

    await assert.rejects(
        mapManager.loadMap("/assets/maps/level-1.json"),
        /Не удалось загрузить Tileset/
    );
});

test("mapManager.loadMap: сообщает об ошибке загрузки изображения тайлсета", async (t) => {
    const dom = installMockDom();
    const images = installMockImage({ fail: ["dungeon-01.png"] });
    const net = installMockFetch({
        "/assets/maps/level-1.json": { json: readJson(REAL_MAP) },
        "dungeon-01.tsx": { text: readText("public/assets/images/tiles/dungeon-01.tsx") }
    });
    t.after(() => { images.restore(); net.restore(); dom.restore(); });

    await assert.rejects(
        mapManager.loadMap("/assets/maps/level-1.json"),
        /Не удалось загрузить изображение/
    );
});

// --- проверка реальных данных ------------------------------------------

test("карта уровня: каждый блок покрыт загруженным тайлсетом", async (t) => {
    installNetwork(t);

    await mapManager.loadMap("/assets/maps/level-1.json");

    const gids = new Set();

    for (const layer of mapManager.mapData.layers) {
        if (layer.type !== "tilelayer") {
            continue;
        }

        for (const gid of layer.data) {
            if (gid !== TILE_EMPTY) {
                gids.add(gid);
            }
        }
    }

    assert.ok(gids.size > 0, "в карте должны быть непустые блоки");

    for (const gid of gids) {
        assert.ok(mapManager.getTile(gid), `блок ${gid} не найден ни в одном тайлсете`);
    }
});
