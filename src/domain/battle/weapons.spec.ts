import WeaponTypeEnum from "./enums/weapon-type.enum";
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
import {bonusContent, weaponContent} from "./value-objects/loot-content.vo";
import BonusKindEnum from "./enums/bonus-kind.enum";
import RarityEnum from "./enums/rarity.enum";
import WeaponKindEnum from "./enums/weapon-kind.enum";
import WeaponPatternEnum from "./enums/weapon-pattern.enum";
import WeaponRoleEnum from "./enums/weapon-role.enum";
import PickupEntity from "./entities/pickup.entity";
import ProjectileEntity from "./entities/projectile.entity";
import PickupId from "./value-objects/pickup-id.vo";
import ProjectileId from "./value-objects/projectile-id.vo";
import Radius from "./value-objects/radius.vo";
import ProfileId from "../profile/value-objects/profile-id.vo";
import Vec2 from "../common/value-objects/vec2.vo";
import SpawnPointResolver from "./services/spawn-point-resolver";
import WeaponFirer from "./services/weapon-firer";
import LootTable from "./services/loot-table";
import RandomSource from "./services/random-source";
import domainBattleConfig, {DomainBattleConfig} from "./config/config";

/** Оружие с паттернами стрельбы, лазер, оружие в лутбоксах, смена цели (DODGEPOINT-38). */

const A = new ProfileId("a");
const B = new ProfileId("b");
const C = new ProfileId("c");
const BATTLE_ID = new BattleId("battle-1");
const T0 = new Date("2026-01-01T00:00:00.000Z");
const at = (ms: number): Date => new Date(T0.getTime() + ms);
const fixed = (value: number): RandomSource => ({next: () => value});
const DEG = Math.PI / 180;

const OFFSET = 2000;
const P = (x: number, y: number): Vec2 => new Vec2(x + OFFSET, y + OFFSET);

/** Без помех: автоогонь редкий, лутбоксы сами не появляются. */
const config = (overrides: Partial<DomainBattleConfig> = {}): DomainBattleConfig => ({
    ...domainBattleConfig,
    arena: {width: 6000, height: 6000, shrinkDelay: 0, shrinkSpeed: 0, minRadius: 0},
    participant: {...domainBattleConfig.participant, spawnInvulnerability: 0, invulnerability: 0, startLives: 5, maxLives: 6},
    weapons: {
        [WeaponKindEnum.Basic]: {...domainBattleConfig.weapons[WeaponKindEnum.Basic], autoFireInterval: 1000, projectileSpeed: 100, projectileLifetime: 1000, projectileRadius: 5},
    },
    pickup: {...domainBattleConfig.pickup, spawnInterval: 0, targetMax: 0},
    ...overrides,
});

const started = (positions: Array<[ProfileId, Vec2]>, cfg: DomainBattleConfig = config()) => {
    const battle = BattleEntity.create({
        id: BATTLE_ID,
        playerIds: new BattlePlayerIds(positions.map(([id]) => id)),
        status: new BattleStatus(BattleStatusEnum.Matched),
    });
    const domain = BattleDomain.of(battle, buildBattleOperations(cfg, new SpawnPointResolver(fixed(0.5)), fixed(0)));

    domain.init(positions.map(([id]) => id), T0);
    positions.forEach(([id]) => domain.join(id, T0));
    positions.forEach(([id, position]) => {
        battle.participant(id)!.position = position;
        battle.participant(id)!.selectTarget(null);
    });
    domain.tick(T0, 0);
    battle.projectiles = [];

    return {battle, domain};
};

const firer = new WeaponFirer(domainBattleConfig.patterns);

/** Выстрел A по B (B прямо вверху) оружием pattern; снаряды A. */
const fire = (pattern: WeaponPatternEnum, rarity: RarityEnum = RarityEnum.Common) => {
    const {battle} = started([[A, P(0, 0)], [B, P(0, -400)]]);
    const a = battle.participant(A)!;

    firer.fire(battle, a, battle.participant(B)!, at(0), WeaponLoadout.create(pattern, rarity));

    return {battle, a, projectiles: battle.projectiles.filter(p => p.ownerId.equals(A))};
};

