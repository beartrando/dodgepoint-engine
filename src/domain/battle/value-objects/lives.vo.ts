/** Число жизней участника: целое ≥ 0, без верхнего предела. */
export class Lives {
    constructor(
        readonly value: number,
    ) {
        if (!Number.isInteger(value) || value < 0) {
            throw new Error("Lives must be a non-negative integer");
        }
    }

    static create(value: number): Lives {
        return new Lives(value);
    }

    decrement(): Lives {
        return new Lives(Math.max(0, this.value - 1));
    }

    /** − count, не ниже 0. */
    minus(count: number): Lives {
        return new Lives(Math.max(0, this.value - Math.max(0, Math.floor(count))));
    }

    increment(): Lives {
        return new Lives(this.value + 1);
    }

    /** + count жизней, но не выше max (сердце, DODGEPOINT-37); уже выше — без изменений. */
    restored(count: number, max: number): Lives {
        return new Lives(Math.max(this.value, Math.min(max, this.value + Math.max(0, Math.floor(count)))));
    }

    isZero(): boolean {
        return this.value === 0;
    }
}

export default Lives;
