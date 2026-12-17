import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import Entity, { directionName } from "../src/entity/entity.js";
import Player from "../src/entity/player.js";
import Enemy from "../src/entity/enemy.js";
import Bonus from "../src/entity/bonus.js";
import Exit from "../src/entity/exit.js";
import Rocket from "../src/entity/rocket.js";
import gameManager from "../src/managers/gameManager.js";
import mapManager from "../src/managers/mapManager.js";
import { TRAP_DAMAGE, TRAP_REPEAT } from "../src/config/constants.js";

beforeEach(() => {
    gameManager.entities.length = 0;
    gameManager.player = null;
    gameManager.laterKill = [];
    gameManager.score = 0;
    gameManager.state = "playing";
    gameManager.fireNum = 0;
    mapManager.reset();
});

// --- базовый объект -----------------------------------------------------

test("Entity: поля по умолчанию повторяют УП", () => {
    const entity = new Entity();

    assert.equal(entity.pos_x, 0);
    assert.equal(entity.pos_y, 0);
    assert.equal(entity.size_x, 32);
    assert.equal(entity.size_y, 32);
    assert.equal(entity.move_x, 0);
    assert.equal(entity.move_y, 0);
    assert.equal(entity.lifetime, 100);
    assert.equal(entity.name, "");
});

test("Entity: центр и блок карты считаются от левого верхнего угла", () => {
    const entity = new Entity();

    entity.pos_x = 16;
    entity.pos_y = 48;
    entity.size_x = 32;
    entity.size_y = 32;

    assert.equal(entity.centerX, 32);
    assert.equal(entity.centerY, 64);
    assert.equal(entity.tileX, 2);
    assert.equal(entity.tileY, 4);
});

test("Entity.nextFrame: кадры идут по кругу и возвращаются к первому", () => {
    const entity = new Entity();

    assert.equal(entity.frameCount, 4);
    assert.equal(entity.frame, 1);

    const frames = [];

    for (let step = 0; step < entity.frameCount; step += 1) {
        entity.nextFrame();
        frames.push(entity.frame);
    }

    assert.deepEqual(frames, [2, 3, 4, 1]);
});

test("Entity.kill ставит объект в очередь на удаление", () => {
    const entity = new Entity();

    entity.kill();

    assert.deepEqual(gameManager.laterKill, [entity]);
});

test("directionName: четыре направления и состояние покоя", () => {
    assert.equal(directionName(0, -1), "up");
    assert.equal(directionName(0, 1), "down");
    assert.equal(directionName(-1, 0), "left");
    assert.equal(directionName(1, 0), "right");
    assert.equal(directionName(0, 0), "down");
});

// --- игрок --------------------------------------------------------------

test("Player: размеры, скорость и стартовый спрайт", () => {
    const player = new Player();

    assert.equal(player.kind, "player");
    assert.equal(player.size_x, 16);
    assert.equal(player.size_y, 16);
    assert.equal(player.speed, 4);
    assert.equal(player.maxLifetime, 100);
    assert.equal(player.keys, 0);
    assert.equal(player.spriteName, "player_down_1");
});

test("Player.update: направление и кадр зависят от движения", () => {
    const player = new Player();

    player.move_x = -1;
    player.update();

    assert.equal(player.facing, "left");
    assert.equal(player.spriteName, "player_left_2");
});

test("Player.update: цикл ходьбы проходит все четыре кадра", () => {
    const player = new Player();

    player.move_x = 1;

    const frames = [];

    for (let step = 0; step < 4; step += 1) {
        player.update();
        frames.push(player.spriteName);
    }

    assert.deepEqual(frames, [
        "player_right_2",
        "player_right_3",
        "player_right_4",
        "player_right_1"
    ]);
});

test("Player.update: стоя на месте кадр сбрасывается на первый", () => {
    const player = new Player();

    player.move_x = 1;
    player.update();
    player.move_x = 0;
    player.update();

    assert.equal(player.spriteName, "player_right_1");
});

