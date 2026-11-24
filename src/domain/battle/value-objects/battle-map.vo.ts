import Vec2 from "../../common/value-objects/vec2.vo";

/**
 * Карта арены: прямоугольник с границами-стенами.
 * Начало координат — левый верхний угол, ось Y направлена вниз.
 */
export class BattleMap {
    constructor(
        readonly width: number,
        readonly height: number,
    ) {
        if (!(width > 0) || !(height > 0)) {
            throw new Error("BattleMap size must be positive");
        }
    }

    static create(width: number, height: number): BattleMap {
        return new BattleMap(width, height);
    }

    /** Позиция, ограниченная так, чтобы круг радиуса radius не выходил за границы. */
    clamp(position: Vec2, radius: number): Vec2 {
        return new Vec2(
            Math.max(radius, Math.min(this.width - radius, position.x)),
            Math.max(radius, Math.min(this.height - radius, position.y)),
        );
    }

    contains(position: Vec2): boolean {
        return position.x >= 0
            && position.y >= 0
            && position.x <= this.width
            && position.y <= this.height;
    }
}

export default BattleMap;
