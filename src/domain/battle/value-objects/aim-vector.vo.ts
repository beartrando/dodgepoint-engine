import Vec2 from "../../common/value-objects/vec2.vo";

const clamp = (value: number): number => Math.max(-1, Math.min(1, value));

/**
 * Правый стик участника.
 * fire — направление стрельбы в координатах арены (TASK-57, стрелок): длина 0..1,
 *   не ноль — выстрелы летят в эту сторону, цель не нужна; ноль — автоприцел по цели.
 * x ∈ [−1, 1] — при автоприцеле поворот выстрелов относительно направления на цель
 *   (− влево, + вправо), ±1 — максимальный угол оружия (DODGEPOINT-37; так целятся боты).
 * y — не используется (был заряд слотов, убран в TASK-61).
 * Значения вне диапазона приводятся к границам.
 */
export class AimVector {
    static readonly zero = new AimVector(0, 0);

    readonly x: number;
    readonly y: number;
    readonly fire: Vec2;

    constructor(x: number, y: number, fire: Vec2 = Vec2.zero) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            throw new Error("AimVector components must be finite numbers");
        }

        this.x = clamp(x);
        this.y = clamp(y);
        this.fire = fire.length() > 1 ? fire.normalize() : fire;
    }

    static create(x: number, y: number, fire: Vec2 = Vec2.zero): AimVector {
        return new AimVector(x, y, fire);
    }

    /** Стрелок задаёт направление стрельбы сам (TASK-57). */
    get isDirected(): boolean {
        return !this.fire.isZero();
    }
}

export default AimVector;
