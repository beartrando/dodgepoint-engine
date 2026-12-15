import BattleDomain, {buildBattleOperations} from "./battle.domain";
import BattleEntity from "./battle.entity";
import BattleId from "./value-objects/battle-id.vo";
import BattlePlayerIds from "./value-objects/battle-player-ids.vo";
import BattleStatus from "./value-objects/battle-status.vo";
import BattleStatusEnum from "./enums/battle-status.enum";
import BattleMove from "./value-objects/battle-move.vo";
import MoveVector from "./value-objects/move-vector.vo";
import AimVector from "./value-objects/aim-vector.vo";
import WeaponLoadout from "./value-objects/weapon-loadout.vo";
import WeaponKindEnum from "./enums/weapon-kind.enum";
import WeaponPatternEnum from "./enums/weapon-pattern.enum";
import ProfileId from "../profile/value-objects/profile-id.vo";
import Vec2 from "../common/value-objects/vec2.vo";
import SpawnPointResolver from "./services/spawn-point-resolver";
import WeaponFirer from "./services/weapon-firer";
import RandomSource from "./services/random-source";
import domainBattleConfig, {DomainBattleConfig} from "./config/config";

/** Стрелок: правый стик задаёт направление стрельбы (TASK-57). */

const A = new ProfileId("a");
const B = new ProfileId("b");
const BATTLE_ID = new BattleId("battle-1");
const T0 = new Date("2026-01-01T00:00:00.000Z");
const at = (ms: number): Date => new Date(T0.getTime() + ms);
const fixed = (value: number): RandomSource => ({next: () => value});

const OFFSET = 2000;
const P = (x: number, y: number): Vec2 => new Vec2(x + OFFSET, y + OFFSET);

const config: DomainBattleConfig = {
    ...domainBattleConfig,
    arena: {width: 6000, height: 6000, shrinkDelay: 0, shrinkSpeed: 0, minRadius: 0},
    participant: {...domainBattleConfig.participant, spawnInvulnerability: 0, invulnerability: 0, startLives: 5, maxLives: 6},
    weapons: {
        [WeaponKindEnum.Basic]: {...domainBattleConfig.weapons[WeaponKindEnum.Basic], autoFireInterval: 1000, maxAimAngle: 45, projectileSpeed: 100, projectileLifetime: 1000},
    },
    pickup: {...domainBattleConfig.pickup, spawnInterval: 0, targetMax: 0},
};

/** A внизу, B прямо над ним на 400 ед; снарядов нет. */
const started = () => {
    const battle = BattleEntity.create({
        id: BATTLE_ID,
        playerIds: new BattlePlayerIds([A, B]),
        status: new BattleStatus(BattleStatusEnum.Matched),
    });
    const domain = BattleDomain.of(battle, buildBattleOperations(config, new SpawnPointResolver(fixed(0.5)), fixed(0)));

    domain.init([A, B], T0);
    domain.join(A, T0);
    domain.join(B, T0);
    battle.participant(A)!.position = P(0, 0);
    battle.participant(B)!.position = P(0, -400);
    domain.tick(T0, 0);
    battle.projectiles = [];

    return {battle, domain};
};

const stick = (domain: BattleDomain, fire: Vec2, now: Date, x = 0) =>
    domain.move(BattleMove.create({battleId: BATTLE_ID, profileId: A, move: MoveVector.zero, aim: new AimVector(x, 0, fire)}), now);

/** Следующий шаг A стреляет. */
const shootNext = (battle: BattleEntity) => void (battle.participant(A)!.autoFireReadyAt = new Date(0));

const direction = (battle: BattleEntity) => {
    const shots = battle.projectiles.filter(p => p.ownerId.equals(A));

    return shots[shots.length - 1].velocity().normalize();
};

describe("Стрелок: направление стрельбы правым стиком (TASK-57)", () => {
    it("стик отклонён — выстрел летит по стику, а не в цель", () => {
        const {battle, domain} = started();

        shootNext(battle);
        stick(domain, new Vec2(0.6, 0), at(10));
        domain.tick(at(50), 0.05);

        expect(direction(battle).x).toBeCloseTo(1);
        expect(direction(battle).y).toBeCloseTo(0);
    });

    it("при направлении поворот aim.x не действует; отпустил стик — снова автоприцел по цели с поворотом", () => {
        const {battle, domain} = started();

        shootNext(battle);
        stick(domain, new Vec2(-1, 0), at(10), 1);
        domain.tick(at(50), 0.05);

        expect(direction(battle).x).toBeCloseTo(-1);

        shootNext(battle);
        stick(domain, Vec2.zero, at(60), 1);
        domain.tick(at(100), 0.05);

        // на цель (вверх), повёрнуто на 45° вправо
        expect(direction(battle).x).toBeCloseTo(Math.SQRT1_2);
        expect(direction(battle).y).toBeCloseTo(-Math.SQRT1_2);
    });

    it("направление длиннее 1 приводится к 1; намерение истекло — автоприцел", () => {
        expect(new AimVector(0, 0, new Vec2(3, 4)).fire.length()).toBeCloseTo(1);

        const {battle, domain} = started();

        stick(domain, new Vec2(1, 0), at(10));
        domain.tick(at(50), 0.05);
        expect(battle.participant(A)!.aim.isDirected).toBe(true);

        domain.tick(at(50 + config.intentDuration * 1000 + 100), 0.05);
        expect(battle.participant(A)!.aim.isDirected).toBe(false);
    });

    it("без цели стрелок с направлением стреляет, без направления — нет", () => {
        const {battle} = started();
        const a = battle.participant(A)!;
        const firer = new WeaponFirer(domainBattleConfig.patterns);

        firer.fire(battle, a, null, at(0), WeaponLoadout.create(WeaponPatternEnum.Single));
        expect(battle.projectiles).toHaveLength(0);

        a.aim = new AimVector(0, 0, new Vec2(0, 1));
        firer.fire(battle, a, null, at(0), WeaponLoadout.create(WeaponPatternEnum.RocketSalvo));

        expect(battle.projectiles.length).toBeGreaterThan(0);
        expect(battle.projectiles.every(p => p.velocity().y > 0)).toBe(true);
        expect(battle.projectiles[0].motion).toMatchObject({kind: "Homing", targetId: null});
    });

    it("луч лазера идёт по стику и поворачивается за ним", () => {
        const {battle, domain} = started();

        battle.participant(A)!.primary = WeaponLoadout.create(WeaponPatternEnum.Laser);
        shootNext(battle);
        stick(domain, new Vec2(1, 0), at(10));
        domain.tick(at(50), 0.05);

        expect(battle.beams[0].direction.x).toBeCloseTo(1);

        stick(domain, new Vec2(0, 1), at(60));
        domain.tick(at(100), 0.05);

        expect(battle.beams[0].direction.y).toBeCloseTo(1);
    });
});
