import test from "node:test";
import assert from "node:assert/strict";

import { buildGrid, findPath } from "../src/ai/pathfinding.js";

function openGrid(width, height) {
    return Array.from({ length: height }, () => new Array(width).fill(1));
}

test("findPath: прямая в пустой сетке", () => {
    const path = findPath(openGrid(4, 4), { x: 0, y: 0 }, { x: 3, y: 0 });

    assert.deepEqual(path, [
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 }
    ]);
});

test("findPath: маршрут не содержит начальный блок", () => {
    const path = findPath(openGrid(3, 3), { x: 1, y: 1 }, { x: 1, y: 2 });

    assert.deepEqual(path, [{ x: 1, y: 2 }]);
});

test("findPath: обходит стену", () => {
    const grid = openGrid(5, 5);

    // Вертикальная стена в столбце 2, кроме нижней клетки.
    for (let y = 0; y < 4; y += 1) {
        grid[y][2] = 0;
    }

    const path = findPath(grid, { x: 0, y: 0 }, { x: 4, y: 0 });

    assert.ok(path !== null, "путь должен существовать");
    assert.ok(path.length >= 8, "путь должен быть длиннее прямой");
    assert.ok(path.every(cell => grid[cell.y][cell.x] === 1), "путь идёт только по проходимым");
    assert.deepEqual(path[path.length - 1], { x: 4, y: 0 });
});

test("findPath: путь кратчайший", () => {
    const path = findPath(openGrid(5, 5), { x: 0, y: 0 }, { x: 2, y: 2 });

    assert.equal(path.length, 4, "манхэттенское расстояние");
});

test("findPath: недостижимая цель — null", () => {
    const grid = openGrid(5, 5);

    // Полностью замуровать столбец 2.
    for (let y = 0; y < 5; y += 1) {
        grid[y][2] = 0;
    }

    assert.equal(findPath(grid, { x: 0, y: 0 }, { x: 4, y: 4 }), null);
});

test("findPath: цель внутри стены — null", () => {
    const grid = openGrid(3, 3);

    grid[1][1] = 0;

    assert.equal(findPath(grid, { x: 0, y: 0 }, { x: 1, y: 1 }), null);
});

test("findPath: старт совпадает с целью — пустой массив", () => {
    assert.deepEqual(findPath(openGrid(3, 3), { x: 1, y: 1 }, { x: 1, y: 1 }), []);
});

test("findPath: точки за пределами сетки — null", () => {
    const grid = openGrid(3, 3);

    assert.equal(findPath(grid, { x: -1, y: 0 }, { x: 1, y: 1 }), null);
    assert.equal(findPath(grid, { x: 0, y: 0 }, { x: 3, y: 1 }), null);
});

test("buildGrid: стены непроходимы, пол проходим", () => {
    const mapManager = {
        xCount: 3,
        yCount: 2,
        tSize: { x: 16, y: 16 },
        isSolidTile: (x, y) => x === 40 && y === 8
    };

    const grid = buildGrid(mapManager);

    assert.deepEqual(grid, [
        [1, 1, 0],
        [1, 1, 1]
    ]);
});