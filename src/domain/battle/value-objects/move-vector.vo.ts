import Vec2 from "../../common/value-objects/vec2.vo";

/**
 * Желаемое движение участника: направление и доля от максимальной скорости.
 * Длина ≤ 1; более длинный вектор нормализуется.
 */
export class MoveVector {
    static readonly zero = new MoveVector(Vec2.zero);

    readonly value: Vec2;

    constructor(value: Vec2) {
        this.value = value.length() > 1 ? value.normalize() : value;
    }

    static create(x: number, y: number): MoveVector {
        return new MoveVector(new Vec2(x, y));
    }
}

export default MoveVector;
