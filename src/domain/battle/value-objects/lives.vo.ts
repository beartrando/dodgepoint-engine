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

    increment(): Lives {
        return new Lives(this.value + 1);
    }

    isZero(): boolean {
        return this.value === 0;
    }
}

export default Lives;
