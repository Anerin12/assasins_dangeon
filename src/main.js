
import gameManager from "./managers/gameManager.js";
import mapManager from "./managers/mapManager.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const startButton = document.getElementById("start-button");
const overlay = document.getElementById("game-overlay");

gameManager.init(canvas);

startButton.addEventListener("click", async () => {
    try {
        startButton.disabled = true;

        await mapManager.loadMap(
            "/assets/maps/level-1.json"
        );

        overlay.style.display = "none";

        mapManager.draw(ctx);

        gameManager.play();
    } catch (error) {
        console.error("Ошибка запуска игры:", error);
        startButton.disabled = false;
    }
});
