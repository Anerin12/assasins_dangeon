import { ACTIONS, KEY_BIND } from "../config/constants.js";

/**
 * Менеджер событий (п. 4.3 учебного пособия).
 *
 * Два массива, как в книге: `bind` сопоставляет код клавиши действию,
 * `action` хранит, какие действия сейчас активны. Игровые объекты и
 * gameManager читают `action`, а не подписываются на события сами —
 * поэтому управление не размазывается по коду.
 *
 * Сверх пособия добавлено поле `mouse` с координатами указателя в системе
 * координат карты (это рекомендованное расширение из конца п. 4.3).
 */
class EventsManager {
    constructor() {
        this.bind = { ...KEY_BIND }; // код клавиши → название действия
        this.action = {};            // название действия → нажато ли
        this.mouse = { x: 0, y: 0, inside: false };
        this.canvas = null;

        // Обработчики передаются в addEventListener как есть, поэтому
        // сохраняем привязку к this.
        this.onKeyDown = this.onKeyDown.bind(this);
        this.onKeyUp = this.onKeyUp.bind(this);
        this.onMouseDown = this.onMouseDown.bind(this);
        this.onMouseUp = this.onMouseUp.bind(this);
        this.onMouseMove = this.onMouseMove.bind(this);
    }

    /** Настраивает слушатели: мышь — на холсте, клавиатура — на странице. */
    setup(canvas) {
        this.canvas = canvas;

        canvas.addEventListener("mousedown", this.onMouseDown);
        canvas.addEventListener("mouseup", this.onMouseUp);
        canvas.addEventListener("mousemove", this.onMouseMove);

        document.body.addEventListener("keydown", this.onKeyDown);
        document.body.addEventListener("keyup", this.onKeyUp);
    }

    /** Снять слушатели — нужно при перезапуске игры и в тестах. */
    teardown() {
        if (this.canvas !== null) {
            this.canvas.removeEventListener("mousedown", this.onMouseDown);
            this.canvas.removeEventListener("mouseup", this.onMouseUp);
            this.canvas.removeEventListener("mousemove", this.onMouseMove);
        }

        document.body.removeEventListener("keydown", this.onKeyDown);
        document.body.removeEventListener("keyup", this.onKeyUp);
    }

    onKeyDown(event) {
        const action = this.bind[event.keyCode];

        if (action === undefined) {
            return;
        }

        // Пробел и стрелки прокручивают страницу — гасим стандартное поведение.
        event.preventDefault?.();
        this.action[action] = true;
    }

    onKeyUp(event) {
        const action = this.bind[event.keyCode];

        if (action === undefined) {
            return;
        }

        this.action[action] = false;
    }

    onMouseDown() {
        this.action[ACTIONS.FIRE] = true;
    }

    onMouseUp() {
        this.action[ACTIONS.FIRE] = false;
    }

    /**
     * Координаты указателя переводятся в систему координат карты: холст может
     * быть отмасштабирован стилями, а камера сдвинута.
     */
    onMouseMove(event) {
        const { canvas } = this;

        if (canvas === null) {
            return;
        }

        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width === 0 ? 1 : canvas.width / rect.width;
        const scaleY = rect.height === 0 ? 1 : canvas.height / rect.height;

        this.mouse.x = (event.clientX - rect.left) * scaleX;
        this.mouse.y = (event.clientY - rect.top) * scaleY;
        this.mouse.inside = true;
    }

    /** Сбрасывает все действия — например, при потере фокуса окном. */
    reset() {
        this.action = {};
    }
}

const eventsManager = new EventsManager();

export default eventsManager;