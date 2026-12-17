/**
 * Описание уровней игры.
 *
 * Путь к карте задан так, как его запрашивает браузер: файлы каталога
 * `public/assets` отдаются сервером по адресу `/assets/...`.
 *
 * Второй уровень появится здесь в задаче Т5 вместе с картой
 * `tiled_prj/level-2.tmx` и её экспортом.
 */
export const LEVELS = [
    {
        id: 1,
        title: "Подземелья",
        map: "/assets/maps/level-1.json"
    }
];

/**
 * Уровень, идущий следом за указанным.
 *
 * Возвращает `null`, если передан последний уровень или неизвестный
 * идентификатор — вызывающий код по этому признаку понимает, что игра
 * пройдена до конца.
 */
export function nextLevel(id) {
    const index = LEVELS.findIndex(level => level.id === id);

    if (index === -1) {
        return null;
    }

    return LEVELS[index + 1] ?? null;
}
