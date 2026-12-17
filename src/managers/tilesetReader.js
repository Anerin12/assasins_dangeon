/**
 * Чтение описания набора блоков из файла `.tsx`.
 *
 * Tiled 1.12 хранит описания наборов в отдельных XML-файлах, а карта ссылается
 * на них по имени файла. Учебное пособие (п. 2.1) разбирает случай, когда
 * описание встроено прямо в JSON карты, поэтому здесь нужен отдельный шаг:
 * вытащить из `<tileset>` и `<image>` те атрибуты, которые дальше использует
 * менеджер карты.
 *
 * Разбор намеренно ручной, без `DOMParser`: его нет в Node, а подменять парсер
 * в тестах бессмысленно — тест начал бы проверять заглушку, а не разбор.
 * Файлы `.tsx` формирует Tiled, их структура проста и предсказуема.
 */

/**
 * Значение атрибута в пределах одного тега.
 *
 * `\b` перед именем атрибута не даёт `width` совпасть с `imagewidth`.
 */
function readAttribute(tag, name) {
    const match = tag.match(new RegExp(`\\b${name}="([^"]*)"`));

    return match === null ? null : match[1];
}

function readNumber(tag, name) {
    const raw = readAttribute(tag, name);

    if (raw === null) {
        throw new Error(`В файле тайлсета у элемента нет атрибута ${name}`);
    }

    const value = Number(raw);

    if (!Number.isFinite(value)) {
        throw new Error(`В файле тайлсета атрибут ${name} не является числом: ${raw}`);
    }

    return value;
}

/**
 * Разбирает содержимое `.tsx` в описание, удобное менеджеру карты.
 *
 * @param {string} xmlText содержимое файла набора блоков
 * @returns {{name: string, tileWidth: number, tileHeight: number,
 *            tileCount: number, columns: number, imageSource: string,
 *            imageWidth: number, imageHeight: number}}
 */
export function parseTileset(xmlText) {
    const tilesetTag = xmlText.match(/<tileset\b[^>]*>/);

    if (tilesetTag === null) {
        throw new Error("В файле тайлсета нет элемента <tileset>");
    }

    const imageTag = xmlText.match(/<image\b[^>]*>/);

    if (imageTag === null) {
        throw new Error("В файле тайлсета нет элемента <image>");
    }

    return {
        name: readAttribute(tilesetTag[0], "name"),
        tileWidth: readNumber(tilesetTag[0], "tilewidth"),
        tileHeight: readNumber(tilesetTag[0], "tileheight"),
        tileCount: readNumber(tilesetTag[0], "tilecount"),
        columns: readNumber(tilesetTag[0], "columns"),
        imageSource: readAttribute(imageTag[0], "source"),
        imageWidth: readNumber(imageTag[0], "width"),
        imageHeight: readNumber(imageTag[0], "height")
    };
}
