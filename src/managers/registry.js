/**
 * Точки связи объектов игры с менеджерами.
 *
 * Модуль намеренно не импортирует ничего: если бы `entity.js` обращался
 * к `gameManager.js` напрямую, получился бы цикл
 * `entity → gameManager → player → entity`, в котором `class Player
 * extends Entity` выполняется раньше, чем `Entity` инициализирован.
 *
 * `gameManager` заполняет эти функции при создании; объекты и физика
 * вызывают их. Массив `entities` — тот же самый, что в менеджере игры.
 */
export const registry = {
    entities: [],

    player: () => null,
    kill: () => {},
    addScore: () => 0,
    createEntity: () => null,
    initPlayer: () => {},
    nextFireNum: () => 0,
    playerDied: () => {},
    completeLevel: () => false
};