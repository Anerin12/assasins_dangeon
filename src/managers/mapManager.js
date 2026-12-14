class MapManager {
  constructor() {
    this.mapData = null;
    this.tilesets = [];
    this.tileSize = 16;
    this.mapWidth = 0;
    this.mapHeight = 0;
  }

  async loadMap(path) {
    const response = await fetch(path);

    if (!response.ok) {
      throw new Error(
        `Не удалось загрузить карту: ${path}`
      );
    }

    this.mapData = await response.json();
    this.tileSize = this.mapData.tilewidth;
    this.mapWidth = this.mapData.width;
    this.mapHeight = this.mapData.height;

    console.log("Карта загружена: ", this.mapData);

    await this.loadTilesets(path);
    console.log("Tilesets загружены");
  }

  async loadTilesets(mapPath) {
    for (const tilesetInfo of this.mapData.tilesets) {
      const tilesetUrl = new URL(
        tilesetInfo.source,
        new URL(mapPath, window.location.href)
      );

      const response = await fetch(tilesetUrl);

      if (!response.ok) {
        throw new Error(
          `Не удалось загрузить Tileset: ${tilesetUrl}`
        );
      }

      const xmlText = await response.text();
      const parcer = new DOMParser();
      const xml = parcer.parseFromString(xmlText, "application/xml");

      const tilesetElement = xml.querySelector("tileset");
      const imageElement = xml.querySelector("image");

      const imageUrl = new URL(
        imageElement.getAttribute("source"),
        tilesetUrl
      );

      const image = new Image();

      await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = reject;
          image.src = imageUrl.href;
      });

      console.log("Tileset image:", {
          src: image.src,
          width: image.naturalWidth,
          height: image.naturalHeight,
          complete: image.complete
      });

      this.tilesets.push({
        firstgid: tilesetInfo.firstgid,

        tileWidth: Number(
            tilesetElement.getAttribute("tilewidth")
        ),

        tileHeight: Number(
            tilesetElement.getAttribute("tileheight")
        ),

        columns: Number(
            tilesetElement.getAttribute("columns")
        ),

        tilecount: Number(
            tilesetElement.getAttribute("tilecount")
        ),

        image: image
      });
    }

    this.tilesets.sort(
           (a, b) => a.firstgid - b.firstgid
    );

    console.log("Загруженные Tilesets:", this.tilesets);

    console.log(
        "Количество Tilesets:",
        this.tilesets.length
    );

  }

  getTileset(gid) {
      let result = null;

      for (const tileset of this.tilesets) {
          if (gid >= tileset.firstgid) {
              result = tileset;
          } else {
              break;
          }
      }

      return result;
  }


  drawTile(ctx, gid, x, y) {
      if (gid === 0) {
          return;
    }

      if (!this.debugTileLogged) {
              const tileset = this.getTileset(gid);

              console.log("Первый тайл:", {
                  gid,
                  tileset,
                  x,
                  y,
                  canvasWidth: ctx.canvas.width,
                  canvasHeight: ctx.canvas.height
              });

              this.debugTileLogged = true;
          }

      const tileset = this.getTileset(gid);

      if (!tileset) {
          console.warn("Не найден Tileset для GID:", gid);
          return;
      }

      const localId = gid - tileset.firstgid;

      const column = localId % tileset.columns;

      const row = Math.floor(
          localId / tileset.columns
      );

      const sourceX = column * tileset.tileWidth;
      const sourceY = row * tileset.tileHeight;

      ctx.drawImage(
          tileset.image,

          sourceX,
          sourceY,

          tileset.tileWidth,
          tileset.tileHeight,

          x,
          y,

          this.tileSize,
          this.tileSize
      );
  }

  drawLayer(ctx, layer) {
    console.log(
        "Отрисовка слоя:",
        layer.name,
        layer.type,
        layer.data?.length
    );

      if (!layer.visible) {
          return;
      }

      if (layer.type !== "tilelayer") {
          return;
      }

      const width = layer.width;

      ctx.globalAlpha = layer.opacity ?? 1;

      for (let i = 0; i < layer.data.length; i++) {
          const gid = layer.data[i];

          if (gid === 0) {
              continue;
          }

          const tileX = i % width;
          const tileY = Math.floor(i / width);

          const x = tileX * this.tileSize;
          const y = tileY * this.tileSize;

          this.drawTile(ctx, gid, x, y);
      }

      ctx.globalAlpha = 1;
  }


  draw(ctx) {
    console.log("Вызван draw()");
    console.log("Размер карты:", this.mapWidth, this.mapHeight);
    console.log("Количество слоев:", this.mapData.layers.length);
      if (!this.mapData) {
          return;
      }

      ctx.clearRect(
          0,
          0,
          this.mapWidth * this.tileSize,
          this.mapHeight * this.tileSize
      );

      for (const layer of this.mapData.layers) {
          this.drawLayer(ctx, layer);
      }
  }

}

const mapManager = new MapManager();

export default mapManager;
