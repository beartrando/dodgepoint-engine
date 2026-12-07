import ArenaShrinker from "./arena-shrinker";
import BattleMap from "../value-objects/battle-map.vo";
import Vec2 from "../../common/value-objects/vec2.vo";

const shrinker = new ArenaShrinker({shrinkDelay: 30, shrinkSpeed: 2, minRadius: 300});

describe("ArenaShrinker: сужение арены (DODGEPOINT-34)", () => {
    it("до задержки стена на полном радиусе", () => {
        expect(shrinker.radiusAt(1000, 0)).toBe(1000);
        expect(shrinker.radiusAt(1000, 30)).toBe(1000);
    });

    it("после задержки стена идёт к центру с постоянной скоростью", () => {
        expect(shrinker.radiusAt(1000, 40)).toBe(980);
        expect(shrinker.radiusAt(1000, 130)).toBe(800);
    });

    it("останавливается на минимальном радиусе", () => {
        expect(shrinker.radiusAt(1000, 380)).toBe(300);
        expect(shrinker.radiusAt(1000, 10_000)).toBe(300);
    });

    it("карта меньше минимального радиуса не сужается", () => {
        expect(shrinker.radiusAt(200, 10_000)).toBe(200);
    });

    it("скорость 0 — арена не сужается", () => {
        const off = new ArenaShrinker({shrinkDelay: 0, shrinkSpeed: 0, minRadius: 300});
        expect(off.radiusAt(1000, 10_000)).toBe(1000);
    });
});

describe("BattleMap: текущий радиус стены", () => {
    const map = BattleMap.create(2000, 2000).withRadius(500);

    it("полный радиус не меняется, стена ближе", () => {
        expect(map.fullRadius).toBe(1000);
        expect(map.radius).toBe(500);
        expect(BattleMap.create(2000, 2000, 5000).radius).toBe(1000);
    });

    it("clamp и contains — по текущей стене", () => {
        const outside = new Vec2(1000, 1700);
        expect(map.contains(outside)).toBe(false);
        expect(map.clamp(outside, 20).distanceTo(map.center)).toBeCloseTo(480);
    });

    it("точки появления — внутри текущей стены", () => {
        for (const [u, v] of [[0, 0.999], [0.25, 0.999], [0.7, 0.5]]) {
            expect(map.pointAt(u, v, 30).distanceTo(map.center)).toBeLessThanOrEqual(470 + 1e-9);
        }
    });
});