test("Player.fire: создаёт снаряд с уникальным именем", () => {
    const player = new Player();

    player.move_x = 1;
    const first = player.fire();
    player.fireCooldown = 0;
    const second = player.fire();

    assert.ok(first instanceof Rocket);
    assert.notEqual(first.name, second.name);
    assert.equal(first.move_x, 1);
    assert.equal(gameManager.entities.length, 2);
});

test("Player.fire: стоя на месте стреляет в сторону взгляда", () => {
    const player = new Player();

    player.facing = "up";
    const rocket = player.fire();

    assert.equal(rocket.move_y, -1);
    assert.equal(rocket.move_x, 0);
});

test("Player.fire: перезарядка не даёт стрелять каждый такт", () => {
    const player = new Player();

    player.fire();

    assert.equal(player.fire(), null);
});

test("Player.hurt: урон с паузой и гибель", () => {
    const player = new Player();
    let died = false;

    gameManager.playerDied = () => { died = true; };

    player.hurt(30);
    player.hurt(30);

    assert.equal(player.lifetime, 70, "второй урон в том же такте не проходит");

    player.damageCooldown = 0;
    player.hurt(100);

    assert.equal(player.lifetime, 0);
    assert.equal(died, true);
});

test("Player.onTouchEntity: бонус применяется, противник наносит урон", () => {
    const player = new Player();

    let applied = null;
    player.onTouchEntity({ kind: "bonus", applyTo: target => { applied = target; } });

    assert.equal(applied, player);

    player.onTouchEntity({ kind: "enemy", damage: 15 });
    assert.equal(player.lifetime, 85);
});

test("Player: пауза после урона проходит со временем", () => {
    const player = new Player();

    player.hurt(10);
    assert.equal(player.lifetime, 90);

    player.hurt(10);
    assert.equal(player.lifetime, 90, "в том же такте урон не проходит");

    for (let tick = 0; tick < 7; tick += 1) {
        player.update();
    }

    player.hurt(10);
    assert.equal(player.lifetime, 80, "после паузы урон проходит снова");
});

test("Player.onTouchTrap: вход на шипы ранит сразу", () => {
    const player = new Player();

    player.onTouchTrap(133);

    assert.equal(player.lifetime, 100 - TRAP_DAMAGE);
});

test("Player.onTouchTrap: стоя на тех же шипах, урон повторяется не сразу", () => {
    const player = new Player();

    player.onTouchTrap(133);
    player.onTouchTrap(133);

    assert.equal(player.lifetime, 100 - TRAP_DAMAGE, "повтор идёт по своему счётчику");
});

test("Player.onTouchTrap: шаг на другие шипы ранит сразу", () => {
    const player = new Player();

    player.onTouchTrap(133);

    // Шаг вправо на блок: игрок оказался на других шипах.
    player.pos_x += 16;
    player.onTouchTrap(133);

    assert.equal(player.lifetime, 100 - TRAP_DAMAGE * 2);
});

test("Player.onTouchTrap: уход с шипов и возвращение ранят снова", () => {
    const player = new Player();

    player.onTouchTrap(133);
    assert.equal(player.lifetime, 100 - TRAP_DAMAGE);

    // Такт без шипов под ногами — физика не вызвала обработчик.
    player.update();
    player.onTouchTrap(133);

    assert.equal(player.lifetime, 100 - TRAP_DAMAGE * 2);
});

test("Player.onTouchTrap: стоя на шипах, урон повторяется через паузу", () => {
    const player = new Player();

    player.onTouchTrap(133);

    for (let tick = 0; tick < TRAP_REPEAT; tick += 1) {
        player.onTouchTrap(133);
    }

    assert.equal(
        player.lifetime,
        100 - TRAP_DAMAGE * 2,
        "на одном блоке шипов урон повторяется раз в TRAP_REPEAT тактов"
    );
});

test("Player.onTouchTrap: шипы могут убить игрока", () => {
    const player = new Player();

    let died = false;
    gameManager.playerDied = () => { died = true; };

    player.lifetime = TRAP_DAMAGE - 1;
    player.onTouchTrap(133);

    assert.equal(player.lifetime, 0);
    assert.equal(died, true);
});

