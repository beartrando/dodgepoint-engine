const clamp = (value: number): number => Math.max(-1, Math.min(1, value));

/**
 * Правый стик участника (DODGEPOINT-37).
 * x ∈ [−1, 1] — поворот выстрелов относительно направления на цель (− влево, + вправо),
 *   ±1 — максимальный угол оружия;
 * y ∈ [−1, 1] — заряд способностей: > 0 — слот Up, < 0 — слот Down, |y| — сила.
 * Значения вне диапазона приводятся к границам.
 */
export class AimVector {
    static readonly zero = new AimVector(0, 0);

    readonly x: number;
    readonly y: number;

    constructor(x: number, y: number) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            throw new Error("AimVector components must be finite numbers");
        }

        this.x = clamp(x);
        this.y = clamp(y);
    }

    static create(x: number, y: number): AimVector {
        return new AimVector(x, y);
    }

    /** Отклонение в сторону слота Up (0..1). */
    get up(): number {
        return Math.max(0, this.y);
    }

    /** Отклонение в сторону слота Down (0..1). */
    get down(): number {
        return Math.max(0, -this.y);
    }
}

export default AimVector;
