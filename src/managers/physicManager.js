import mapManager from "./mapManager.js";
import { registry } from "./registry.js";
import { LAYERS, TILE_EMPTY } from "../config/constants.js";

/**
 * Менеджер физики объектов (п. 5.2 учебного пособия).
 *
 * Перемещение простое, как в книге: за такт объект сдвигается на
 * `floor(move * speed)` по каждой оси. Никакого delta time нет — шаг цикла
 * фиксирован (`TICK_MS`), поэтому поведение воспроизводимо.
 *
 * Единственное отличие от пособия: проходимость проверяется по нескольким
 * тайловым слоям (стены), а не по одному слою с «пустым блоком» номер 7.
 */
class PhysicManager {
    /**
     * Пытается сдвинуть объект.
     *
     * Возвращает код результата, как в УП: `"stop"` — объект не двигался,
     * `"break"` — движение упёрлось в препятствие, `"move"` — сдвиг выполнен.
     */
    update(obj) {
        // Шипы не мешают движению, но ранят. Проверка идёт до выхода по
        // нулевой скорости, поэтому стоять на шипах тоже опасно.
        this.#touchTrap(obj);

        if (obj.move_x === 0 && obj.move_y === 0) {
            return "stop";
        }

        const newX = obj.pos_x + Math.floor(obj.move_x * obj.speed);
        const newY = obj.pos_y + Math.floor(obj.move_y * obj.speed);

        // Проверяется середина объекта — как в п. 5.2 УП.
        const centerX = newX + obj.size_x / 2;
        const centerY = newY + obj.size_y / 2;

        const blocked = !mapManager.isInside(centerX, centerY)
            ? { gid: -1 }
            : mapManager.solidTileAt(centerX, centerY);

        const other = this.entityAtXY(obj, newX, newY);

        if (other !== null) {
            obj.onTouchEntity?.(other);
        }

        if (blocked !== null) {
            obj.onTouchMap?.(blocked.gid);
        }

        if (blocked === null && other === null) {
            obj.pos_x = newX;
            obj.pos_y = newY;

            return "move";
        }

        return "break";
    }

    /** Сообщает объекту, что он стоит на шипах. */
    #touchTrap(obj) {
        const { centerX, centerY } = obj;

        if (!mapManager.isInside(centerX, centerY)) {
            return;
        }

        const gid = mapManager.getTilesetIdx(centerX, centerY, LAYERS.TRAP);

        if (gid !== TILE_EMPTY) {
            obj.onTouchTrap?.(gid);
        }
    }

    /**
     * Объект, с которым столкнётся `obj`, если окажется в точке `(x, y)`.
     *
     * Сравнение прямоугольников без пересечения, как в УП. Сам объект
     * пропускается по ссылке и по имени: имена в игре уникальны.
     */
    entityAtXY(obj, x, y) {
        for (const entity of registry.entities) {
            if (entity === obj || entity.name === obj.name) {
                continue;
            }

            if (
                x + obj.size_x < entity.pos_x ||
                y + obj.size_y < entity.pos_y ||
                x > entity.pos_x + entity.size_x ||
                y > entity.pos_y + entity.size_y
            ) {
                continue;
            }

            return entity;
        }

        return null;
    }
}

const physicManager = new PhysicManager();

export default physicManager;