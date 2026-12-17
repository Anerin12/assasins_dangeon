/**
 * Таблица рекордов.
 *
 * В учебном пособии её нет — это требование задания. Хранилище браузерное
 * (`localStorage`), поэтому любой доступ обёрнут в try/catch: в приватном
 * режиме браузер запрещает хранилище, и игра не должна из-за этого падать.
 */
export class RecordManager {
    constructor(storage = null, { key = "assassins-dungeon.records", limit = 10 } = {}) {
        this.key = key;
        this.limit = limit;
        this.storage = storage;
    }

    /** Хранилище берётся при первом обращении: в Node его может не быть. */
    get #store() {
        if (this.storage !== null) {
            return this.storage;
        }

        return globalThis.localStorage ?? null;
    }

    /** Записи таблицы, отсортированные по очкам. */
    load() {
        try {
            const raw = this.#store?.getItem(this.key);

            if (!raw) {
                return [];
            }

            const parsed = JSON.parse(raw);

            if (!Array.isArray(parsed)) {
                return [];
            }

            return parsed.filter(this.#isRecord).sort((a, b) => b.score - a.score);
        } catch {
            // Повреждённые данные или запрещённое хранилище — пустая таблица.
            return [];
        }
    }

    save(records) {
        try {
            this.#store?.setItem(this.key, JSON.stringify(records.slice(0, this.limit)));
        } catch {
            // Сохранить не удалось — игра продолжается без рекордов.
        }
    }

    /**
     * Добавляет результат и возвращает занятое место (1 — лучшее).
     * Возвращает `null`, если результат не попал в таблицу.
     */
    add(record) {
        const entry = {
            name: String(record.name ?? "Игрок").slice(0, 20) || "Игрок",
            score: Number(record.score) || 0,
            level: Number(record.level) || 1,
            date: record.date ?? new Date().toISOString()
        };

        const records = [...this.load(), entry].sort((a, b) => b.score - a.score);
        const place = records.indexOf(entry) + 1;

        this.save(records);

        return place <= this.limit ? place : null;
    }

    topN(count = this.limit) {
        return this.load().slice(0, count);
    }

    clear() {
        try {
            this.#store?.removeItem(this.key);
        } catch {
            // Ничего не поделать — хранилище недоступно.
        }
    }

    #isRecord(value) {
        return (
            value !== null &&
            typeof value === "object" &&
            typeof value.name === "string" &&
            typeof value.score === "number"
        );
    }
}

const recordManager = new RecordManager();

export default recordManager;