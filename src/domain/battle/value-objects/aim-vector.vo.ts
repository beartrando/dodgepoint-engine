const clamp = (value: number): number => Math.max(-1, Math.min(1, value));

/**
 * Прицел участника.
 * x ∈ [−1, 1] — боковое смещение выстрела (− влево, + вправо);
 * y ∈ [−1, 1] — ускорение (+) или замедление (−) снаряда вдоль траектории.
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
}

export default AimVector;
