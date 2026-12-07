import TrajectoryFactory from "./trajectory-factory";
import Vec2 from "../../common/value-objects/vec2.vo";

/** Траектория выстрела — прямая к цели, повёрнутая правым стиком (DODGEPOINT-37). */
describe("TrajectoryFactory", () => {
    const factory = new TrajectoryFactory();
    const from = new Vec2(100, 100);
    const target = new Vec2(100, 0); // цель вверху экрана

    it("без поворота летит прямо в цель", () => {
        const trajectory = factory.create(from, target, 0);

        expect(trajectory.pointAt(100).x).toBeCloseTo(100);
        expect(trajectory.pointAt(100).y).toBeCloseTo(0);
        expect(trajectory.tangentAt(10).y).toBeCloseTo(-1);
    });

    it("положительный угол — вправо, если смотреть на цель; 45° — по диагонали", () => {
        const direction = factory.create(from, target, Math.PI / 4).tangentAt(0);

        expect(direction.x).toBeCloseTo(Math.SQRT1_2);
        expect(direction.y).toBeCloseTo(-Math.SQRT1_2);
    });

    it("отрицательный угол — влево", () => {
        expect(factory.create(from, target, -Math.PI / 4).tangentAt(0).x).toBeCloseTo(-Math.SQRT1_2);
    });

    it("стрелок стоит на цели — летит вверх", () => {
        expect(factory.create(from, from, 0).tangentAt(0).y).toBeCloseTo(-1);
    });
});
