import gameManager from "./managers/gameManager.js";
import mapManager from "./managers/mapManager.js";
import { LEVELS } from "./config/levels.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const startButton = document.getElementById("start-button");
const overlay = document.getElementById("game-overlay");

gameManager.init(canvas);

startButton.addEventListener("click", async () => {
    try {
        startButton.disabled = true;

        // Видимая область карты равна размеру холста (п. 2.2 УП).
        mapManager.view = { x: 0, y: 0, w: canvas.width, h: canvas.height };

        await mapManager.loadMap(LEVELS[0].map);

        overlay.style.display = "none";

        // Карту рисует gameManager вместе с объектами, отдельный вызов не нужен.
        gameManager.play();
    } catch (error) {
        console.error("Ошибка запуска игры:", error);
        startButton.disabled = false;
    }
});
