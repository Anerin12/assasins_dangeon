import gameManager from "./managers/gameManager.js";
import soundManager from "./managers/soundManager.js";
import recordManager from "./managers/recordManager.js";
import { Screens } from "./ui/screens.js";
import { KEY_BIND, ACTIONS } from "./config/constants.js";

/**
 * Точка входа: связывает менеджеры с разметкой страницы.
 *
 * Здесь только связка — вся логика партии в `gameManager`, экраны в
 * `Screens`, рекорды в `recordManager`.
 */
const canvas = document.getElementById("game-canvas");

const elements = {
    overlay: document.getElementById("game-overlay"),
    title: document.getElementById("overlay-title"),
    text: document.getElementById("overlay-text"),
    stats: document.getElementById("overlay-stats"),
    startButton: document.getElementById("start-button"),
    form: document.getElementById("record-form"),
    recordName: document.getElementById("record-name"),
    records: document.getElementById("records"),
    recordsBody: document.getElementById("records-body"),
    document
};

const screens = new Screens(elements);

/** Место последнего результата в таблице — для подсветки строки. */
let lastPlace = -1;

gameManager.init(canvas);

screens.show("menu");
screens.renderRecords(recordManager.topN());

gameManager.onStateChange = state => {
    if (state === "loading") {
        screens.show("loading");
    } else if (state === "playing") {
        screens.show("none");
    } else if (state === "paused") {
        screens.show("paused");
    } else if (state === "dead" || state === "won") {
        showResult(state === "won");
    }
};

function showResult(won) {
    const stats =
        `Очки: ${gameManager.score} · ` +
        `уровень: ${gameManager.levelIndex + 1} из ${gameManager.hudState().levels}`;

    screens.show(won ? "won" : "dead", {
        stats,
        name: recordManager.load()[0]?.name ?? ""
    });
    screens.renderRecords(recordManager.topN(), lastPlace);
}

/** Запуск новой партии: первый раз грузим всё, потом только уровень. */
async function startGame(levelIndex = 0) {
    try {
        screens.show("loading");

        if (gameManager.player === null) {
            await gameManager.loadAll(levelIndex);
        } else {
            gameManager.score = 0;
            gameManager.lives = 3;
            await gameManager.loadLevel(levelIndex);
        }

        gameManager.play();
    } catch (error) {
        console.error("Ошибка запуска игры:", error);
        screens.show("menu");
    }
}

elements.startButton.addEventListener("click", () => {
    if (gameManager.state === "paused") {
        gameManager.resume();

        return;
    }

    startGame();
});

elements.form.addEventListener("submit", event => {
    event.preventDefault();

    lastPlace = recordManager.add({
        name: screens.readName(),
        score: gameManager.score,
        level: gameManager.levelIndex + 1
    });

    screens.renderRecords(recordManager.topN(), (lastPlace ?? 1) - 1);
    screens.show("records");
});

document.getElementById("pause-button").addEventListener("click", () => {
    gameManager.togglePause();
});

const muteButton = document.getElementById("mute-button");

muteButton.addEventListener("click", () => {
    const muted = soundManager.toggleMute();

    muteButton.textContent = muted ? "Звук: выкл" : "Звук: вкл";
});

/**
 * Автозапуск по адресу: `?autostart=1&level=2`.
 *
 * Нужен для съёмки экранов и проверки уровней: без него игру пришлось бы
 * каждый раз начинать нажатием кнопки.
 */
const params = new URLSearchParams(window.location.search);

if (params.has("autostart")) {
    startGame(Math.max(0, Number(params.get("level") ?? 1) - 1));
}

// `?screen=records` открывает таблицу рекордов сразу — для снимков отчёта.
if (params.get("screen") === "records") {
    screens.renderRecords(recordManager.topN());
    screens.show("records");
}

// Пауза обрабатывается здесь, а не в такте: такт на паузе не выполняется,
// и снять паузу из него было бы нечем.
document.addEventListener("keydown", event => {
    if (event.keyCode !== Number(Object.keys(KEY_BIND).find(code => KEY_BIND[code] === ACTIONS.PAUSE))) {
        return;
    }

    if (gameManager.state === "playing" || gameManager.state === "paused") {
        gameManager.togglePause();
    }
});
