import BattleMap from "./battle-map.vo";
import Vec2 from "../../common/value-objects/vec2.vo";

describe("BattleMap (круглая арена)", () => {
    const map = BattleMap.create(2000, 2000);

    it("is a circle inscribed into width × height", () => {
        expect(map.center).toEqual(new Vec2(1000, 1000));
        expect(map.radius).toBe(1000);
        expect(BattleMap.create(3000, 2000).radius).toBe(1000);
    });

    it("contains points inside the circle, but not the corners of the square", () => {
        expect(map.contains(new Vec2(1000, 1000))).toBe(true);
        expect(map.contains(new Vec2(1000, 0))).toBe(true);
        expect(map.contains(new Vec2(50, 50))).toBe(false);
        expect(map.contains(new Vec2(1950, 1950))).toBe(false);
    });

    it("clamps a body of given radius to the wall along the ray from the center", () => {
        const clamped = map.clamp(new Vec2(1950, 1950), 20);

        expect(clamped.distanceTo(map.center)).toBeCloseTo(980);
        expect(clamped.x).toBeCloseTo(clamped.y);
        expect(map.clamp(new Vec2(1200, 900), 20)).toEqual(new Vec2(1200, 900));
    });

    it("samples points inside the circle keeping the margin", () => {
        for (const [u, v] of [[0, 0], [0.25, 0.999], [0.5, 0.5], [0.75, 0.999], [0.999, 0.999]]) {
            expect(map.pointAt(u, v, 30).distanceTo(map.center)).toBeLessThanOrEqual(970 + 1e-9);
        }
    });
});
