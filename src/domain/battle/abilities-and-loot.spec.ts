import BattleDomain, {buildBattleOperations} from "./battle.domain";
import BattleEntity from "./battle.entity";
import BattleId from "./value-objects/battle-id.vo";
import BattlePlayerIds from "./value-objects/battle-player-ids.vo";
import BattleStatus from "./value-objects/battle-status.vo";
import BattleStatusEnum from "./enums/battle-status.enum";
import BattleMove from "./value-objects/battle-move.vo";
import MoveVector from "./value-objects/move-vector.vo";
import AimVector from "./value-objects/aim-vector.vo";
import Ability, {ChargeRates} from "./value-objects/ability.vo";
import ActiveEffect from "./value-objects/active-effect.vo";
import AbilitySlotEnum from "./enums/ability-slot.enum";
import AbilityKindEnum from "./enums/ability-kind.enum";
import WeaponLoadout from "./value-objects/weapon-loadout.vo";
import WeaponPatternEnum from "./enums/weapon-pattern.enum";
import BonusKindEnum from "./enums/bonus-kind.enum";
import RarityEnum from "./enums/rarity.enum";
import WeaponKindEnum from "./enums/weapon-kind.enum";
import ParticipantStateEnum from "./enums/participant-state.enum";
import PickupEntity from "./entities/pickup.entity";
import PickupId from "./value-objects/pickup-id.vo";
import Radius from "./value-objects/radius.vo";
import ProfileId from "../profile/value-objects/profile-id.vo";
import Vec2 from "../common/value-objects/vec2.vo";
import SpawnPointResolver from "./services/spawn-point-resolver";
import LootTable from "./services/loot-table";
import RandomSource from "./services/random-source";
import domainBattleConfig, {DomainBattleConfig} from "./config/config";

/** Управление стрельбой правым стиком и лутбоксы (DODGEPOINT-37). */

const A = new ProfileId("a");
const B = new ProfileId("b");
const C = new ProfileId("c");
const BATTLE_ID = new BattleId("battle-1");
const T0 = new Date("2026-01-01T00:00:00.000Z");
const at = (ms: number): Date => new Date(T0.getTime() + ms);
const fixed = (value: number): RandomSource => ({next: () => value});

/** Арена 6000 × 6000, координаты тестов сдвинуты в её середину. */
const OFFSET = 2000;
const P = (x: number, y: number): Vec2 => new Vec2(x + OFFSET, y + OFFSET);

const RATES: ChargeRates = {passiveRate: 0.1, passiveCap: 0.5, activeRate: 1, deadZone: 0.2};

/** Конфиг без случайностей и помех: автоогонь редкий, лутбоксы сами не появляются. */
const config = (overrides: Partial<DomainBattleConfig> = {}): DomainBattleConfig => ({
    ...domainBattleConfig,
    arena: {width: 6000, height: 6000, shrinkDelay: 0, shrinkSpeed: 0, minRadius: 0},
    participant: {...domainBattleConfig.participant, spawnInvulnerability: 0, invulnerability: 0, startLives: 5, maxLives: 6},
    weapons: {
        [WeaponKindEnum.Basic]: {...domainBattleConfig.weapons[WeaponKindEnum.Basic], autoFireInterval: 1000, maxAimAngle: 45, projectileLifetime: 1000},
    },
    targeting: {switchMargin: 0.2},
    ability: {...domainBattleConfig.ability, ...RATES},
    pickup: {...domainBattleConfig.pickup, spawnInterval: 0, targetMax: 0},
    ...overrides,
});

const started = (positions: Array<[ProfileId, Vec2]>, cfg: DomainBattleConfig = config(), random: RandomSource = fixed(0)) => {
    const battle = BattleEntity.create({
        id: BATTLE_ID,
        playerIds: new BattlePlayerIds(positions.map(([id]) => id)),
        status: new BattleStatus(BattleStatusEnum.Matched),
    });
    const domain = BattleDomain.of(battle, buildBattleOperations(cfg, new SpawnPointResolver(fixed(0.5)), random));

    domain.init(positions.map(([id]) => id), T0);
    positions.forEach(([id]) => domain.join(id, T0));
    positions.forEach(([id, position]) => {
        const participant = battle.participant(id)!;
        participant.position = position;
        participant.selectTarget(null);
    });
    domain.tick(T0, 0);

    return {battle, domain};
};

