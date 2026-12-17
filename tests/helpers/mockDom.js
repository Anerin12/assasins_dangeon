/**
 * Минимальные document и window для менеджеров, работающих с браузером.
 *
 * Что здесь важно:
 *   - `window.location.href` — `mapManager.loadTilesets` строит адрес тайлсета
 *     как `new URL(mapPath, window.location.href)`. Без этого тест падает
 *     с `ReferenceError: window is not defined`, и по тексту ошибки причина
 *     не очевидна.
 *   - события не доставляются браузером, поэтому у элемента есть `dispatch`,
 *     а у `window` — `runFrames`: тест сам решает, когда «наступит» событие.
 *     `requestAnimationFrame` НЕ вызывает колбэк сам — иначе цикл игры
 *     на `setTimeout`/rAF будет крутиться вечно и тест не завершится.
 *
 * Пример:
 *   const canvas = createMockElement("canvas", { width: 1280, height: 768 });
 *   const dom = installMockDom({ elements: { "game-canvas": canvas } });
 *   t.after(() => dom.restore());
 */
const original = {
    document: globalThis.document,
    window: globalThis.window
};

export function createMockElement(tagName = "div", options = {}) {
    const listeners = new Map();

    const element = {
        tagName: String(tagName).toUpperCase(),
        width: options.width ?? 0,
        height: options.height ?? 0,
        style: {},
        dataset: {},
        children: [],
        textContent: "",
        innerHTML: "",
        disabled: false,
        context: options.context ?? null,

        classList: (() => {
            const classes = new Set(options.classes ?? []);

            return {
                add: (...names) => names.forEach(name => classes.add(name)),
                remove: (...names) => names.forEach(name => classes.delete(name)),
                contains: name => classes.has(name),
                containsAll: () => [...classes],
                toggle: (name) => {
                    if (classes.has(name)) {
                        classes.delete(name);
                        return false;
                    }

                    classes.add(name);
                    return true;
                }
            };
        })(),

        addEventListener(type, handler) {
            if (!listeners.has(type)) {
                listeners.set(type, []);
            }

            listeners.get(type).push(handler);
        },

        removeEventListener(type, handler) {
            const handlers = listeners.get(type) ?? [];
            const index = handlers.indexOf(handler);

            if (index >= 0) {
                handlers.splice(index, 1);
            }
        },

        /** Слушатели указанного события — чтобы проверить, что их навесили. */
        listenersOf(type) {
            return [...(listeners.get(type) ?? [])];
        },

        /** Ручная доставка события. Возвращает число вызванных обработчиков. */
        dispatch(type, event = {}) {
            const handlers = [...(listeners.get(type) ?? [])];

            for (const handler of handlers) {
                handler(event);
            }

            return handlers.length;
        },

        appendChild(child) {
            element.children.push(child);
            return child;
        },

        removeChild(child) {
            const index = element.children.indexOf(child);

            if (index >= 0) {
                element.children.splice(index, 1);
            }

            return child;
        },

        replaceChildren(...nodes) {
            element.children.length = 0;

            for (const node of nodes) {
                element.children.push(node);
            }
        },

        getContext(kind) {
            return kind === "2d" ? element.context : null;
        },

        getBoundingClientRect() {
            return options.rect ?? {
                left: 0,
                top: 0,
                width: element.width,
                height: element.height,
                right: element.width,
                bottom: element.height
            };
        },

        focus() {},
        blur() {}
    };

    return element;
}

export function createMockDocument(elements = {}) {
    return {
        body: createMockElement("body"),
        createElement: tagName => createMockElement(tagName),
        getElementById: id => (Object.hasOwn(elements, id) ? elements[id] : null),
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {}
    };
}

export function createMockWindow() {
    const frames = [];
    let nextFrameId = 1;

    return {
        location: {
            href: "http://localhost:3001/",
            origin: "http://localhost:3001",
            pathname: "/"
        },

        /** Кадры, ожидающие выполнения. */
        pendingFrames: frames,

        addEventListener() {},
        removeEventListener() {},

        requestAnimationFrame(callback) {
            const id = nextFrameId;
            nextFrameId += 1;

            frames.push({ id, callback });

            return id;
        },

        cancelAnimationFrame(id) {
            const index = frames.findIndex(frame => frame.id === id);

            if (index >= 0) {
                frames.splice(index, 1);
            }
        },

        /** Выполнить накопленные кадры вручную: тест управляет временем сам. */
        runFrames(count = 1, timestamp = 0) {
            let done = 0;

            for (let i = 0; i < count; i += 1) {
                const frame = frames.shift();

                if (!frame) {
                    break;
                }

                frame.callback(timestamp);
                done += 1;
            }

            return done;
        }
    };
}

export function installMockDom({ elements = {} } = {}) {
    const document = createMockDocument(elements);
    const window = createMockWindow();

    globalThis.document = document;
    globalThis.window = window;

    return {
        document,
        window,
        createElement: createMockElement,

        restore() {
            if (original.document === undefined) {
                delete globalThis.document;
            } else {
                globalThis.document = original.document;
            }

            if (original.window === undefined) {
                delete globalThis.window;
            } else {
                globalThis.window = original.window;
            }
        }
    };
}
