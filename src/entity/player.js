import Entity from "./entity.js";

class Player extends Entity {
  constructor(x, y, properties = {}) {
    super(x, y, properties);

    this.health = properties.health ?? 100;
  }
}

export default Player;
