import PickupSpawner, {PickupSpawnConfig} from "./pickup-spawner";
import SpawnPointResolver from "./spawn-point-resolver";
import BattleEntity from "../battle.entity";
import BattleId from "../value-objects/battle-id.vo";
import BattlePlayerIds from "../value-objects/battle-player-ids.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";

const T0 = new Date("2026-01-01T00:00:00.000Z");
const at = (s: number): Date => new Date(T0.getTime() + s * 1000);

const CONFIG: PickupSpawnConfig = {
    spawnInterval: 1,
    targetStart: 50,
    targetMin: 10,
    targetMax: 150,
    eliminationStep: 10,
    decayDelay: 15,
    decay: 1,
    radius: 14,
    spawnMinDistance: 0,
};

const spawner = (config: Partial<PickupSpawnConfig> = {}): PickupSpawner =>
    new PickupSpawner(new SpawnPointResolver({next: () => 0.5}), {...CONFIG, ...config});

const startedBattle = (s: PickupSpawner): BattleEntity => {
    const battle = BattleEntity.create({id: new BattleId("b1"), playerIds: new BattlePlayerIds([new ProfileId("a")]), createdAt: T0});
    s.start(battle, T0);
    return battle;
};

describe("PickupSpawner: адаптивное число бонусов", () => {
    it("starts from targetStart", () => {
        expect(startedBattle(spawner()).pickupTarget).toBe(50);
    });

    it("each final elimination raises the target, up to targetMax", () => {
        const s = spawner();
        const battle = startedBattle(s);

        s.adapt(battle, at(5), 0.05, 2);

        expect(battle.pickupTarget).toBe(70);
        expect(battle.lastEliminationAt).toEqual(at(5));

        s.adapt(battle, at(6), 0.05, 100);

        expect(battle.pickupTarget).toBe(150);
    });

    it("keeps the target while eliminations are recent", () => {
        const s = spawner();
        const battle = startedBattle(s);

        s.adapt(battle, at(14), 1, 0);

        expect(battle.pickupTarget).toBe(50);
    });

    it("decays the target when nobody is eliminated for long, down to targetMin", () => {
        const s = spawner();
        const battle = startedBattle(s);

        s.adapt(battle, at(15), 5, 0);

        expect(battle.pickupTarget).toBe(45);

        s.adapt(battle, at(100), 1000, 0);

        expect(battle.pickupTarget).toBe(10);
    });

    it("an elimination restarts the quiet period", () => {
        const s = spawner();
        const battle = startedBattle(s);

        s.adapt(battle, at(20), 1, 1);
        s.adapt(battle, at(30), 1, 0);

        expect(battle.pickupTarget).toBe(60);
    });

    it("spawns while below the target and keeps extra pickups when the target drops", () => {
        const s = spawner({targetStart: 2, targetMin: 1, decayDelay: 0, decay: 1});
        const battle = startedBattle(s);

        s.spawnDue(battle, at(1));
        s.spawnDue(battle, at(2));
        s.spawnDue(battle, at(3));

        expect(battle.pickups).toHaveLength(2);

        s.adapt(battle, at(3), 1, 0);
        s.spawnDue(battle, at(4));

        // Цель упала до 1, лишний бонус остаётся, новые не появляются.
        expect(battle.pickupTarget).toBe(1);
        expect(battle.pickups).toHaveLength(2);
    });

    it("is disabled with targetMax = 0", () => {
        const s = spawner({targetMax: 0});
        const battle = startedBattle(s);

        expect(battle.nextPickupAt).toBeNull();
    });
});
