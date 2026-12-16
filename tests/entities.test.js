
import test from "node:test";
import assert from "node:assert/strict";

import Entity from "../src/entity/entity.js";
import Player from "../src/entity/player.js";
import Enemy from "../src/entity/enemy.js";

test("Entity: создание с координатами и свойствами", () => {
    const properties = { name: "test" };
    const entity = new Entity(10, 20, properties);

    assert.equal(entity.x, 10);
    assert.equal(entity.y, 20);
    assert.equal(entity.properties, properties);
});

test("Entity: методы update и draw существуют", () => {
    const entity = new Entity(0, 0);

    assert.doesNotThrow(() => entity.update(0.016));
    assert.doesNotThrow(() => entity.draw({}));
});

test("Player: наследуется от Entity", () => {
    const player = new Player(10, 20);

    assert.ok(player instanceof Entity);
    assert.ok(player instanceof Player);
});

test("Player: здоровье по умолчанию равно 100", () => {
    const player = new Player(0, 0);

    assert.equal(player.health, 100);
});

test("Player: принимает заданное здоровье", () => {
    const player = new Player(0, 0, { health: 75 });

    assert.equal(player.health, 75);
});

test("Enemy: наследуется от Entity", () => {
    const enemy = new Enemy(30, 40);

    assert.ok(enemy instanceof Entity);
    assert.ok(enemy instanceof Enemy);
});

test("Enemy: здоровье по умолчанию равно 100", () => {
    const enemy = new Enemy(0, 0);

    assert.equal(enemy.health, 100);
});

test("Enemy: принимает заданное здоровье", () => {
    const enemy = new Enemy(0, 0, { health: 50 });

    assert.equal(enemy.health, 50);
});

test("Player и Enemy сохраняют дополнительные свойства", () => {
    const player = new Player(0, 0, {
        health: 80,
        name: "Hero"
    });

    const enemy = new Enemy(0, 0, {
        health: 60,
        name: "Goblin"
    });

    assert.equal(player.properties.name, "Hero");
    assert.equal(enemy.properties.name, "Goblin");
});