const stick = (domain: BattleDomain, id: ProfileId, aim: AimVector, now: Date, move: MoveVector = MoveVector.zero) =>
    domain.move(BattleMove.create({battleId: BATTLE_ID, profileId: id, move, aim}), now);

const shots = (battle: BattleEntity, id: ProfileId) => battle.projectiles.filter(p => p.ownerId.equals(id));

/** Шаги по 50 мс с fromMs (не включая) до toMs; перед каждым — пакет правого стика, если задан. */
const run = (domain: BattleDomain, fromMs: number, toMs: number, aim?: [ProfileId, AimVector]) => {
    for (let t = fromMs + 50; t <= toMs; t += 50) {
        if (aim) stick(domain, aim[0], aim[1], at(t - 1));
        domain.tick(at(t), 0.05);
    }
};

const charge = (battle: BattleEntity, id: ProfileId, slot: AbilitySlotEnum) => battle.participant(id)!.ability(slot)!.charge;

describe("Ability: шкала заряда", () => {
    const empty = () => Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon);

    it("пассивно копится и останавливается на 50%", () => {
        expect(empty().charged(2, 0, RATES).charge).toBeCloseTo(0.2);
        expect(empty().charged(100, 0, RATES).charge).toBeCloseTo(0.5);
    });

    it("в мёртвой зоне — пассивная скорость; у её края активная скорость равна пассивной, при полном отклонении — максимальная", () => {
        expect(Ability.rate(0.1, RATES)).toBeCloseTo(RATES.passiveRate);
        expect(Ability.rate(0.2, RATES)).toBeCloseTo(RATES.passiveRate);
        expect(Ability.rate(0.6, RATES)).toBeCloseTo(0.55);
        expect(Ability.rate(1, RATES)).toBeCloseTo(RATES.activeRate);
    });

    it("чем сильнее отклонение, тем быстрее; активная зарядка идёт выше 50% до 100%", () => {
        const weak = empty().charged(0.5, 0.6, RATES).charge;
        const strong = empty().charged(0.5, 1, RATES).charge;

        expect(strong).toBeGreaterThan(weak);
        expect(Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon, 0.5).charged(10, 1, RATES).isReady()).toBe(true);
    });

    it("заряд выше 50% без стика не убывает и пассивно не растёт; после срабатывания — 0", () => {
        const high = Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon, 0.7);

        expect(high.charged(5, 0, RATES).charge).toBeCloseTo(0.7);
        expect(high.fired().charge).toBe(0);
    });

    it("бонус энергии ускоряет и пассивную, и активную зарядку", () => {
        expect(empty().charged(1, 0, RATES, 2).charge).toBeCloseTo(0.2);
        expect(empty().charged(0.25, 1, RATES, 2).charge).toBeCloseTo(0.5);
    });
});

