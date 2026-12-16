/**
 * Заглушка localStorage.
 *
 * Режим `throws` воспроизводит поведение браузера, когда хранилище
 * недоступно (приватный режим, запрет сторонних данных): любой доступ
 * бросает исключение. Игра не должна из-за этого падать.
 *
 * Пример:
 *   const storage = installMockStorage({ initial: { records: "[]" } });
 *   const blocked = installMockStorage({ throws: true });
 *   t.after(() => storage.restore());
 */
const original = globalThis.localStorage;

export function installMockStorage({ initial = {}, throws = false } = {}) {
    const data = new Map(
        Object.entries(initial).map(([key, value]) => [String(key), String(value)])
    );

    const store = {
        get length() {
            return data.size;
        },

        key(index) {
            return [...data.keys()][index] ?? null;
        },

        getItem(key) {
            const name = String(key);

            return data.has(name) ? data.get(name) : null;
        },

        setItem(key, value) {
            data.set(String(key), String(value));
        },

        removeItem(key) {
            data.delete(String(key));
        },

        clear() {
            data.clear();
        }
    };

    const deny = (method) => {
        throw new Error(`Доступ к localStorage запрещён: ${method}`);
    };

    const installed = throws
        ? {
            get length() { return deny("length"); },
            key: () => deny("key"),
            getItem: () => deny("getItem"),
            setItem: () => deny("setItem"),
            removeItem: () => deny("removeItem"),
            clear: () => deny("clear")
        }
        : store;

    globalThis.localStorage = installed;

    return {
        /** Хранилище в памяти — удобно проверять, что реально записалось. */
        store,

        restore() {
            if (original === undefined) {
                delete globalThis.localStorage;
            } else {
                globalThis.localStorage = original;
            }
        }
    };
}
