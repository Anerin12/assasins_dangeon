/**
 * Заглушка fetch с набором маршрутов.
 *
 * Ключ маршрута сопоставляется с запрошенным адресом либо целиком, либо
 * по окончанию строки. Второе важно: `mapManager` запрашивает карту
 * относительным путём, а тайлсет — уже собранным абсолютным URL
 * (`new URL(...).href`). Благодаря сравнению по окончанию один и тот же
 * ключ подходит обоим случаям.
 *
 * Пример:
 *   const net = installMockFetch({
 *       "/assets/maps/level-1.json": { json: { width: 2, height: 2 } },
 *       "dungeon-01.tsx": { text: "<tileset/>" }
 *   });
 *   t.after(() => net.restore());
 */
const original = globalThis.fetch;

export function installMockFetch(routes = {}) {
    const calls = [];

    function resolveRoute(url) {
        if (Object.hasOwn(routes, url)) {
            return routes[url];
        }

        const key = Object.keys(routes).find(candidate => url.endsWith(candidate));

        return key === undefined ? null : routes[key];
    }

    globalThis.fetch = async (url) => {
        const href = String(url);
        calls.push(href);

        const route = resolveRoute(href);

        if (route === null) {
            return {
                ok: false,
                status: 404,
                statusText: "Not Found",
                url: href,
                json: async () => { throw new Error(`404: ${href}`); },
                text: async () => { throw new Error(`404: ${href}`); },
                arrayBuffer: async () => { throw new Error(`404: ${href}`); }
            };
        }

        const status = route.status ?? 200;

        return {
            ok: status >= 200 && status < 300,
            status,
            statusText: route.statusText ?? "OK",
            url: href,
            json: async () => route.json,
            text: async () => route.text ?? "",
            arrayBuffer: async () => route.arrayBuffer ?? new ArrayBuffer(8)
        };
    };

    return {
        /** Адреса всех запросов в порядке обращения. */
        calls,

        /** Какие адреса были запрошены (без повторов, в порядке обращения). */
        urls() {
            return [...new Set(calls)];
        },

        restore() {
            if (original === undefined) {
                delete globalThis.fetch;
            } else {
                globalThis.fetch = original;
            }
        }
    };
}
