/**
 * Общие константы игры.
 *
 * Значения, описывающие карту и управление, собраны здесь, чтобы менеджеры
 * и тесты опирались на один источник. Коды клавиш и шаг игрового цикла взяты
 * из учебного пособия (п. 4.3 и п. 6).
 */

/** Пустой блок в массиве data слоя карты Tiled. */
export const TILE_EMPTY = 0;

/**
 * Имена слоёв карты.
 *
 * Написания «flor», «wall_horisontal» и «price» намеренно повторяют опечатки
 * в редакторе Tiled: имена должны совпадать с файлом карты посимвольно.
 * Переименование слоя в редакторе требует такой же правки здесь.
 */
export const LAYERS = {
    FLOOR: "flor",
    WALL_HORIZONTAL: "wall_horisontal",
    WALL_VERTICAL: "wall_ver",
    DOOR: "door",
    TRAP: "trap",
    PRIZE: "price"
};

/**
 * Слои, которые непроходимы всегда.
 *
 * Двери сюда не входят: закрытая дверь непроходима, открытая — нет,
 * поэтому её состояние проверяется отдельно (см. physicManager).
 * Пол, ловушки и призы проходимы: на них можно встать.
 */
export const SOLID_LAYERS = [LAYERS.WALL_HORIZONTAL, LAYERS.WALL_VERTICAL];

/** Действия игры: то, что складывается в eventsManager.action. */
export const ACTIONS = {
    UP: "up",
    DOWN: "down",
    LEFT: "left",
    RIGHT: "right",
    FIRE: "fire",
    PAUSE: "pause",
    CONFIRM: "confirm"
};

/**
 * Соответствие кода клавиши действию (п. 4.3 УП).
 *
 * Коды 87, 65, 83, 68 и 32 — это w, a, s, d и пробел, ровно как в пособии.
 * Стрелки, Esc и Enter добавлены сверх пособия: стрелки обещаны в подсказке
 * по управлению, Esc и Enter нужны для паузы и подтверждения.
 */
export const KEY_BIND = {
    87: ACTIONS.UP,      // w
    65: ACTIONS.LEFT,    // a
    83: ACTIONS.DOWN,    // s
    68: ACTIONS.RIGHT,   // d
    38: ACTIONS.UP,      // стрелка вверх
    37: ACTIONS.LEFT,    // стрелка влево
    40: ACTIONS.DOWN,    // стрелка вниз
    39: ACTIONS.RIGHT,   // стрелка вправо
    32: ACTIONS.FIRE,    // пробел
    27: ACTIONS.PAUSE,   // Esc
    13: ACTIONS.CONFIRM  // Enter
};

/**
 * Направление движения для каждого действия (п. 3.1 УП).
 *
 * Каждая координата принимает только -1, 0 или 1, причём ненулевой может быть
 * ровно одна — вектор движения всегда единичный.
 */
export const DIRECTIONS = {
    [ACTIONS.UP]: { x: 0, y: -1 },
    [ACTIONS.DOWN]: { x: 0, y: 1 },
    [ACTIONS.LEFT]: { x: -1, y: 0 },
    [ACTIONS.RIGHT]: { x: 1, y: 0 }
};

/** Шаг игрового цикла в миллисекундах (п. 6 УП: setInterval(updateWorld, 100)). */
export const TICK_MS = 100;

/** Размер блока карты по умолчанию; реальный берётся из JSON карты. */
export const TILE_SIZE = 16;

/**
 * Во сколько раз мир рисуется крупнее логических координат.
 *
 * Вся логика игры считает координаты в блоках по 16 пикселов — так же, как
 * карта в Tiled. Холст при этом рисует мир вдвое крупнее: спрайты и блоки
 * нарисованы по сетке 16×16, и на экране 1280×768 они видны лучше в масштабе
 * 2:1. Масштаб применяется только к рисованию (`ctx.setTransform` в
 * `gameManager.draw`), поэтому размеры объектов и камеры остаются прежними.
 */
export const WORLD_SCALE = 2;

/** Урон от шипов на карте (слой `trap`). */
export const TRAP_DAMAGE = 10;

/** Через сколько тактов шипы ранят повторно, пока игрок стоит на том же блоке. */
export const TRAP_REPEAT = 8;

/**
 * Звуковые эффекты: имя эффекта → файл.
 * Ключом в менеджере звука служит путь, как в п. 7.2 УП.
 */
export const SOUNDS = {
    fire: "/assets/sounds/fire.wav",
    pickup: "/assets/sounds/pickup.wav",
    hurt: "/assets/sounds/hurt.wav",
    trap: "/assets/sounds/trap.wav",
    door: "/assets/sounds/door.wav",
    exit: "/assets/sounds/exit.wav",
    enemyDown: "/assets/sounds/enemy-down.wav",
    gameOver: "/assets/sounds/game-over.wav",
    win: "/assets/sounds/win.wav"
};

/** Атлас спрайтов: одно изображение и его JSON-описание (п. 3.2 УП). */
export const ATLAS = {
    json: "/assets/images/characters/atlas.json",
    image: "/assets/images/characters/atlas.png"
};

/** Направления движения в именах кадров, в порядке укладки в атласе. */
export const SPRITE_DIRECTIONS = ["up", "down", "left", "right"];

/** Кадров в цикле ходьбы: атлас собран из четырёх поз набора тайлов. */
export const WALK_FRAMES = 4;

/** Виды противников; внешний вид выбирается по номеру в имени объекта. */
export const ENEMY_STYLES = ["skeleton", "goblin", "ghost"];

function walkCycle(prefix) {
    return SPRITE_DIRECTIONS.flatMap(direction =>
        Array.from({ length: WALK_FRAMES }, (unused, index) => `${prefix}_${direction}_${index + 1}`)
    );
}

/** Обязательные имена кадров — по ним проверяется целостность атласа. */
export const SPRITE_NAMES = [
    ...walkCycle("player"),
    ...ENEMY_STYLES.flatMap(style => walkCycle(`enemy_${style}`)),
    "bonus_heal", "bonus_score", "bonus_key", "bonus_speed",
    "exit_1", "exit_2",
    "rocket_up", "rocket_down", "rocket_left", "rocket_right"
];
