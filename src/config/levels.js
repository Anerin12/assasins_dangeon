/**
 * Описание уровней игры.
 *
 * Путь к карте задан так, как его запрашивает браузер: файлы каталога
 * `public/assets` отдаются сервером по адресу `/assets/...`.
 *
 * Обе карты — 120×80 блоков по 16 px (1920×1280), то есть заметно больше
 * холста 1280×768: на них работает прокрутка из п. 2.2 учебного пособия
 * (`view`, `centerAt`, `isVisible`). Уровни отличаются планировкой.
 *
 * Карты правятся в Tiled: исходники лежат в `tiled_prj/`, экспорт — в
 * `public/assets/maps/`. Собираются скриптом `_tools/build_levels.py`.
 */
export const LEVELS = [
    {
        id: 1,
        title: "Подземелья",
        map: "/assets/maps/level-1.json"
    },
    {
        id: 2,
        title: "Катакомбы",
        map: "/assets/maps/level-2.json"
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
