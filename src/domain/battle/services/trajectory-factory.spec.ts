import TrajectoryFactory from "./trajectory-factory";
import Vec2 from "../../common/value-objects/vec2.vo";

describe("TrajectoryFactory", () => {
    const factory = new TrajectoryFactory();

    it("aims at the target without lateral offset", () => {
        const t = factory.create(new Vec2(0, 0), new Vec2(0, -100), 0, 50);

        expect(t.end.x).toBeCloseTo(0);
        expect(t.end.y).toBeCloseTo(-100);
    });

    it("shifts the aim point to the right of the shooter-target line when the target is above", () => {
        // Цель сверху (как на экране клиента): вправо = +X мира.
        const t = factory.create(new Vec2(0, 0), new Vec2(0, -100), 1, 50);

        expect(t.end.x).toBeCloseTo(50);
        expect(t.end.y).toBeCloseTo(-100);
    });

    it("keeps the offset perpendicular to the line for any direction", () => {
        // Цель справа: «вправо», если смотреть на неё, — вниз по экрану (+Y мира).
        const right = factory.create(new Vec2(0, 0), new Vec2(100, 0), 1, 50);

        expect(right.end.x).toBeCloseTo(100);
        expect(right.end.y).toBeCloseTo(50);

        // Цель снизу, сдвиг влево: «влево», если смотреть вниз, — это +X мира.
        const left = factory.create(new Vec2(0, 0), new Vec2(0, 100), -1, 50);

        expect(left.end.x).toBeCloseTo(50);
        expect(left.end.y).toBeCloseTo(100);
    });

    it("falls back to the world X axis when the shooter stands on the target", () => {
        const t = factory.create(new Vec2(10, 10), new Vec2(10, 10), 1, 50);

        expect(t.end.x).toBeCloseTo(60);
        expect(t.end.y).toBeCloseTo(10);
    });
});
