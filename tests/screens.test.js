import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import { Screens } from "../src/ui/screens.js";
import { createMockElement, installMockDom } from "./helpers/mockDom.js";

let elements = null;
let screens = null;
let dom = null;

beforeEach(() => {
    dom = installMockDom();
    elements = {
        overlay: createMockElement("div"),
        title: createMockElement("h2"),
        text: createMockElement("p"),
        stats: createMockElement("p"),
        startButton: createMockElement("button"),
        form: createMockElement("form"),
        recordName: createMockElement("input"),
        records: createMockElement("table"),
        recordsBody: createMockElement("tbody"),
        document
    };
    screens = new Screens(elements);
});

test("screens.show: меню показывает заголовок и кнопку старта", () => {
    screens.show("menu");

    assert.equal(elements.title.textContent, "Assassin's Dungeon");
    assert.equal(elements.startButton.textContent, "Начать игру");
    assert.equal(elements.overlay.style.display, "");
    assert.equal(elements.form.style.display, "none");
    assert.equal(elements.records.style.display, "none");
});

test("screens.show: none прячет наложение целиком", () => {
    screens.show("menu");
    screens.show("none");

    assert.equal(screens.current, "none");
    assert.equal(elements.overlay.style.display, "none");
});

test("screens.show: во время загрузки кнопок нет", () => {
    screens.show("loading");

    assert.equal(elements.startButton.style.display, "none");
    assert.equal(elements.title.textContent, "Загрузка…");
});

test("screens.show: на паузе кнопка предлагает продолжить", () => {
    screens.show("paused");

    assert.equal(elements.startButton.textContent, "Продолжить");
    assert.equal(elements.startButton.style.display, "");
});

test("screens.show: после проигрыша видны итоги и форма рекорда", () => {
    screens.show("dead", { stats: "Очки: 120", name: "Аня" });

    assert.equal(elements.title.textContent, "Игра окончена");
    assert.equal(elements.stats.textContent, "Очки: 120");
    assert.equal(elements.stats.style.display, "");
    assert.equal(elements.form.style.display, "");
    assert.equal(elements.records.style.display, "");
    assert.equal(elements.recordName.value, "Аня");
});

test("screens.show: после победы свой заголовок", () => {
    screens.show("won", { stats: "Очки: 500" });

    assert.equal(elements.title.textContent, "Победа!");
});

test("screens.renderRecords: заполняет таблицу по строкам", () => {
    const count = screens.renderRecords([
        { name: "Аня", score: 300, level: 2 },
        { name: "Боря", score: 200, level: 1 }
    ]);

    assert.equal(count, 2);
    assert.equal(elements.recordsBody.children.length, 2);

    const [firstRow] = elements.recordsBody.children;

    assert.equal(firstRow.children.length, 4);
    assert.equal(firstRow.children[0].textContent, "1");
    assert.equal(firstRow.children[1].textContent, "Аня");
    assert.equal(firstRow.children[2].textContent, "300");
});

test("screens.renderRecords: новая строка подсвечивается", () => {
    screens.renderRecords([
        { name: "Аня", score: 300, level: 2 },
        { name: "Боря", score: 200, level: 1 }
    ], 1);

    const [first, second] = elements.recordsBody.children;

    assert.equal(first.classList.contains("record-new"), false);
    assert.equal(second.classList.contains("record-new"), true);
});

test("screens.renderRecords: повторный вызов заменяет строки", () => {
    screens.renderRecords([{ name: "Аня", score: 300, level: 1 }]);
    screens.renderRecords([]);

    assert.equal(elements.recordsBody.children.length, 0);
});

test("screens.readName: обрезает пробелы и ограничивает длину", () => {
    elements.recordName.value = "   Аня   ";
    assert.equal(screens.readName(), "Аня");

    elements.recordName.value = "";
    assert.equal(screens.readName(), "Игрок");

    elements.recordName.value = "о".repeat(40);
    assert.equal(screens.readName().length, 20);
});