/** Угол направления снаряда относительно «вверх» (на цель), градусы, > 0 — вправо. */
const angle = (p: ProjectileEntity) => {
    const v = p.velocity();

    return Math.round(Math.atan2(v.x, -v.y) / DEG);
};

describe("Паттерны стрельбы", () => {
    it("Single — один снаряд прямо в цель", () => {
        const {projectiles} = fire(WeaponPatternEnum.Single);

        expect(projectiles.map(angle)).toEqual([0]);
    });

    it("Triple — три с разносом 8°; Spread — веер из пяти по 12°", () => {
        expect(fire(WeaponPatternEnum.Triple).projectiles.map(angle)).toEqual([-8, 0, 8]);
        expect(fire(WeaponPatternEnum.Spread).projectiles.map(angle)).toEqual([-24, -12, 0, 12, 24]);
    });

    it("Double — два параллельных, разнесённых на 16 ед поперёк", () => {
        const {projectiles} = fire(WeaponPatternEnum.Double);

        expect(projectiles.map(angle)).toEqual([0, 0]);
        expect(Math.abs(projectiles[0].position().x - projectiles[1].position().x)).toBeCloseTo(16);
    });

    it("Cross — вперёд, вправо, назад, влево (Ring убран — TASK-61)", () => {
        expect(Object.values(WeaponPatternEnum)).not.toContain("Ring");
        expect(fire(WeaponPatternEnum.Cross).projectiles.map(angle)).toEqual([0, 90, 180, -90]);
    });

    it("поворот правым стиком применяется к паттерну целиком", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(0, -400)]]);
        const a = battle.participant(A)!;

        a.aim = new AimVector(1, 0);
        firer.fire(battle, a, battle.participant(B)!, at(0), WeaponLoadout.create(WeaponPatternEnum.Cross));

        expect(battle.projectiles.map(angle)).toEqual([45, 135, -135, -45]);
    });

    it("редкость оружия увеличивает радиус поражения", () => {
        expect(fire(WeaponPatternEnum.Single, RarityEnum.Common).projectiles[0].radius.value).toBe(5);
        expect(fire(WeaponPatternEnum.Single, RarityEnum.Epic).projectiles[0].radius.value).toBeCloseTo(8);
    });

    it("Rocket Salvo — веер из четырёх, которые доворачивают к цели", () => {
        const {projectiles} = fire(WeaponPatternEnum.RocketSalvo);
        const target = P(0, -400);
        const rocket = projectiles[0];
        const offAxis = () => {
            const v = rocket.velocity().normalize();
            const to = target.sub(rocket.position()).normalize();

            return Math.acos(Math.max(-1, Math.min(1, v.x * to.x + v.y * to.y)));
        };

        const raw = projectiles.map(p => Math.atan2(p.velocity().x, -p.velocity().y) / DEG);
        [-22.5, -7.5, 7.5, 22.5].forEach((expected, i) => expect(raw[i]).toBeCloseTo(expected));

        const before = offAxis();
        for (let i = 0; i < 10; i++) rocket.advance(0.05, () => target);

        expect(offAxis()).toBeLessThan(before);
    });

    it("Wave — снаряды виляют поперёк пути в противофазе и в среднем летят вперёд", () => {
        const {projectiles} = fire(WeaponPatternEnum.Wave);
        const [first, second] = projectiles;
        const lateral: number[] = [];

        for (let i = 0; i < 40; i++) {
            first.advance(0.05);
            second.advance(0.05);
            lateral.push(first.position().x - P(0, 0).x);
            expect(second.position().x - P(0, 0).x).toBeCloseTo(-lateral[lateral.length - 1]);
        }

        expect(Math.max(...lateral)).toBeCloseTo(30, 0);
        expect(Math.min(...lateral)).toBeCloseTo(-30, 0);
        expect(first.position().y).toBeCloseTo(P(0, 0).y - 100 * 2);
    });

    it("Spiral — шесть снарядов, удаляются от точки выстрела, закручиваясь", () => {
        const {projectiles} = fire(WeaponPatternEnum.Spiral);
        const origin = P(0, 0);
        const spiral = projectiles[0];
        const polar = () => {
            const d = spiral.position().sub(origin);

            return {r: d.length(), a: Math.atan2(d.y, d.x)};
        };

        expect(projectiles).toHaveLength(6);

        spiral.advance(0.5);
        const early = polar();
        spiral.advance(0.5);
        const late = polar();

        expect(late.r).toBeGreaterThan(early.r);
        expect(late.a - early.a).toBeCloseTo(Math.PI / 2, 1);
    });
});