describe("Правый стик: способности", () => {
    it("без стика обе шкалы доходят до 50% и способности не срабатывают", () => {
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]]);
        const before = shots(battle, A).length;

        battle.participant(B)!.invulnerableUntil = at(1_000_000); // снаряды пролетают насквозь
        run(domain, 0, 10_000);

        expect(charge(battle, A, AbilitySlotEnum.Up)).toBeCloseTo(0.5);
        expect(charge(battle, A, AbilitySlotEnum.Down)).toBeCloseTo(0.5);
        expect(shots(battle, A).length).toBe(before);
    });

    it("вверх: слот Up дозаряжается до 100%, срабатывает выстрел, шкала — в 0; Down остаётся и копится пассивно", () => {
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]]);
        const a = battle.participant(A)!;
        const before = shots(battle, A).length;

        a.abilities = [
            Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon, 0.5),
            Ability.create(AbilitySlotEnum.Down, AbilityKindEnum.Weapon, 0.2, WeaponLoadout.create(WeaponPatternEnum.Spread)),
        ];

        // Полное отклонение вверх: 1 ед/с, от 50% до 100% — 0.5 с.
        run(domain, 0, 450, [A, new AimVector(0, 1)]);
        expect(shots(battle, A).length).toBe(before);

        run(domain, 450, 550, [A, new AimVector(0, 1)]);
        expect(shots(battle, A).length).toBe(before + 1);
        expect(charge(battle, A, AbilitySlotEnum.Up)).toBeLessThan(0.1);
        // Down: 0.2 + 0.1/с × 0.55 с.
        expect(charge(battle, A, AbilitySlotEnum.Down)).toBeCloseTo(0.255, 2);
    });

    it("вниз: слот Down стреляет веером из 5 снарядов", () => {
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]]);
        const before = shots(battle, A).length;

        battle.participant(A)!.abilities = [
            Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon, 0),
            Ability.create(AbilitySlotEnum.Down, AbilityKindEnum.Weapon, 0.95, WeaponLoadout.create(WeaponPatternEnum.Spread)),
        ];
        run(domain, 0, 100, [A, new AimVector(0, -1)]);

        expect(shots(battle, A).length).toBe(before + 5);
    });

    it("без цели заполненная шкала ждёт и срабатывает, когда цель появилась", () => {
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]]);
        const b = battle.participant(B)!;

        const before = shots(battle, A).length;

        battle.participant(A)!.abilities = [Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon, 0.99)];
        b.state = ParticipantStateEnum.Left;
        run(domain, 0, 200, [A, new AimVector(0, 1)]);

        expect(battle.participant(A)!.ability(AbilitySlotEnum.Up)!.isReady()).toBe(true);
        expect(shots(battle, A)).toHaveLength(before);

        b.state = ParticipantStateEnum.Active;
        run(domain, 200, 250);

        expect(shots(battle, A)).toHaveLength(before + 1);
        expect(charge(battle, A, AbilitySlotEnum.Up)).toBeLessThan(0.1);
    });

    it("горизонталь поворачивает выстрел относительно цели: до упора — 45° вправо, середина — пропорционально", () => {
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]]);
        const direction = () => battle.projectiles[battle.projectiles.length - 1].velocity().normalize();

        battle.participant(A)!.abilities = [Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon, 0.99)];
        run(domain, 0, 50, [A, new AimVector(1, 1)]);

        expect(direction().x).toBeCloseTo(Math.SQRT1_2);
        expect(direction().y).toBeCloseTo(-Math.SQRT1_2);

        battle.participant(A)!.abilities = [Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon, 0.99)];
        run(domain, 50, 100, [A, new AimVector(-0.5, 1)]);

        expect(Math.atan2(direction().x, -direction().y) * 180 / Math.PI).toBeCloseTo(-22.5);
    });

    it("стрельба правым стиком работает одновременно с движением левым", () => {
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]]);

        battle.participant(A)!.abilities = [Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Weapon, 0.99)];
        stick(domain, A, new AimVector(0, 1), at(10), MoveVector.create(1, 0));
        domain.tick(at(50), 0.05);

        expect(battle.participant(A)!.velocity.x).toBeGreaterThan(0);
        expect(shots(battle, A).length).toBeGreaterThanOrEqual(1);
    });
});

describe("Автоматический выбор цели", () => {
    it("цель — ближайший; выбыла — следующая ближайшая", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(200, 0)], [C, P(600, 0)]]);

        expect(battle.participant(A)!.targetId?.value).toBe("b");

        battle.participant(B)!.eliminate();
        domain.tick(at(50), 0.05);

        expect(battle.participant(A)!.targetId?.value).toBe("c");
    });

    it("новая ближайшая сменяет цель, только если заметно ближе (не дёргается между равноудалёнными)", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(500, 0)], [C, P(0, 1000)]]);

        expect(battle.participant(A)!.targetId?.value).toBe("b");

        battle.participant(C)!.position = P(0, 450); // ближе на 10% — меньше порога 20%
        domain.tick(at(50), 0.05);
        expect(battle.participant(A)!.targetId?.value).toBe("b");

        battle.participant(C)!.position = P(0, 300); // ближе на 40%
        domain.tick(at(100), 0.05);
        expect(battle.participant(A)!.targetId?.value).toBe("c");
    });
});

