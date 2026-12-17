/**
 * Индикаторы состояния игры поверх холста.
 *
 * Рисуется прямо на canvas, а не в DOM: так HUD не зависит от разметки и
 * не мешает масштабированию холста стилями.
 */
class Hud {
    constructor() {
        this.height = 44;
        this.padding = 12;
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {{player: object|null, score: number, lives: number,
     *          levelTitle: string, levelIndex: number, levels: number,
     *          keys: number}} state
     */
    draw(ctx, state) {
        const width = ctx.canvas.width;

        ctx.save();

        ctx.globalAlpha = 0.72;
        ctx.fillStyle = "#101018";
        ctx.fillRect(0, 0, width, this.height);

        ctx.globalAlpha = 1;
        ctx.fillStyle = "#d6a64f";
        ctx.font = "15px monospace";
        ctx.textAlign = "left";

        const player = state.player;

        // Колонки подобраны так, чтобы надписи не наезжали друг на друга
        // при холсте 1280 пикселов.
        this.#drawHealth(ctx, player);
        this.#text(ctx, `Очки: ${state.score}`, 400, 27);
        this.#text(ctx, `Уровень: ${state.levelIndex + 1}/${state.levels} — ${state.levelTitle}`, 560, 27);
        this.#text(ctx, `Жизни: ${state.lives}`, 940, 27);
        this.#text(ctx, `Ключи: ${player?.keys ?? 0}`, 1090, 27);

        if (state.message) {
            ctx.fillStyle = "#f0d090";
            ctx.textAlign = "center";
            this.#text(ctx, state.message, width / 2, this.height + 24);
        }

        ctx.restore();
    }

    #drawHealth(ctx, player) {
        const x = this.padding;
        const y = 15;
        const width = 220;
        const height = 16;

        const current = player?.lifetime ?? 0;
        const maximum = player?.maxLifetime ?? 100;
        const ratio = maximum === 0 ? 0 : Math.max(0, Math.min(1, current / maximum));

        ctx.fillStyle = "#3a3a48";
        ctx.fillRect(x, y, width, height);

        ctx.fillStyle = ratio > 0.5 ? "#4f9d5d" : ratio > 0.25 ? "#c9a227" : "#b03a3a";
        ctx.fillRect(x, y, width * ratio, height);

        ctx.strokeStyle = "#6a6a7a";
        ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);

        ctx.font = "14px monospace";
        this.#text(ctx, `${Math.round(current)} / ${maximum}`, x + width + 12, 28);
        ctx.font = "15px monospace";
    }

    #text(ctx, text, x, y) {
        ctx.fillText(text, x, y);
    }
}

const hud = new Hud();

export default hud;