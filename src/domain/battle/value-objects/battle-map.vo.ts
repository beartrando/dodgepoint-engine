import Vec2 from "../../common/value-objects/vec2.vo";

/**
 * Карта арены: круг, вписанный в квадрат width × height, со стеной по окружности.
 * Центр — (width / 2, height / 2), радиус — min(width, height) / 2.
 * Начало координат — левый верхний угол описанного прямоугольника, ось Y направлена вниз.
 */
export class BattleMap {
    readonly center: Vec2;
    readonly radius: number;

    constructor(
        readonly width: number,
        readonly height: number,
    ) {
        if (!(width > 0) || !(height > 0)) {
            throw new Error("BattleMap size must be positive");
        }

        this.center = new Vec2(width / 2, height / 2);
        this.radius = Math.min(width, height) / 2;
    }

    static create(width: number, height: number): BattleMap {
        return new BattleMap(width, height);
    }

    /** Позиция, ограниченная так, чтобы круг радиуса radius не выходил за стену арены. */
    clamp(position: Vec2, radius: number): Vec2 {
        const limit = Math.max(0, this.radius - radius);
        const offset = position.sub(this.center);

        if (offset.lengthSquared() <= limit * limit) {
            return position;
        }

        return this.center.add(offset.normalize().scale(limit));
    }

    contains(position: Vec2): boolean {
        return position.sub(this.center).lengthSquared() <= this.radius * this.radius;
    }

    /**
     * Точка внутри арены по двум равномерным числам u, v ∈ [0, 1):
     * равномерно по площади круга, отступив margin от стены.
     */
    pointAt(u: number, v: number, margin: number): Vec2 {
        const limit = Math.max(0, this.radius - margin);
        const angle = 2 * Math.PI * u;
        const distance = Math.sqrt(v) * limit;

        return this.center.add(new Vec2(Math.cos(angle), Math.sin(angle)).scale(distance));
    }
}

export default BattleMap;
