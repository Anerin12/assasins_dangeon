/**
 * Заглушка конструктора Image.
 *
 * Продовый код создаёт изображение так:
 *   const image = new Image();
 *   image.onload = resolve;      // обработчик ставится ДО присваивания src
 *   image.onerror = reject;
 *   image.src = path;
 *
 * Поэтому `src` не может вызвать onload синхронно — обработчика ещё нет.
 * Событие отправляется микротаской, то есть после текущего синхронного блока.
 *
 * Пример:
 *   const images = installMockImage({ width: 96, height: 128, fail: ["broken"] });
 *   t.after(() => images.restore());
 */
const original = globalThis.Image;

export function installMockImage({ width = 96, height = 128, fail = [] } = {}) {
    // Класс объявлен внутри функции, чтобы замкнуть width/height/fail.
    class MockImage {
        constructor() {
            this.width = width;
            this.height = height;
            this.naturalWidth = width;
            this.naturalHeight = height;
            this.complete = false;
            this.onload = null;
            this.onerror = null;
            this._src = "";
        }

        set src(path) {
            this._src = String(path);

            queueMicrotask(() => {
                if (fail.some(pattern => this._src.includes(pattern))) {
                    this.onerror?.(new Error(`Не удалось загрузить изображение: ${this._src}`));
                    return;
                }

                this.complete = true;
                this.onload?.();
            });
        }

        get src() {
            return this._src;
        }
    }

    globalThis.Image = MockImage;

    return {
        MockImage,

        restore() {
            if (original === undefined) {
                delete globalThis.Image;
            } else {
                globalThis.Image = original;
            }
        }
    };
}
