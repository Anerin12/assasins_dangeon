/**
 * Поиск пути по сетке карты (волновой алгоритм, BFS).
 *
 * В учебном пособии готового поиска пути нет — есть только ссылка [21]
 * на PathFinding.js. Здесь реализован минимальный вариант: обход в ширину
 * по четырём направлениям, который находит кратчайший путь в блоках.
 *
 * Сетка строится по проходимости блоков: стены непроходимы, пол, ловушки
 * и призы — проходимы. Двери пока считаются проходимыми.
 */

/**
 * Сетка проходимости: 1 — можно пройти, 0 — нельзя.
 * Строки — по вертикали, столбцы — по горизонтали.
 */
export function buildGrid(mapManager) {
    const grid = [];

    for (let y = 0; y < mapManager.yCount; y += 1) {
        const row = [];

        for (let x = 0; x < mapManager.xCount; x += 1) {
            const centerX = (x + 0.5) * mapManager.tSize.x;
            const centerY = (y + 0.5) * mapManager.tSize.y;

            row.push(mapManager.isSolidTile(centerX, centerY) ? 0 : 1);
        }

        grid.push(row);
    }

    return grid;
}

const STEPS = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0]
];

function inside(grid, x, y) {
    return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
}

/**
 * Кратчайший путь от `start` до `goal` по проходимым блокам.
 *
 * Возвращает массив блоков без начального, либо `null`, если пути нет.
 * Если объект уже стоит в целевом блоке — пустой массив.
 */
export function findPath(grid, start, goal) {
    if (!inside(grid, start.x, start.y) || !inside(grid, goal.x, goal.y)) {
        return null;
    }

    if (grid[goal.y][goal.x] === 0) {
        return null;
    }

    if (start.x === goal.x && start.y === goal.y) {
        return [];
    }

    const width = grid[0].length;
    const height = grid.length;

    const cameFrom = new Int32Array(width * height).fill(-1);
    const visited = new Uint8Array(width * height);
    const queue = [start.y * width + start.x];

    visited[queue[0]] = 1;

    const goalIndex = goal.y * width + goal.x;
    let head = 0;

    while (head < queue.length) {
        const current = queue[head];
        head += 1;

        if (current === goalIndex) {
            break;
        }

        const currentX = current % width;
        const currentY = Math.floor(current / width);

        for (const [stepX, stepY] of STEPS) {
            const nextX = currentX + stepX;
            const nextY = currentY + stepY;

            if (!inside(grid, nextX, nextY) || grid[nextY][nextX] === 0) {
                continue;
            }

            const nextIndex = nextY * width + nextX;

            if (visited[nextIndex] === 1) {
                continue;
            }

            visited[nextIndex] = 1;
            cameFrom[nextIndex] = current;
            queue.push(nextIndex);
        }
    }

    if (visited[goalIndex] === 0) {
        return null;
    }

    const path = [];
    let index = goalIndex;

    while (index !== queue[0]) {
        path.push({ x: index % width, y: Math.floor(index / width) });
        index = cameFrom[index];

        if (index === -1) {
            return null;
        }
    }

    return path.reverse();
}