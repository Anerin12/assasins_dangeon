import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import recordManager, { RecordManager } from "../src/managers/recordManager.js";
import { installMockStorage } from "./helpers/mockStorage.js";

let storage = null;

beforeEach(() => {
    storage?.restore();
    storage = null;
    recordManager.clear();
});

function useStorage(options) {
    storage = installMockStorage(options);

    return storage;
}

test("recordManager: пустое хранилище — пустая таблица", () => {
    useStorage();

    assert.deepEqual(recordManager.load(), []);
});

test("recordManager: записи сортируются по очкам", () => {
    useStorage();

    recordManager.add({ name: "Аня", score: 100 });
    recordManager.add({ name: "Боря", score: 300 });
    recordManager.add({ name: "Вера", score: 200 });

    assert.deepEqual(
        recordManager.load().map(record => record.name),
        ["Боря", "Вера", "Аня"]
    );
});

test("recordManager.add: возвращает занятое место", () => {
    useStorage();

    assert.equal(recordManager.add({ name: "Первый", score: 50 }), 1);
    assert.equal(recordManager.add({ name: "Лучший", score: 90 }), 1);
    assert.equal(recordManager.add({ name: "Слабый", score: 10 }), 3);
});

test("recordManager.add: хранит не больше limit записей", () => {
    useStorage();

    for (let index = 1; index <= 15; index += 1) {
        recordManager.add({ name: `Игрок ${index}`, score: index });
    }

    const records = recordManager.load();

    assert.equal(records.length, recordManager.limit);
    assert.equal(records[0].score, 15);
});

test("recordManager: результат за пределами таблицы не сохраняется", () => {
    useStorage();

    for (let index = 1; index <= 10; index += 1) {
        recordManager.add({ name: `Игрок ${index}`, score: 100 + index });
    }

    assert.equal(recordManager.add({ name: "Слабый", score: 1 }), null);
    assert.equal(recordManager.load().length, 10);
    assert.ok(!recordManager.load().some(record => record.name === "Слабый"));
});

test("recordManager: в записи есть уровень и дата", () => {
    useStorage();

    recordManager.add({ name: "Аня", score: 42, level: 2 });

    const [record] = recordManager.load();

    assert.equal(record.level, 2);
    assert.equal(typeof record.date, "string");
    assert.ok(record.date.length > 0);
});

test("recordManager: повреждённый JSON не роняет игру", () => {
    useStorage({ initial: { "assassins-dungeon.records": "{это не json" } });

    assert.deepEqual(recordManager.load(), []);
});

test("recordManager: данные неверной формы отбрасываются", () => {
    useStorage({ initial: { "assassins-dungeon.records": JSON.stringify([{ name: 1 }, "мусор", { name: "Ок", score: 5 }]) } });

    const records = recordManager.load();

    assert.equal(records.length, 1);
    assert.equal(records[0].name, "Ок");
});

test("recordManager: запрещённое хранилище не роняет игру", () => {
    useStorage({ throws: true });

    assert.deepEqual(recordManager.load(), []);
    assert.doesNotThrow(() => recordManager.add({ name: "Аня", score: 10 }));
    assert.doesNotThrow(() => recordManager.clear());
});

test("recordManager: clear очищает таблицу", () => {
    useStorage();

    recordManager.add({ name: "Аня", score: 10 });
    recordManager.clear();

    assert.deepEqual(recordManager.load(), []);
});

test("recordManager: можно создать отдельный экземпляр с другим ключом", () => {
    useStorage();

    const other = new RecordManager(globalThis.localStorage, { key: "другой-ключ", limit: 3 });

    other.add({ name: "Аня", score: 10 });

    assert.equal(other.load().length, 1);
    assert.deepEqual(recordManager.load(), [], "общая таблица не тронута");
});