/**
 * Заглушка AudioContext (Web Audio API) для менеджера звука.
 *
 * Повторяет состав, который использует учебное пособие (п. 7.2):
 *   - `createGain()` и устаревший `createGainNode()` как запасной вариант;
 *   - узел громкости с полем `gain.value`;
 *   - источник буфера с `buffer`, `connect`, `start`, `loop`;
 *   - `decodeAudioData` в виде, вызывающем переданный обработчик.
 *
 * Пример:
 *   const audio = installMockAudio();
 *   t.after(() => audio.restore());
 *   soundManager.init();
 *   audio.contexts[0].gainNode.gain.value;
 */
const original = {
    AudioContext: globalThis.AudioContext,
    webkitAudioContext: globalThis.webkitAudioContext
};

export function installMockAudio() {
    const contexts = [];

    class MockGainNode {
        constructor() {
            this.gain = { value: 1 };
            this.connected = [];
        }

        connect(node) {
            this.connected.push(node);
            return node;
        }

        disconnect() {
            this.connected.length = 0;
        }
    }

    class MockBufferSource {
        constructor() {
            this.buffer = null;
            this.loop = false;
            this.connected = [];
            this.started = [];
            this.stopped = [];
        }

        connect(node) {
            this.connected.push(node);
            return node;
        }

        start(when = 0) {
            this.started.push(when);
        }

        stop(when = 0) {
            this.stopped.push(when);
        }
    }

    class MockAudioContext {
        constructor() {
            this.destination = { name: "destination", connected: [] };
            this.sampleRate = 48000;
            this.state = "running";
            this.gainNodes = [];
            this.bufferSources = [];

            contexts.push(this);
        }

        createGain() {
            const node = new MockGainNode();
            this.gainNodes.push(node);

            return node;
        }

        // Устаревшее имя — учебное пособие использует его как запасной вариант.
        createGainNode() {
            return this.createGain();
        }

        createBufferSource() {
            const source = new MockBufferSource();
            this.bufferSources.push(source);

            return source;
        }

        decodeAudioData(buffer, onSuccess, onError) {
            const decoded = {
                decoded: true,
                byteLength: buffer?.byteLength ?? 0,
                duration: 1
            };

            onSuccess?.(decoded);

            return Promise.resolve(decoded);
        }
    }

    globalThis.AudioContext = MockAudioContext;
    globalThis.webkitAudioContext = MockAudioContext;

    return {
        contexts,
        MockAudioContext,

        /** Первый созданный контекст — обычно он и нужен тесту. */
        get context() {
            return contexts[0] ?? null;
        },

        restore() {
            for (const name of ["AudioContext", "webkitAudioContext"]) {
                if (original[name] === undefined) {
                    delete globalThis[name];
                } else {
                    globalThis[name] = original[name];
                }
            }
        }
    };
}
