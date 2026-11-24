/** Радиус хитбокса — круга, которым объект представлен в расчётах столкновений. */
export class Radius {
    constructor(
        readonly value: number,
    ) {
        if (!Number.isFinite(value) || value <= 0) {
            throw new Error("Radius must be a positive number");
        }
    }

    static create(value: number): Radius {
        return new Radius(value);
    }
}

export default Radius;