describe("Лазер", () => {
    const laserFirst = (cfg: DomainBattleConfig = config()) => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -200)], [C, P(0, -300)]], cfg);
        const a = battle.participant(A)!;

        a.primary = WeaponLoadout.create(WeaponPatternEnum.Laser);
        a.autoFireReadyAt = at(0);
        domain.tick(at(50), 0.05);

        return {battle, domain};
    };

    it("луч проходит насквозь и поражает каждого на линии один раз, пока горит", () => {
        const {battle, domain} = laserFirst();

        expect(battle.beams).toHaveLength(1);
        expect(battle.participant(B)!.lives.value).toBe(4);
        expect(battle.participant(C)!.lives.value).toBe(4);

        domain.tick(at(100), 0.05);
        domain.tick(at(150), 0.05);

        expect(battle.participant(B)!.lives.value).toBe(4);
    });

    it("луч идёт от стрелка за прицелом и гаснет через 0.5 с", () => {
        const {battle, domain} = laserFirst();
        const a = battle.participant(A)!;

        a.position = P(100, 0);
        domain.tick(at(100), 0.05);

        expect(battle.beams[0].from).toEqual(P(100, 0));
        expect(battle.beams[0].direction.x).toBeLessThan(0);

        domain.tick(at(600), 0.05);

        expect(battle.beams).toEqual([]);
    });
});

describe("Основное оружие", () => {
    it("автоогонь стреляет паттерном основного оружия, интервал — × primaryInterval паттерна", () => {
        const cfg = config({
            weapons: {[WeaponKindEnum.Basic]: {...config().weapons[WeaponKindEnum.Basic], autoFireInterval: 0.1}},
        });
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -900)]], cfg);
        const a = battle.participant(A)!;

        a.primary = WeaponLoadout.create(WeaponPatternEnum.Cross);
        battle.participant(B)!.primary = WeaponLoadout.create(WeaponPatternEnum.Single);
        battle.projectiles = [];
        for (let t = 50; t <= 3000; t += 50) domain.tick(at(t), 0.05);

        const cross = battle.projectiles.filter(p => p.ownerId.equals(A));
        const single = battle.projectiles.filter(p => p.ownerId.equals(B));
        const interval = domainBattleConfig.patterns.kinds[WeaponPatternEnum.Cross].primaryInterval;

        // Cross: интервал 0.1 × primaryInterval с, по 4 снаряда; Single: 0.1 с → 30.
        expect(cross.length / 4).toBeCloseTo(3 / (0.1 * interval), 0);
        expect(single.length).toBeCloseTo(30, -1);
        expect(cross.every(p => p.pattern === WeaponPatternEnum.Cross)).toBe(true);
    });
});

