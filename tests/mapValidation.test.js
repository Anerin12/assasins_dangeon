import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import gameManager from "../src/managers/gameManager.js";
import mapManager from "../src/managers/mapManager.js";
import { LEVELS } from "../src/config/levels.js";
import { LAYERS, TILE_EMPTY } from "../src/config/constants.js";
import { installMockDom } from "./helpers/mockDom.js";
import { installMockFetch } from "./helpers/mockFetch.js";
import { installMockImage } from "./helpers/mockImage.js";

/**
 * Проверки самих карт уровней.
 *
 * Карты правятся руками в Tiled, поэтому ошибки в них — обычное дело:
 * забытый объект игрока, опечатка в типе объекта, переименованный слой.
 * Игра на таких картах падает не сразу и непонятно где, поэтому карты
 * проверяются отдельно от кода, который их читает.
 */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Путь вида `/assets/maps/level-2.json` — в путь файла внутри `public`. */
const publicPath = url => `${ROOT}public${url}`;

const mapOf = level => JSON.parse(readFileSync(publicPath(level.map), "utf8"));

const layersOf = (map, type) => map.layers.filter(layer => layer.type === type);

const objectsOf = map => layersOf(map, "objectgroup").flatMap(layer => layer.objects);

function objectsByType(map, type) {
    return objectsOf(map).filter(object => (object.class ?? object.type) === type);
}

/** Подставляет вместо сети реальные файлы карты и её тайлсетов. */
function installLevelFiles(t, level) {
    const map = mapOf(level);
    const routes = { [level.map]: { json: map } };

    for (const tileset of map.tilesets) {
        const source = tileset.source;
        const name = source.split("/").pop();

        routes[name] = { text: readFileSync(`${ROOT}public/assets/images/tiles/${name}`, "utf8") };
    }

    const dom = installMockDom();
    const images = installMockImage();
    const net = installMockFetch(routes);

    t.after(() => {
        images.restore();
        net.restore();
        dom.restore();
        mapManager.reset();
    });

    return net;
}

beforeEach(() => {
    mapManager.reset();
});

for (const level of LEVELS) {
    test(`карта «${level.title}»: есть все слои из LAYERS`, () => {
        const map = mapOf(level);
        const names = layersOf(map, "tilelayer").map(layer => layer.name);

        for (const layer of Object.values(LAYERS)) {
            assert.ok(names.includes(layer), `нет слоя "${layer}" (есть: ${names.join(", ")})`);
        }
    });

    test(`карта «${level.title}»: размер слоёв совпадает с размером карты`, () => {
        const map = mapOf(level);

        for (const layer of layersOf(map, "tilelayer")) {
            assert.equal(layer.width, map.width, `${layer.name}: ширина`);
            assert.equal(layer.height, map.height, `${layer.name}: высота`);
            assert.equal(layer.data.length, map.width * map.height, `${layer.name}: длина data`);
        }
    });

    test(`карта «${level.title}»: ровно один игрок, и он назван player`, () => {
        const players = objectsByType(mapOf(level), "Player");

        assert.equal(players.length, 1, "на карте должен быть ровно один объект типа Player");
        assert.equal(players[0].name, "player", "объект игрока должен называться player");
    });

    test(`карта «${level.title}»: есть выход с уровня`, () => {
        assert.ok(objectsByType(mapOf(level), "Exit").length >= 1, "нужен хотя бы один объект типа Exit");
    });

    test(`карта «${level.title}»: есть противники и бонусы`, () => {
        const map = mapOf(level);

        assert.ok(objectsByType(map, "Enemy").length >= 6, "нужно не меньше шести противников");
        assert.ok(objectsByType(map, "Bonus").length >= 4, "нужно не меньше четырёх бонусов");
    });

    test(`карта «${level.title}»: тип каждого объекта есть в фабрике`, () => {
        const known = Object.keys(gameManager.factory);

        assert.ok(known.length > 0, "фабрика объектов пуста");

        for (const object of objectsOf(mapOf(level))) {
            const type = object.class ?? object.type;

            assert.ok(known.includes(type), `объект "${object.name}" имеет неизвестный тип "${type}"`);
        }
    });

    test(`карта «${level.title}»: имена объектов уникальны`, () => {
        const names = objectsOf(mapOf(level)).map(object => object.name);
        const duplicates = names.filter((name, index) => names.indexOf(name) !== index);

        assert.deepEqual(duplicates, [], "имена объектов должны быть уникальны");
    });

    test(`карта «${level.title}»: у каждого объекта есть имя и тип`, () => {
        for (const object of objectsOf(mapOf(level))) {
            assert.equal(typeof object.name, "string");
            assert.ok(object.name.length > 0, "у объекта пустое имя");
            assert.ok(object.class ?? object.type, `у объекта "${object.name}" не задан тип`);
        }
    });

    test(`карта «${level.title}»: объекты лежат в границах карты`, () => {
        const map = mapOf(level);

        for (const object of objectsOf(map)) {
            assert.ok(object.x >= 0 && object.x < map.width * map.tilewidth,
                `"${object.name}": x = ${object.x} вне карты`);
            assert.ok(object.y >= 0 && object.y < map.height * map.tileheight,
                `"${object.name}": y = ${object.y} вне карты`);
        }
    });

    test(`карта «${level.title}»: все блоки покрыты тайлсетами`, async (t) => {
        installLevelFiles(t, level);

        await mapManager.loadMap(level.map);

        const gids = new Set();

        for (const layer of layersOf(mapOf(level), "tilelayer")) {
            for (const gid of layer.data) {
                if (gid !== TILE_EMPTY) {
                    gids.add(gid);
                }
            }
        }

        assert.ok(gids.size > 0, "карта не должна быть пустой");

        for (const gid of gids) {
            assert.ok(mapManager.getTile(gid), `блок ${gid} не найден ни в одном тайлсете`);
        }
    });

    test(`карта «${level.title}»: игрок и выход стоят на проходимых блоках`, async (t) => {
        installLevelFiles(t, level);

        await mapManager.loadMap(level.map);

        for (const type of ["Player", "Exit"]) {
            const object = objectsByType(mapOf(level), type)[0];

            assert.equal(
                mapManager.isSolidTile(object.x, object.y),
                false,
                `${type} стоит внутри стены (${object.x}, ${object.y})`
            );
        }
    });
}

test("уровни: второй уровень больше холста, чтобы работала прокрутка", async (t) => {
    const wide = LEVELS.filter(level => {
        const map = mapOf(level);

        return map.width * map.tilewidth > 1280;
    });

    assert.ok(
        wide.length >= 1,
        "хотя бы одна карта должна быть шире холста 1280 px — иначе view/centerAt нечего делать"
    );
});

test("уровни: прокрутка большой карты действительно сдвигает камеру", async (t) => {
    const level = LEVELS.find(candidate => {
        const map = mapOf(candidate);

        return map.width * map.tilewidth > 1280;
    });

    installLevelFiles(t, level);
    await mapManager.loadMap(level.map);

    mapManager.view = { x: 0, y: 0, w: 1280, h: 768 };

    // Центр карты: игрок стартует у левого верхнего угла, где камера
    // законно прижата к нулю.
    mapManager.centerAt(mapManager.mapSize.x / 2, mapManager.mapSize.y / 2);

    assert.ok(mapManager.view.x > 0, "камера должна сдвинуться по горизонтали");
    assert.ok(mapManager.view.x + mapManager.view.w <= mapManager.mapSize.x,
        "камера не должна выходить за карту");
});