test("Player.onTouchEntity: выход запускает попытку завершить уровень", () => {
    const player = new Player();
    let asked = false;

    gameManager.tryCompleteLevel = () => { asked = true; };

    player.onTouchEntity({ kind: "exit" });

    assert.equal(asked, true);
});

// --- противник ----------------------------------------------------------

test("Enemy: вид выбирается по номеру в имени", () => {
    const enemy = new Enemy();

    enemy.name = "enemy_1";
    assert.equal(enemy.style, "skeleton");

    enemy.name = "enemy_2";
    assert.equal(enemy.style, "goblin");

    enemy.name = "enemy_3";
    assert.equal(enemy.style, "ghost");
});

test("Enemy.update: имя спрайта складывается из вида, направления и кадра", () => {
    const enemy = new Enemy();

    enemy.name = "enemy_1";
    enemy.update();

    assert.match(enemy.spriteName, /^enemy_skeleton_(up|down|left|right)_[1-4]$/);
});

test("Enemy.hurt: смерть начисляет очки и убирает объект", () => {
    const enemy = new Enemy();

    enemy.name = "enemy_1";
    enemy.hurt(70);

    assert.equal(enemy.lifetime, 0);
    assert.equal(gameManager.score, 50);
    assert.deepEqual(gameManager.laterKill, [enemy]);
});

test("Enemy.onTouchEntity: ранит игрока", () => {
    const player = new Player();
    const enemy = new Enemy();

    enemy.onTouchEntity(player);

    assert.equal(player.lifetime, 90);
});

// --- бонусы, выход, снаряд ---------------------------------------------

test("Bonus: вид выбирается по номеру в имени", () => {
    const bonus = new Bonus();

    assert.equal(bonus.variant, "key");

    bonus.name = "bonus_2";
    assert.equal(bonus.variant, "heal");

    bonus.name = "bonus_3";
    assert.equal(bonus.variant, "score");
});

test("Bonus.applyTo: ключ увеличивает счётчик, бонус исчезает", () => {
    const player = new Player();
    const bonus = new Bonus();

    bonus.name = "bonus_1";
    bonus.applyTo(player);

    assert.equal(player.keys, 1);
    assert.equal(gameManager.score, 25);
    assert.deepEqual(gameManager.laterKill, [bonus]);
});

test("Bonus.applyTo: лечение не превышает максимум", () => {
    const player = new Player();
    const bonus = new Bonus();

    bonus.name = "bonus_2";
    player.lifetime = 90;
    bonus.applyTo(player);

    assert.equal(player.lifetime, 100);

    bonus.name = "bonus_2";
    bonus.applyTo(player);
    assert.equal(player.lifetime, 100);
});

test("Bonus.update: спрайт соответствует виду", () => {
    const bonus = new Bonus();

    bonus.name = "bonus_3";
    bonus.update();

    assert.equal(bonus.spriteName, "bonus_score");
});

test("Exit.update: кадры чередуются", () => {
    const exit = new Exit();

    exit.update();
    assert.equal(exit.spriteName, "exit_2");

    exit.update();
    assert.equal(exit.spriteName, "exit_1");
});

test("Rocket: направление задаёт спрайт", () => {
    const rocket = new Rocket();

    rocket.move_x = -1;
    rocket.update();

    assert.equal(rocket.spriteName, "rocket_left");
});

test("Rocket.onTouchEntity: ранит противника и исчезает", () => {
    const rocket = new Rocket();
    const enemy = new Enemy();

    enemy.name = "enemy_1";
    rocket.onTouchEntity(enemy);

    assert.equal(enemy.lifetime, 35);
    assert.deepEqual(gameManager.laterKill, [rocket]);
});

test("Rocket.onTouchMap: снаряд исчезает о стену", () => {
    const rocket = new Rocket();

    rocket.onTouchMap(42);

    assert.deepEqual(gameManager.laterKill, [rocket]);
});

test("Rocket.update: по истечении времени жизни удаляется", () => {
    const rocket = new Rocket();

    rocket.lifetime = 1;
    rocket.update();

    assert.deepEqual(gameManager.laterKill, [rocket]);
});