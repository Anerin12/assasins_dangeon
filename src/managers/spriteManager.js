
class SpriteManager {
    constructor() {
        this.sprites = new Map();
    }

    loadSprite(name, path, frameWidth, frameHeight) {
        return new Promise((resolve, reject) => {
            const image = new Image();

            image.onload = () => {
                this.sprites.set(name, {
                    image,
                    frameWidth,
                    frameHeight,
                    columns: Math.floor(image.width / frameWidth),
                    rows: Math.floor(image.height / frameHeight)
                });

                resolve();
            };

            image.onerror = () => {
                reject(new Error(`Не удалось загрузить спрайт: ${path}`));
            };

            image.src = path;
        });
    }

    drawSprite(ctx, name, frameX, frameY, x, y, width, height) {
        const sprite = this.sprites.get(name);

        if (!sprite) {
            throw new Error(`Спрайт не найден: ${name}`);
        }

        if (
            frameX < 0 ||
            frameY < 0 ||
            frameX >= sprite.columns ||
            frameY >= sprite.rows
        ) {
            throw new RangeError("Кадр находится за пределами спрайта");
        }

        const sourceX = frameX * sprite.frameWidth;
        const sourceY = frameY * sprite.frameHeight;

        ctx.drawImage(
            sprite.image,
            sourceX,
            sourceY,
            sprite.frameWidth,
            sprite.frameHeight,
            x,
            y,
            width,
            height
        );
    }
}

const spriteManager = new SpriteManager();

export default spriteManager;
