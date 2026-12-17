#!/usr/bin/env node
/**
 * Проверка игры в настоящем браузере через отладочный протокол Chrome.
 *
 * Запускает headless Chrome, открывает страницу, собирает сообщения консоли
 * и ошибки, затем снимает экран. Нужна, чтобы видеть то, что не видно
 * из модульных тестов: ошибки загрузки модулей, обращение к отсутствующим
 * элементам, зависание на этапе загрузки ассетов.
 *
 * Запуск (сервер должен быть уже поднят):
 *   node tools/browser-check.js
 *   node tools/browser-check.js --url "http://localhost:3001/?autostart=1&level=2" --shot /tmp/l2.png
 */

import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);

function option(name, fallback) {
    const index = args.indexOf(`--${name}`);

    return index === -1 ? fallback : args[index + 1];
}

const URL_TO_OPEN = option("url", "http://localhost:3001/?autostart=1&level=1");
const SHOT = option("shot", null);
const WAIT_MS = Number(option("wait", 8000));
const PORT = Number(option("port", 9333));
const SCRIPT = option("script", null);

// Профиль можно переиспользовать: тогда между запусками сохраняется
// localStorage — это нужно, например, чтобы наполнить таблицу рекордов.
const profile = option("profile", null) ?? mkdtempSync(join(tmpdir(), "assassins-chrome-"));

const chrome = spawn("google-chrome", [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--window-size=1400,1000",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    "about:blank"
], { stdio: "ignore" });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function findTarget() {
    for (let attempt = 0; attempt < 40; attempt += 1) {
        try {
            const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
            const targets = await response.json();
            const page = targets.find(target => target.type === "page");

            if (page) {
                return page.webSocketDebuggerUrl;
            }
        } catch {
            // Chrome ещё не поднялся — пробуем снова.
        }

        await sleep(250);
    }

    throw new Error("Не удалось подключиться к отладочному порту Chrome");
}

async function main() {
    const socketUrl = await findTarget();

    const socket = new WebSocket(socketUrl);
    const pending = new Map();
    const messages = [];
    const errors = [];
    let nextId = 1;

    const send = (method, params = {}) => new Promise(resolve => {
        const id = nextId;
        nextId += 1;
        pending.set(id, resolve);
        socket.send(JSON.stringify({ id, method, params }));
    });

    socket.addEventListener("message", event => {
        const message = JSON.parse(event.data);

        if (message.id !== undefined) {
            pending.get(message.id)?.(message.result ?? {});
            pending.delete(message.id);

            return;
        }

        if (message.method === "Runtime.consoleAPICalled") {
            const text = message.params.args
                .map(argument => argument.value ?? argument.description ?? argument.type)
                .join(" ");

            messages.push(`${message.params.type}: ${text}`);

            if (message.params.type === "error") {
                errors.push(text);
            }
        }

        if (message.method === "Runtime.exceptionThrown") {
            const details = message.params.exceptionDetails;
            errors.push(details.exception?.description ?? details.text);
        }
    });

    await new Promise(resolve => socket.addEventListener("open", resolve));

    await send("Runtime.enable");
    await send("Page.enable");
    await send("Page.navigate", { url: URL_TO_OPEN });

    await sleep(WAIT_MS);

    if (SCRIPT !== null) {
        const result = await send("Runtime.evaluate", {
            expression: SCRIPT,
            returnByValue: true,
            awaitPromise: true
        });

        console.log("скрипт       :", JSON.stringify(result.result?.value ?? null));
    }

    const probe = await send("Runtime.evaluate", {
        expression: `(() => {
            const title = document.getElementById("overlay-title");
            const overlay = document.getElementById("game-overlay");
            return JSON.stringify({
                overlayVisible: overlay ? overlay.style.display !== "none" : null,
                title: title ? title.textContent : null,
                overlay: overlay ? overlay.style.display : null
            });
        })()`,
        returnByValue: true
    });

    if (SHOT) {
        const shot = await send("Page.captureScreenshot", { format: "png" });

        if (shot.data) {
            writeFileSync(SHOT, Buffer.from(shot.data, "base64"));
        }
    }

    console.log("адрес        :", URL_TO_OPEN);
    console.log("сообщений    :", messages.length);
    console.log("ошибок       :", errors.length);
    console.log("состояние    :", probe.result?.value ?? "(не получено)");

    if (messages.length > 0) {
        console.log("\nконсоль:");
        messages.slice(0, 20).forEach(message => console.log("  " + message));
    }

    if (errors.length > 0) {
        console.log("\nОШИБКИ:");
        errors.slice(0, 10).forEach(error => console.log("  " + error));
    }

    if (SHOT) {
        console.log("\nснимок       :", SHOT);
    }

    socket.close();
    chrome.kill();
}

main()
    .catch(error => {
        console.error("Проверка не удалась:", error.message);
        chrome.kill();
        process.exitCode = 1;
    });
