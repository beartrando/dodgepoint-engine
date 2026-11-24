import Vec2 from "../../common/value-objects/vec2.vo";

/**
 * Путь снаряда: квадратичная кривая Безье start → control → end,
 * после end — прямая по касательной в end.
 * Позиция задаётся пройденной дистанцией; длина кривой аппроксимируется,
 * чтобы скорость вдоль неё была примерно постоянной.
 */
export class Trajectory {
    private readonly length: number;
    private readonly tailDirection: Vec2;

    constructor(
        readonly start: Vec2,
        readonly control: Vec2,
        readonly end: Vec2,
    ) {
        const chord = start.distanceTo(end);
        const net = start.distanceTo(control) + control.distanceTo(end);

        this.length = (chord + net) / 2;

        let tangent = end.sub(control);

        if (tangent.isZero()) {
            tangent = end.sub(start);
        }

        this.tailDirection = tangent.normalize();
    }

    static create(start: Vec2, control: Vec2, end: Vec2): Trajectory {
        return new Trajectory(start, control, end);
    }

    pointAt(distance: number): Vec2 {
        if (this.length < 1e-6) {
            return this.end.add(this.tailDirection.scale(distance));
        }

        if (distance >= this.length) {
            return this.end.add(this.tailDirection.scale(distance - this.length));
        }

        const t = Math.max(0, distance) / this.length;
        const u = 1 - t;

        return this.start.scale(u * u)
            .add(this.control.scale(2 * u * t))
            .add(this.end.scale(t * t));
    }

    /** Единичный вектор направления движения в точке на дистанции distance. */
    tangentAt(distance: number): Vec2 {
        if (this.length < 1e-6 || distance >= this.length) {
            return this.tailDirection;
        }

        const t = Math.max(0, distance) / this.length;
        const derivative = this.control.sub(this.start).scale(2 * (1 - t))
            .add(this.end.sub(this.control).scale(2 * t));

        const direction = derivative.normalize();

        return direction.isZero() ? this.tailDirection : direction;
    }
}

export default Trajectory;
