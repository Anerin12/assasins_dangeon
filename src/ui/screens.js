/**
 * Экраны игры поверх холста: старт, пауза, окончание партии, рекорды.
 *
 * Логика вынесена из `main.js` отдельным объектом: так её можно проверить
 * тестами с подставными элементами, не поднимая браузер.
 */

const SCREENS = {
    menu: {
        title: "Assassin's Dungeon",
        text: "Исследуй подземелье, собери ключ и выйди к порталу.",
        buttons: { start: "Начать игру" },
        records: false,
        form: false
    },
    loading: {
        title: "Загрузка…",
        text: "Готовим карту и звуки.",
        buttons: {},
        records: false,
        form: false
    },
    paused: {
        title: "Пауза",
        text: "Esc или кнопка ниже — продолжить.",
        buttons: { start: "Продолжить" },
        records: false,
        form: false
    },
    dead: {
        title: "Игра окончена",
        text: "Попробуй ещё раз — или посмотри, кто впереди.",
        buttons: { start: "Начать заново" },
        records: true,
        form: true
    },
    won: {
        title: "Победа!",
        text: "Подземелье пройдено до конца.",
        buttons: { start: "Начать заново" },
        records: true,
        form: true
    },
    records: {
        title: "Таблица рекордов",
        text: "Результаты сохраняются в браузере.",
        buttons: { start: "Начать игру" },
        records: true,
        form: false
    }
};

export class Screens {
    constructor(elements = {}) {
        this.elements = elements;
        this.current = "none";
    }

    /**
     * Показывает экран; `none` прячет наложение целиком.
     * @param {string} name одно из `menu`, `loading`, `paused`, `dead`, `won`, `records`, `none`
     * @param {{stats?: string, name?: string}} [data]
     */
    show(name, data = {}) {
        const { elements } = this;

        if (name === "none" || SCREENS[name] === undefined) {
            this.current = "none";
            this.#toggle(elements.overlay, false);

            return this.current;
        }

        const screen = SCREENS[name];

        this.current = name;

        this.#toggle(elements.overlay, true);
        this.#text(elements.title, screen.title);
        this.#text(elements.text, screen.text);

        // Кнопка старта служит и «продолжить», и «начать заново».
        if (elements.startButton) {
            this.#toggle(elements.startButton, screen.buttons.start !== undefined);
            this.#text(elements.startButton, screen.buttons.start ?? "");
        }

        if (elements.stats) {
            this.#toggle(elements.stats, Boolean(data.stats));
            this.#text(elements.stats, data.stats ?? "");
        }

        this.#toggle(elements.form ?? null, screen.form);
        this.#toggle(elements.records, screen.records);

        if (screen.form && elements.recordName) {
            elements.recordName.value = data.name ?? elements.recordName.value ?? "";
        }

        return this.current;
    }

    /** Заполняет таблицу рекордов. */
    renderRecords(records, highlight = -1) {
        const body = this.elements.recordsBody;

        if (!body) {
            return 0;
        }

        body.replaceChildren();

        records.forEach((record, index) => {
            const row = this.#createRow([
                String(index + 1),
                record.name,
                String(record.score),
                String(record.level ?? 1)
            ], index === highlight);

            body.appendChild?.(row);
        });

        return records.length;
    }

    /** Имя из поля ввода; пустая строка заменяется на «Игрок». */
    readName() {
        const value = this.elements.recordName?.value ?? "";

        return value.trim().slice(0, 20) || "Игрок";
    }

    #createRow(cells, highlighted) {
        const document_ = this.elements.document ?? globalThis.document;
        const row = document_?.createElement?.("tr") ?? { children: [] };

        if (highlighted) {
            row.classList?.add?.("record-new");
        }

        for (const value of cells) {
            const cell = document_?.createElement?.("td") ?? { textContent: "" };

            cell.textContent = value;
            row.appendChild?.(cell);
        }

        return row;
    }

    #toggle(element, visible) {
        if (!element) {
            return;
        }

        element.style.display = visible ? "" : "none";
        element.classList?.toggle?.("hidden", !visible);
    }

    #text(element, value) {
        if (element) {
            element.textContent = value;
        }
    }
}

export default Screens;