describe("Оружие из лутбоксов", () => {
    const box = (id: string, content = weaponContent(WeaponPatternEnum.Laser, WeaponRoleEnum.Primary), rarity = RarityEnum.Rare) =>
        PickupEntity.create({id: new PickupId(id), rarity, content, position: P(0, 0), radius: new Radius(14)});

    it("TASK-55: наступил — оружие сразу поменялось, без тапа; лутбокс исчезает", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -1000)]]);

        battle.addPickup(box("w1"));
        const events = domain.tick(at(50), 0.05);

        expect(battle.pickups).toHaveLength(0);
        expect(battle.participant(A)!.primary).toEqual(WeaponLoadout.create(WeaponPatternEnum.Laser, RarityEnum.Rare));
        expect(events).toContainEqual(expect.objectContaining({
            content: weaponContent(WeaponPatternEnum.Laser, WeaponRoleEnum.Primary),
            rarity: RarityEnum.Rare,
        }));
    });

    it("TASK-55: не касается — не берёт", () => {
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, -1000)]]);

        battle.addPickup(box("w1"));
        domain.tick(at(50), 0.05);

        expect(battle.pickups).toHaveLength(1);
    });

    it("основное заменяет основное", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -1000)]]);

        battle.addPickup(box("w1", weaponContent(WeaponPatternEnum.Spiral, WeaponRoleEnum.Primary), RarityEnum.Epic));
        domain.tick(at(50), 0.05);

        expect(battle.participant(A)!.primary).toEqual(WeaponLoadout.create(WeaponPatternEnum.Spiral, RarityEnum.Epic));
    });

    it("второстепенного оружия нет: любое подобранное оружие становится основным", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -1000)]]);

        battle.addPickup(box("w1", weaponContent(WeaponPatternEnum.Wave, WeaponRoleEnum.Secondary)));
        domain.tick(at(50), 0.05);

        expect(battle.participant(A)!.primary.pattern).toBe(WeaponPatternEnum.Wave);
        expect(battle.participant(A)!.primary.rarity).toBe(RarityEnum.Rare);
    });

    it("касается нескольких — за шаг берёт одно, ближайшее; бонус рядом подбирается тоже", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -1000)]]);
        const near = box("near", weaponContent(WeaponPatternEnum.Cross, WeaponRoleEnum.Primary));
        const far = box("far", weaponContent(WeaponPatternEnum.Wave, WeaponRoleEnum.Primary));

        far.position = P(20, 0);
        battle.addPickup(far);
        battle.addPickup(near);
        battle.addPickup(box("heart", bonusContent(BonusKindEnum.Heart), RarityEnum.Common));
        domain.tick(at(50), 0.05);

        expect(battle.participant(A)!.primary.pattern).toBe(WeaponPatternEnum.Cross);
        expect(battle.pickups.map(p => p.id.value)).toEqual(["far"]);
        expect(battle.participant(A)!.lives.value).toBe(6);
    });

});

describe("LootTable: содержимое по весам", () => {
    const table = (roll: number) => new LootTable(fixed(roll), domainBattleConfig.loot, 10, domainBattleConfig.patterns.kinds);

    it("бонус (70 из 84), стрельба (10 из 84), мечи (4 из 84); второстепенного не выпадает", () => {
        expect(table(0.1).rollContent().kind).toBe("Bonus");
        expect(table(0.83).rollContent().kind).toBe("Bonus");
        expect(table(0.86).rollContent()).toMatchObject({kind: "Weapon", role: WeaponRoleEnum.Primary});
        expect(table(0.86).rollContent()).not.toHaveProperty("type");
        expect(table(0.999).rollContent()).toMatchObject({kind: "Weapon", type: WeaponTypeEnum.Swords});
    });

    it("паттерн с весом 0 не выпадает", () => {
        const kinds = Object.fromEntries(Object.entries(domainBattleConfig.patterns.kinds)
            .map(([k, v]) => [k, {...v, weight: k === WeaponPatternEnum.Wave ? 1 : 0}])) as typeof domainBattleConfig.patterns.kinds;

        expect(new LootTable(fixed(0.99), domainBattleConfig.loot, 10, kinds).rollPattern()).toBe(WeaponPatternEnum.Wave);
    });
});

describe("Цель", () => {
    it("по умолчанию цель сразу переходит на новую ближайшую", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -300)], [C, P(310, 0)]]);

        expect(battle.participant(A)!.targetId).toEqual(B);

        battle.participant(C)!.position = P(299, 0);
        domain.tick(at(50), 0.05);

        expect(battle.participant(A)!.targetId).toEqual(C);
    });
});

describe("ProjectileEntity", () => {
    it("прямой снаряд: отрезок шага для попаданий", () => {
        const p = ProjectileEntity.create({
            id: new ProjectileId("p"), ownerId: A, weaponKind: WeaponKindEnum.Basic,
            position: new Vec2(0, 0), velocity: new Vec2(0, -5), speed: 100, radius: new Radius(5), spawnedAt: T0, lifetime: 1,
        });

        p.advance(0.1);

        expect(p.lastStep()).toEqual([new Vec2(0, 0), new Vec2(0, -10)]);
        expect(p.velocity()).toEqual(new Vec2(0, -100));
    });
});
