/**
 * Заглушка контекста холста (CanvasRenderingContext2D).
 *
 * В отличие от пустого объекта, записывает каждый вызов в журнал `calls`,
 * поэтому тесты могут проверять не только «не упало», но и что именно
 * и в каком порядке было нарисовано.
 *
 * Пример:
 *   const ctx = new MockContext();
 *   ctx.clearRect(0, 0, 1280, 768);
 *   ctx.drawImage(image, 0, 0, 16, 16, 0, 0, 16, 16);
 *
 *   ctx.methods()                    // ["clearRect", "drawImage"]
 *   ctx.callsOf("drawImage")         // [[image, 0, 0, 16, 16, 0, 0, 16, 16]] — аргументы
 *   ctx.countOf("drawImage")         // 1
 *   ctx.reset()                      // очистить журнал
 */
export class MockContext {
    constructor({ width = 1280, height = 768 } = {}) {
        this.calls = [];

        // Настоящий контекст ссылается на свой холст; код это использует.
        this.canvas = { width, height };

        // Записываемые свойства. Присваивание им ничего не делает,
        // но тест может их прочитать после отрисовки.
        this.globalAlpha = 1;
        this.fillStyle = "#000000";
        this.strokeStyle = "#000000";
        this.font = "10px sans-serif";
        this.textAlign = "left";
        this.imageSmoothingEnabled = true;
    }

    #log(method, args) {
        this.calls.push({ method, args: [...args] });
    }

    clearRect(...args) { this.#log("clearRect", args); }
    drawImage(...args) { this.#log("drawImage", args); }
    fillRect(...args) { this.#log("fillRect", args); }
    strokeRect(...args) { this.#log("strokeRect", args); }
    beginPath(...args) { this.#log("beginPath", args); }
    closePath(...args) { this.#log("closePath", args); }
    arc(...args) { this.#log("arc", args); }
    fill(...args) { this.#log("fill", args); }
    stroke(...args) { this.#log("stroke", args); }
    moveTo(...args) { this.#log("moveTo", args); }
    lineTo(...args) { this.#log("lineTo", args); }
    rect(...args) { this.#log("rect", args); }
    clip(...args) { this.#log("clip", args); }
    fillText(...args) { this.#log("fillText", args); }
    strokeText(...args) { this.#log("strokeText", args); }
    save(...args) { this.#log("save", args); }
    restore(...args) { this.#log("restore", args); }
    translate(...args) { this.#log("translate", args); }
    scale(...args) { this.#log("scale", args); }
    setTransform(...args) { this.#log("setTransform", args); }

    // Ширина вычисляется от длины строки — детерминированно и без шрифтов.
    measureText(text) {
        this.#log("measureText", [text]);
        return { width: String(text).length * 6 };
    }

    /** Имена вызванных методов в порядке вызова. */
    methods() {
        return this.calls.map(call => call.method);
    }

    /** Аргументы всех вызовов указанного метода. */
    callsOf(method) {
        return this.calls
            .filter(call => call.method === method)
            .map(call => call.args);
    }

    /** Сколько раз был вызван указанный метод. */
    countOf(method) {
        return this.callsOf(method).length;
    }

    /** Очистить журнал, не заменяя массив (ссылки на this.calls остаются валидными). */
    reset() {
        this.calls.length = 0;
    }
}
