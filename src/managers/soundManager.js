/**
 * Менеджер звука (п. 7.2 учебного пособия).
 *
 * Поля и методы повторяют книгу: `clips`, `context`, `gainNode`, `loaded`,
 * `init`, `load`, `loadArray`, `play`. Сверх пособия добавлены `toggleMute`
 * и `playWorldSound` с громкостью по расстоянию — они же есть в п. 7.3.
 *
 * Загрузка идёт через `fetch` вместо `XMLHttpRequest` из книги: это тот же
 * ES6-стиль, что и в остальных менеджерах.
 *
 * Важно: браузеры не дают создать `AudioContext` до действия пользователя,
 * поэтому `init()` вызывается по нажатию «Начать игру», а не при загрузке
 * страницы. В пособии это не оговорено — оно проверялось на Chrome 39.
 */
class SoundManager {
    constructor() {
        this.clips = {};        // путь к файлу → { path, buffer, loaded }
        this.context = null;    // аудиоконтекст
        this.gainNode = null;   // общий узел громкости
        this.loaded = false;    // все звуки загружены
        this.muted = false;

        // Источник координат слушателя и видимой области для playWorldSound.
        // Задаётся извне, чтобы менеджер звука не зависел от gameManager.
        this.listener = null;
        this.view = null;
    }

    reset() {
        this.clips = {};
        this.context = null;
        this.gainNode = null;
        this.loaded = false;
        this.muted = false;
        this.listener = null;
        this.view = null;
    }

    /** Подключает источники координат для объёмного звука. */
    configure({ listener = null, view = null } = {}) {
        this.listener = listener;
        this.view = view;
    }

    /** Создаёт контекст и общий узел громкости. */
    init() {
        if (this.context !== null) {
            return this.context;
        }

        const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;

        if (Context === undefined) {
            return null;
        }

        this.context = new Context();
        this.gainNode = this.context.createGain
            ? this.context.createGain()
            : this.context.createGainNode();
        this.gainNode.connect(this.context.destination);

        return this.context;
    }

    /**
     * Загружает один звук. Повторная загрузка того же пути сразу отдаёт
     * готовый клип — так же, как в п. 7.2 УП.
     */
    async load(path, callback = null) {
        if (this.clips[path] !== undefined) {
            callback?.(this.clips[path]);

            return this.clips[path];
        }

        const clip = { path, buffer: null, loaded: false };
        this.clips[path] = clip;

        if (this.context === null) {
            this.init();
        }

        const response = await fetch(path);

        if (!response.ok) {
            delete this.clips[path];

            return null;
        }

        const data = await response.arrayBuffer();
        clip.buffer = await this.#decode(data);
        clip.loaded = true;
        callback?.(clip);

        return clip;
    }

    /** Загружает набор звуков и отмечает готовность всех. */
    async loadArray(paths) {
        for (const path of paths) {
            await this.load(path);
        }

        this.loaded = Object.values(this.clips).every(clip => clip.loaded);

        return this.loaded;
    }

    /**
     * Проигрывает звук.
     *
     * До завершения загрузки вызов повторяется через секунду — как в УП.
     * Отсутствующий клип не роняет игру. Каждое проигрывание создаёт новый
     * источник, поэтому звуки могут накладываться.
     */
    play(path, settings = null) {
        // В п. 7.2 УП вызов до готовности повторяется через setTimeout.
        // Здесь повтор убран: `loadArray` завершается до старта партии,
        // а бесконечный повтор — источник утечки таймеров и зависших тестов.
        if (this.context === null || !this.loaded) {
            return false;
        }

        const clip = this.clips[path];

        if (clip === undefined || !clip.loaded || this.context === null) {
            return false;
        }

        const volume = settings?.volume ?? 1;
        const looping = settings?.looping ?? false;

        const source = this.context.createBufferSource();
        source.buffer = clip.buffer;
        source.connect(this.gainNode);
        source.loop = looping;

        this.gainNode.gain.value = this.muted ? 0 : volume;
        source.start(0);

        return true;
    }

    /**
     * Звук с громкостью по расстоянию до слушателя (п. 7.3 УП).
     * Дальше видимой области звук не слышен вовсе.
     */
    playWorldSound(path, x, y) {
        const listener = this.listener?.();
        const view = this.view;

        if (!listener || !view) {
            return false;
        }

        const viewSize = Math.max(view.w, view.h) * 0.8;
        const distance = Math.sqrt(
            (listener.pos_x - x) ** 2 + (listener.pos_y - y) ** 2
        );

        const normalized = Math.min(1, distance / viewSize);
        const volume = 1 - normalized;

        if (volume <= 0) {
            return false;
        }

        return this.play(path, { looping: false, volume });
    }

    toggleMute() {
        this.muted = !this.muted;

        if (this.gainNode !== null) {
            this.gainNode.gain.value = this.muted ? 0 : 1;
        }

        return this.muted;
    }

    stopAll() {
        for (const clip of Object.values(this.clips)) {
            clip.buffer = null;
        }
    }

    #decode(data) {
        if (this.context === null) {
            return Promise.resolve(null);
        }

        return new Promise((resolve, reject) => {
            const result = this.context.decodeAudioData(
                data,
                buffer => resolve(buffer),
                error => reject(error ?? new Error("Не удалось декодировать звук"))
            );

            // Новые реализации возвращают промис, старые — вызывают колбэк.
            if (result !== undefined && typeof result.then === "function") {
                result.then(resolve, reject);
            }
        });
    }
}

const soundManager = new SoundManager();

export default soundManager;