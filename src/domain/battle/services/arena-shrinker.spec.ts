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

describe("ArenaShrinker: лутбоксы «арена шире / уже» (DODGEPOINT-39)", () => {
    const BattleEntity = require("../battle.entity").default;
    const BattleId = require("../value-objects/battle-id.vo").default;
    const BattlePlayerIds = require("../value-objects/battle-player-ids.vo").default;
    const t0 = new Date("2026-01-01T00:00:00Z");
    const at = (s: number) => new Date(t0.getTime() + s * 1000);
    const bonus = new ArenaShrinker({shrinkDelay: 30, shrinkSpeed: 2, minRadius: 300, bonusSpeed: 100});
    const battle = (radius = 800) => BattleEntity.create({
        id: new BattleId("b1"),
        playerIds: new BattlePlayerIds([new (require("../../profile/value-objects/profile-id.vo").default)("a")]),
        map: BattleMap.create(2000, 2000, radius),
        createdAt: at(-130), // по времени — 800
    });

    it("уже: стена плавно едет внутрь со скоростью bonusSpeed и встаёт на −150", () => {
        const b = battle();
        b.changeArena(-150);

        bonus.apply(b, at(0), 1);
        expect(b.map.radius).toBeCloseTo(700);
        bonus.apply(b, at(1), 1);
        // цель 650 − 2 (обычное сужение за 1 с)
        expect(b.map.radius).toBeCloseTo(648);
        expect(b.arenaPending).toBe(0);
    });

    it("шире: стена отодвигается, обычное сужение продолжается от нового радиуса", () => {
        const b = battle();
        b.changeArena(150);

        bonus.apply(b, at(0), 10);
        expect(b.map.radius).toBeCloseTo(950);
        bonus.apply(b, at(10), 1);
        expect(b.map.radius).toBeCloseTo(930);
    });

    it("не шире полной арены и не уже минимума; у полной «шире» не копится", () => {
        const b = battle(950);
        b.createdAt = at(-30); // по времени — 1000
        b.changeArena(500);
        bonus.apply(b, at(0), 100);
        expect(b.map.radius).toBe(1000);
        expect(b.arenaOffset).toBe(0);

        b.changeArena(-5000);
        bonus.apply(b, at(0), 100);
        expect(b.map.radius).toBe(300);
    });
});
