import Entity from "./entity.js";

class Enemy extends Entity {
  constructor(x, y, properties = {}) {
    super(x, y, properties);

    this.health = properties.health ?? 100;
  }
}

export default Enemy;
