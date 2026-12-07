import Vec2 from "../../common/value-objects/vec2.vo";

/**
 * Карта арены: круг со стеной по окружности, вписанный в квадрат width × height.
 * Центр — (width / 2, height / 2), полный радиус — min(width, height) / 2.
 * Стена может стоять ближе полного радиуса: арена сужается во время боя (DODGEPOINT-34),
 * radius — текущий радиус стены.
 * Начало координат — левый верхний угол описанного прямоугольника, ось Y направлена вниз.
 */
export class BattleMap {
    readonly center: Vec2;
    /** Радиус круга, вписанного в карту, — стена в начале боя. */
    readonly fullRadius: number;
    /** Текущий радиус стены, (0, fullRadius]. */
    readonly radius: number;

    constructor(
        readonly width: number,
        readonly height: number,
        radius?: number,
    ) {
        if (!(width > 0) || !(height > 0)) {
            throw new Error("BattleMap size must be positive");
        }

        this.center = new Vec2(width / 2, height / 2);
        this.fullRadius = Math.min(width, height) / 2;

        if (radius !== undefined && !(radius > 0)) {
            throw new Error("BattleMap radius must be positive");
        }

        this.radius = Math.min(radius ?? this.fullRadius, this.fullRadius);
    }

    static create(width: number, height: number, radius?: number): BattleMap {
        return new BattleMap(width, height, radius);
    }

    /** Та же карта со стеной на радиусе radius (не больше полного). */
    withRadius(radius: number): BattleMap {
        return new BattleMap(this.width, this.height, radius);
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
