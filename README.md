# Assassin's Dungeon

Курсовая работа: однопользовательская двумерная игра (данжен-кроулер, вид сверху)
на «чистом» JavaScript (ES6) и HTML5 Canvas, выполненная по учебному пособию
С. А. Беляева «Разработка игр на языке JavaScript» (3-е изд. — СПб.: Лань, 2020. — 128 с.).

Игрок исследует подземелье из двух уровней, сражается с противниками, обходит
препятствия и ловушки, собирает бонусы, находит ключ и уходит через портал.
Результат попадает в таблицу рекордов.

## Требования

* Node.js 20 или новее (используется встроенный тестовый раннер `node --test`)
* Браузер с поддержкой Canvas, ES-модулей и Web Audio API
* Редактор карт [Tiled](https://www.mapeditor.org/) — для правки уровней
* Python 3 с библиотекой Pillow — только для пересборки спрайтов

## Запуск

```bash
npm install          # установка зависимостей (express)
npm run dev          # запуск web-сервера
```

Открыть <http://localhost:3001> и нажать «Начать игру».

Для съёмки экранов и проверки уровней есть автозапуск по адресу:

* `?autostart=1` — игра начинается сразу;
* `?autostart=1&level=2` — сразу со второго уровня;
* `?screen=records` — таблица рекордов без игры.

## Тесты

```bash
npm test             # 271 тест, node --test
npm run test:watch   # перезапуск при изменении файлов
```

Разработка велась по методике TDD: сначала падающий тест, затем реализация.
Тесты не требуют браузера — все браузерные объекты подменяются заглушками
из `tests/helpers/`.

Отдельно есть проверка в настоящем браузере (сервер должен быть запущен):

```bash
node tools/browser-check.js --url "http://localhost:3001/?autostart=1&level=1" --shot /tmp/shot.png
```

Скрипт поднимает headless Chrome, собирает сообщения консоли и ошибки страницы
и снимает экран — то, чего не видят модульные тесты.

## Управление

| Клавиши | Действие |
|---|---|
| `W` `A` `S` `D` или стрелки | движение |
| `Пробел` или левая кнопка мыши | атака |
| `Esc` | пауза |
| Кнопка «Звук» | включить или выключить звук |

## Соответствие требованиям задания

| № | Требование | Реализация |
|---|---|---|
| 1 | Минимум 2 уровня игры | `src/config/levels.js` — «Подземелья» и «Катакомбы», обе 120×80; переход по выходу с ключом, `gameManager.loadLevel`, `#advanceLevel` |
| 2 | Реализованы все менеджеры по УП | `mapManager` (гл. 2), `spriteManager` (гл. 3), `eventsManager` (гл. 4), `physicManager` (гл. 5), `gameManager` (гл. 6), `soundManager` (гл. 7) |
| 3 | Есть таблица рекордов | `src/managers/recordManager.js` (localStorage, топ-10), экран рекордов в `src/ui/screens.js`, ввод имени после партии |
| 4 | Есть препятствия | Стены и дверные проёмы из Tiled, ловушки с шипами (24 и 26 штук на уровнях): стоя на шипах, игрок теряет здоровье |
| 5 | Есть «интеллектуальные» противники и «бонусы» | `src/ai/pathfinding.js` (BFS), `src/entity/enemy.js` — три вида противников с преследованием по маршруту; четыре вида бонусов в `src/entity/bonus.js` |
| 6 | Используются tiles с редактором Tiled | Карты и наборы блоков в `tiled_prj/`, экспорт в `public/assets/maps/`; слои `flor`, `wall_horisontal`, `wall_ver`, `door`, `trap`, `price` и объектные слои |
| — | Отчёт: постановка задачи, описание решения, скриншот | `REPORT.md`, снимки в `docs/screenshots/`, сборка `.docx` скриптом `_tools/build_report.py` |

## Состав менеджеров

| Менеджер | Поля | Методы |
|---|---|---|
| `mapManager` | `mapData`, `tLayers`, `xCount`, `yCount`, `tSize`, `mapSize`, `tilesets`, `imgLoadCount`, `imgLoaded`, `jsonLoaded`, `view` | `loadMap`, `parseMap`, `loadTilesets`, `getTile`, `getTileset`, `isVisible`, `getTilesetIdx`, `solidTileAt`, `isSolidTile`, `centerAt`, `getSolidGrid`, `parseEntities`, `draw` |
| `spriteManager` | `image`, `sprites`, `imgLoaded`, `jsonLoaded` | `loadAtlas`, `parseAtlas`, `getSprite`, `drawSprite`, `reset` |
| `eventsManager` | `bind`, `action`, `mouse` | `setup`, `teardown`, `onKeyDown`, `onKeyUp`, `onMouseDown`, `onMouseUp`, `onMouseMove`, `reset` |
| `physicManager` | — | `update(obj)`, `entityAtXY(obj, x, y)` |
| `gameManager` | `factory`, `entities`, `fireNum`, `player`, `laterKill`, `score`, `lives`, `levelIndex`, `state` | `init`, `loadAll`, `loadLevel`, `initPlayer`, `kill`, `createEntity`, `update`, `draw`, `play`, `stop`, `pause`, `resume`, `togglePause`, `addScore`, `playerDied`, `tryCompleteLevel`, `restart` |
| `soundManager` | `clips`, `context`, `gainNode`, `loaded` | `init`, `load`, `loadArray`, `play`, `playWorldSound`, `toggleMute`, `stopAll` |
| `recordManager` | `key`, `limit` | `load`, `save`, `add`, `topN`, `clear` |

## Структура проекта

```
assasins_dangeon/
├── index.html                  страница игры: холст, HUD, экраны
├── server.js                   web-сервер на express (порт 3001)
├── styles/main.css             оформление страницы
├── src/
│   ├── main.js                 точка входа: связка менеджеров и разметки
│   ├── ai/pathfinding.js       поиск пути (волновой алгоритм)
│   ├── config/
│   │   ├── constants.js        слои, действия, коды клавиш, звуки, атлас
│   │   └── levels.js           список уровней и переход между ними
│   ├── entity/                 объекты игры
│   │   ├── entity.js           базовый объект
│   │   ├── player.js  enemy.js  bonus.js  exit.js  rocket.js
│   ├── managers/               менеджеры по главам 2–7 учебного пособия
│   │   ├── mapManager.js  spriteManager.js  eventsManager.js
│   │   ├── physicManager.js  gameManager.js  soundManager.js
│   │   ├── recordManager.js    таблица рекордов
│   │   ├── tilesetReader.js    чтение описаний наборов блоков (.tsx)
│   │   └── registry.js         связь объектов с менеджерами без циклов
│   └── ui/
│       ├── hud.js              индикаторы на холсте
│       └── screens.js          экраны старта, паузы, итогов, рекордов
├── public/assets/
│   ├── images/tiles/           наборы блоков уровней
│   ├── images/characters/      атлас спрайтов (atlas.png + atlas.json)
│   ├── sounds/                 звуковые эффекты
│   └── maps/                   карты уровней, экспортированные из Tiled
├── tiled_prj/                  исходники карт для Tiled
├── tests/                      тесты и заглушки браузерных объектов
├── tools/                      проверка в браузере, съёмка экранов
├── _tools/                     сборка карт, спрайтов, звуков и отчёта
├── docs/screenshots/           снимки экранов для отчёта
├── metodics/                   учебное пособие и план курсовой работы
├── README.md  REPORT.md
```

## Сборка ресурсов

Все ресурсы игры создаются скриптами — сторонних материалов в репозитории нет:

```bash
python3 -I _tools/build_sprites.py --sheet /tmp/sheet.png   # атлас спрайтов
python3 -I _tools/make_sounds.py                            # звуковые эффекты
python3 -I _tools/build_levels.py                           # обе карты уровней
python3 -I _tools/build_levels.py --level 2 --preview /tmp/map.png   # превью одной карты
python3 -I _tools/build_report.py                           # отчёт в формате .docx
```

## Отличия от учебного пособия

Полный список с обоснованиями — в `REPORT.md`. Кратко:

1. объекты описаны классами, а не через `Object.create` и `Entity.extend`
   (поля и методы при этом сохранены);
2. загрузка идёт через `fetch` и `async/await`, а не через `XMLHttpRequest`
   с ожиданием готовности внутри `draw`;
3. вместо единственного слоя `tLayer` хранятся все тайловые слои — это
   упражнение 1 к главе 2;
4. наборы блоков читаются из внешних `.tsx`, а не встроены в JSON карты;
5. добавлено то, чего в пособии нет, но требует задание: очки, жизни, уровни,
   таблица рекордов, HUD, пауза, поиск пути для противников.

## Документация

* `metodics/План_курсовой_работы.md` — план работ по задачам
* `docs/РЕАЛИЗАЦИЯ.md` — разбор реализации каждой задачи: решения, тесты, найденные ошибки
* `REPORT.md` — отчёт о выполнении курсовой работы