describe("Лутбоксы и бонусы", () => {
    const loot = domainBattleConfig.loot;

    it("редкость и бонус выпадают по весам", () => {
        const table = (value: number) => new LootTable(fixed(value), loot, 10);

        expect(table(0).rollRarity()).toBe(RarityEnum.Common);
        expect(table(0.8).rollRarity()).toBe(RarityEnum.Rare);
        expect(table(0.99).rollRarity()).toBe(RarityEnum.Epic);
        expect(table(0).rollBonus()).toBe(BonusKindEnum.Heart);
        expect(table(0.999).rollBonus()).toBe(BonusKindEnum.ArenaShrink); // последний по порядку
    });

    it("DODGEPOINT-39: арена шире / уже — сдвиг стены по редкости, на участника не действует", () => {
        expect(new LootTable(fixed(0), loot, 10).arenaChange(BonusKindEnum.ArenaGrow, RarityEnum.Rare)).toBe(150);
        expect(new LootTable(fixed(0), loot, 10).arenaChange(BonusKindEnum.ArenaShrink, RarityEnum.Epic)).toBe(-250);
        expect(new LootTable(fixed(0), loot, 10).arenaChange(BonusKindEnum.Heart, RarityEnum.Epic)).toBe(0);
    });

    it("бонус с весом 0 не выпадает", () => {
        const onlyShield = Object.fromEntries(
            Object.entries(loot.bonuses).map(([kind, b]) => [kind, {...b, weight: kind === BonusKindEnum.Shield ? 1 : 0}]),
        ) as typeof loot.bonuses;
        const table = new LootTable(fixed(0.3), {...loot, bonuses: onlyShield}, 10);

        expect(table.rollBonus()).toBe(BonusKindEnum.Shield);
    });

    it("лутбоксы появляются на арене с редкостью; в очередной интервал — с вероятностью spawnChance", () => {
        const cfg = (spawnChance: number) => config({
            pickup: {...domainBattleConfig.pickup, spawnInterval: 1, spawnChance, targetStart: 5, targetMin: 5, targetMax: 5, spawnMinDistance: 0},
        });
        const never = started([[A, P(0, 0)], [B, P(900, 900)]], cfg(0.5), fixed(0.9));
        const always = started([[A, P(0, 0)], [B, P(900, 900)]], cfg(0.5), fixed(0.1));

        never.domain.tick(at(1000), 0.05);
        always.domain.tick(at(1000), 0.05);

        expect(never.battle.pickups).toHaveLength(0);
        expect(always.battle.pickups).toHaveLength(1);
        expect(always.battle.pickups[0].rarity).toBe(RarityEnum.Common);
    });

    it("подбор открывает лутбокс: сердце сразу добавляет жизнь, но не выше максимума", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(900, 900)]], config(), fixed(0));
        const a = battle.participant(A)!;
        const box = (id: string) => PickupEntity.create({id: new PickupId(id), rarity: RarityEnum.Common, position: a.position, radius: new Radius(14)});

        battle.addPickup(box("p1"));
        const events = domain.tick(at(50), 0.05);

        expect(a.lives.value).toBe(6);
        expect(events).toContainEqual(expect.objectContaining({content: {kind: "Bonus", bonus: BonusKindEnum.Heart}, rarity: RarityEnum.Common}));

        battle.addPickup(box("p2"));
        domain.tick(at(100), 0.05);

        expect(a.lives.value).toBe(6);
        expect(battle.pickups).toHaveLength(0);
    });

    const withEffect = (kind: BonusKindEnum, strength: number, extra: Partial<{charges: number; until: Date}> = {}) =>
        ActiveEffect.create({kind, rarity: RarityEnum.Rare, strength, until: extra.until ?? at(10_000), charges: extra.charges});

    it("молния ускоряет движение, по окончании срока скорость обычная", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(900, 900)]]);
        const a = battle.participant(A)!;
        const speed = domainBattleConfig.participant.maxSpeed;

        a.addEffect(withEffect(BonusKindEnum.Speed, 1.5, {until: at(1000)}), T0);
        stick(domain, A, AimVector.zero, at(10), MoveVector.create(1, 0));
        domain.tick(at(50), 0.05);
        expect(a.velocity.x).toBeCloseTo(speed * 1.5);

        stick(domain, A, AimVector.zero, at(990), MoveVector.create(1, 0));
        domain.tick(at(1000), 0.05);
        expect(a.velocity.x).toBeCloseTo(speed);
        expect(a.effects).toHaveLength(0);
    });

    it("пуля сокращает интервал автоогня", () => {
        const cfg = config({weapons: {[WeaponKindEnum.Basic]: {...config().weapons[WeaponKindEnum.Basic], autoFireInterval: 0.2}}});
        const plain = started([[A, P(0, 500)], [B, P(0, 0)]], cfg);
        const boosted = started([[A, P(0, 500)], [B, P(0, 0)]], cfg);

        boosted.battle.participant(A)!.addEffect(withEffect(BonusKindEnum.FireRate, 2), T0);
        // Первый интервал назначен до бонуса — считаем после выстрела на 200 мс.
        run(plain.domain, 0, 200);
        run(boosted.domain, 0, 200);
        const plainBefore = shots(plain.battle, A).length;
        const boostedBefore = shots(boosted.battle, A).length;

        run(plain.domain, 200, 1200);
        run(boosted.domain, 200, 1200);

        expect(shots(plain.battle, A).length - plainBefore).toBe(5);
        expect(shots(boosted.battle, A).length - boostedBefore).toBe(10);
    });

    it("щит поглощает попадания: жизни целы, после последнего заряда щит пропадает", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(900, 900)]]);
        const a = battle.participant(A)!;

        a.addEffect(withEffect(BonusKindEnum.Shield, 2, {charges: 2}), T0);

        expect(a.hit(at(10), 0)).toBe(false);
        expect(a.hit(at(20), 0)).toBe(false);
        expect(a.lives.value).toBe(5);
        expect(a.effect(BonusKindEnum.Shield, at(20))).toBeNull();
        expect(a.hit(at(30), 0)).toBe(true);
        expect(a.lives.value).toBe(4);
    });

    it("мультивыстрел: автоогонь выпускает несколько снарядов веером", () => {
        const cfg = config({weapons: {[WeaponKindEnum.Basic]: {...config().weapons[WeaponKindEnum.Basic], autoFireInterval: 0.5}}});
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]], cfg);
        const before = shots(battle, A).length;

        battle.participant(A)!.addEffect(withEffect(BonusKindEnum.Multishot, 3), T0);
        run(domain, 0, 500);

        const fired = shots(battle, A).slice(before);
        expect(fired).toHaveLength(3);
        expect(new Set(fired.map(p => p.velocity().normalize().x.toFixed(3))).size).toBe(3);
    });

    it("взрыв увеличивает радиус поражения снаряда", () => {
        const cfg = config({weapons: {[WeaponKindEnum.Basic]: {...config().weapons[WeaponKindEnum.Basic], autoFireInterval: 0.5}}});
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]], cfg);
        const base = domainBattleConfig.weapons[WeaponKindEnum.Basic].projectileRadius;

        battle.participant(A)!.addEffect(withEffect(BonusKindEnum.Blast, 2), T0);
        run(domain, 0, 500);

        expect(shots(battle, A).at(-1)!.radius.value).toBeCloseTo(base * 2);
    });

    it("магнит тянет лутбоксы в своём радиусе, дальние стоят", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(1500, 1500)]]);
        const near = PickupEntity.create({id: new PickupId("near"), position: P(200, 0), radius: new Radius(14)});
        const far = PickupEntity.create({id: new PickupId("far"), position: P(600, 0), radius: new Radius(14)});

        battle.participant(A)!.addEffect(withEffect(BonusKindEnum.Magnet, 250), T0);
        battle.addPickup(near);
        battle.addPickup(far);
        domain.tick(at(500), 0.5);

        expect(near.position.x).toBeCloseTo(OFFSET + 200 - 0.5 * domainBattleConfig.loot.magnetSpeed);
        expect(near.velocity.x).toBeLessThan(0);
        expect(far.position.x).toBe(OFFSET + 600);
    });

    it("несколько разных бонусов действуют одновременно; повторный того же вида — сильнейший и дальний срок, щит — заряды складываются", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(900, 900)]]);
        const a = battle.participant(A)!;

        a.addEffect(withEffect(BonusKindEnum.Speed, 1.3, {until: at(5000)}), T0);
        a.addEffect(withEffect(BonusKindEnum.Charge, 2), T0);
        a.addEffect(withEffect(BonusKindEnum.Speed, 1.8, {until: at(2000)}), T0);
        a.addEffect(withEffect(BonusKindEnum.Shield, 1, {charges: 1}), T0);
        a.addEffect(withEffect(BonusKindEnum.Shield, 1, {charges: 2}), T0);

        expect(a.effects.map(e => e.kind).sort()).toEqual([BonusKindEnum.Charge, BonusKindEnum.Shield, BonusKindEnum.Speed].sort());
        expect(a.effect(BonusKindEnum.Speed, T0)!.strength).toBe(1.8);
        expect(a.effect(BonusKindEnum.Speed, T0)!.until).toEqual(at(5000));
        expect(a.effect(BonusKindEnum.Shield, T0)!.charges).toBe(3);
    });

    it("энергия ускоряет заряд обеих шкал", () => {
        const {battle, domain} = started([[A, P(0, 500)], [B, P(0, 0)]]);

        battle.participant(A)!.addEffect(withEffect(BonusKindEnum.Charge, 2), T0);
        run(domain, 0, 1000);

        expect(charge(battle, A, AbilitySlotEnum.Up)).toBeCloseTo(0.2);
        expect(charge(battle, A, AbilitySlotEnum.Down)).toBeCloseTo(0.2);
    });
});
