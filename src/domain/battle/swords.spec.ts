import BattleDomain, {buildBattleOperations} from "./battle.domain";
import BattleEntity from "./battle.entity";
import BattleId from "./value-objects/battle-id.vo";
import BattlePlayerIds from "./value-objects/battle-player-ids.vo";
import BattleStatus from "./value-objects/battle-status.vo";
import BattleStatusEnum from "./enums/battle-status.enum";
import BonusKindEnum from "./enums/bonus-kind.enum";
import RarityEnum from "./enums/rarity.enum";
import WeaponKindEnum from "./enums/weapon-kind.enum";
import WeaponPatternEnum from "./enums/weapon-pattern.enum";
import WeaponLoadout from "./value-objects/weapon-loadout.vo";
import AimVector from "./value-objects/aim-vector.vo";
import BattleMove from "./value-objects/battle-move.vo";
import MoveVector from "./value-objects/move-vector.vo";
import ProjectileId from "./value-objects/projectile-id.vo";
import Radius from "./value-objects/radius.vo";
import PickupId from "./value-objects/pickup-id.vo";
import {bonusContent, swordsContent, weaponContent} from "./value-objects/loot-content.vo";
import WeaponRoleEnum from "./enums/weapon-role.enum";
import GameEnum from "./enums/game.enum";
import LootTable from "./services/loot-table";
import ProjectileEntity from "./entities/projectile.entity";
import PickupEntity from "./entities/pickup.entity";
import SwordEntity from "./entities/sword.entity";
import ParticipantEntity from "./entities/participant.entity";
import SwordArena, {SwordConfig} from "./services/sword-arena";
import WeaponFirer from "./services/weapon-firer";
import SpawnPointResolver from "./services/spawn-point-resolver";
import RandomSource from "./services/random-source";
import ProfileId from "../profile/value-objects/profile-id.vo";
import Vec2 from "../common/value-objects/vec2.vo";
import domainBattleConfig, {DomainBattleConfig} from "./config/config";

/** Вращающиеся мечи и сила оружия (TASK-56). */

const A = new ProfileId("a");
const B = new ProfileId("b");
const T0 = new Date("2026-01-01T00:00:00.000Z");
const at = (ms: number): Date => new Date(T0.getTime() + ms);
const fixed = (value: number): RandomSource => ({next: () => value});
const P = (x: number, y: number): Vec2 => new Vec2(x + 2000, y + 2000);

const SWORDS: SwordConfig = {
    orbit: 45, radius: 9, health: 2, regenTime: 5, damage: 2, speed: 1, sticky: 0.75, pickupRadius: 14,
};

const config = (): DomainBattleConfig => ({
    ...domainBattleConfig,
    arena: {width: 6000, height: 6000, shrinkDelay: 0, shrinkSpeed: 0, minRadius: 0},
    participant: {...domainBattleConfig.participant, spawnInvulnerability: 0, invulnerability: 0, startLives: 5, maxLives: 10},
    weapons: {
        [WeaponKindEnum.Basic]: {...domainBattleConfig.weapons[WeaponKindEnum.Basic], autoFireInterval: 1000, projectileSpeed: 100, projectileLifetime: 1000, projectileRadius: 5},
    },
    pickup: {...domainBattleConfig.pickup, spawnInterval: 0, targetMax: 0},
    swords: {...SWORDS},
});

const started = (positions: Array<[ProfileId, Vec2]>) => {
    const battle = BattleEntity.create({
        id: new BattleId("battle-1"),
        playerIds: new BattlePlayerIds(positions.map(([id]) => id)),
        status: new BattleStatus(BattleStatusEnum.Matched),
    });
    const domain = BattleDomain.of(battle, buildBattleOperations(config(), new SpawnPointResolver(fixed(0.5)), fixed(0)));

    domain.init(positions.map(([id]) => id), T0);
    positions.forEach(([id]) => domain.join(id, T0));
    positions.forEach(([id, position]) => {
        battle.participant(id)!.position = position;
        battle.participant(id)!.selectTarget(null);
    });
    domain.tick(T0, 0);
    battle.projectiles = [];
    battle.pickups = [];

    return {battle, domain};
};

const arena = new SwordArena(SWORDS);
const noDamage = () => [];

/** Мечник с мечами в углах angles (радианы). */
const swordsman = (p: ParticipantEntity, angles: number[], health = 2): void => {
    p.equipPrimary(WeaponLoadout.swords());
    p.swords = angles.map(a => new SwordEntity(a, health));
    p.power = Math.max(0, angles.length - 1);
};

const projectile = (battle: BattleEntity, owner: ProfileId, from: Vec2, to: Vec2, damage: number): ProjectileEntity => {
    const shot = ProjectileEntity.create({
        id: new ProjectileId(`p${battle.projectiles.length}`),
        ownerId: owner,
        weaponKind: WeaponKindEnum.Basic,
        position: from,
        velocity: to.sub(from),
        speed: 100,
        radius: new Radius(3),
        spawnedAt: T0,
        lifetime: 100,
        damage,
    });

    shot.advance(to.sub(from).length() / 100);
    battle.addProjectile(shot);

    return shot;
};

describe("Мечи: тип оружия и сила (TASK-56)", () => {
    it("стрелок подбирает мечи — мечник с 1 + power мечами; повторно — +1 меч", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;

        a.power = 2;
        a.equipPrimary(WeaponLoadout.swords());
        expect(a.isSwordsman()).toBe(true);
        expect(a.swords).toHaveLength(3);

        a.equipPrimary(WeaponLoadout.swords());
        expect(a.swords).toHaveLength(4);
        expect(a.power).toBe(3);
    });

    it("мечи без усилений — один меч", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;

        a.equipPrimary(WeaponLoadout.swords());
        expect(a.swords).toHaveLength(1);
    });

    it("мечник подбирает стрельбу — стрелок, мечей нет, сила сохраняется; урон снаряда 1 (TASK-65)", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(0, -300)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0, 1, 2]);
        a.equipPrimary(WeaponLoadout.create(WeaponPatternEnum.Single));

        expect(a.isSwordsman()).toBe(false);
        expect(a.swords).toEqual([]);
        expect(a.power).toBe(2);

        new WeaponFirer(domainBattleConfig.patterns).fire(battle, a, battle.participant(B)!, T0, a.primary);
        expect(battle.projectiles.map(p => p.damage)).toEqual([1]);
        expect(a.shotsPerCycle()).toBe(3);
    });

    it("усиление: стрелку +1 выстрел за цикл (TASK-65), мечнику +1 меч", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(500, 0)]]);
        const a = battle.participant(A)!;
        const b = battle.participant(B)!;

        swordsman(b, [0]);
        a.boost();
        b.boost();

        expect(a.projectileDamage()).toBe(1);
        expect(a.shotsPerCycle()).toBe(2);
        expect(b.swords).toHaveLength(2);
    });

    it("подбор лутбокса с мечами и бонуса «усиление» касанием", () => {
        const {battle, domain} = started([[A, P(0, 0)]]);
        const box = (id: string, content: ReturnType<typeof swordsContent>) => PickupEntity.create({
            id: new PickupId(id), rarity: RarityEnum.Common, content, position: P(0, 0), radius: new Radius(14),
        });

        battle.addPickup(box("swords", swordsContent()));
        domain.tick(at(50), 0.05);
        battle.addPickup(box("boost", bonusContent(BonusKindEnum.WeaponBoost)));
        domain.tick(at(100), 0.05);

        expect(battle.participant(A)!.isSwordsman()).toBe(true);
        expect(battle.participant(A)!.swords).toHaveLength(2);
    });

    it("мечник не стреляет", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -300)]]);
        const a = battle.participant(A)!;

        swordsman(a, [Math.PI / 2]);
        a.autoFireReadyAt = new Date(0);
        a.selectTarget(B);
        domain.tick(at(50), 0.05);

        expect(battle.projectiles.filter(p => p.ownerId.equals(A))).toEqual([]);
    });
});

describe("Мечи: столкновения (TASK-56)", () => {
    it("снаряд урона 1 о меч здоровья 2: снаряд гаснет, меч −1; второй — меч ломается, падает бонус (TASK-69)", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(500, 0)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0, Math.PI]);
        const sword = a.swords[0];
        const tip = P(45, 0);

        projectile(battle, B, tip.add(new Vec2(0, -20)), tip.add(new Vec2(0, 20)), 1);
        arena.resolve(battle, noDamage);
        expect(battle.projectiles).toEqual([]);
        expect(sword.health).toBeCloseTo(1);

        projectile(battle, B, tip.add(new Vec2(0, -20)), tip.add(new Vec2(0, 20)), 1);
        arena.resolve(battle, noDamage);

        expect(a.swords).toHaveLength(1);
        expect(a.power).toBe(0);
        expect(battle.pickups.map(p => p.content)).toEqual([bonusContent(BonusKindEnum.WeaponBoost)]);
    });

    it("пробивания нет (TASK-65): меч здоровья 2 держит два снаряда, оба гаснут", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(500, 0)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0]);
        const tip = P(45, 0);
        projectile(battle, B, tip.add(new Vec2(0, -20)), tip.add(new Vec2(0, 20)), 1);
        arena.resolve(battle, noDamage);

        expect(a.swords).toHaveLength(1);
        expect(battle.projectiles).toEqual([]);

        projectile(battle, B, tip.add(new Vec2(0, -20)), tip.add(new Vec2(0, 20)), 1);
        arena.resolve(battle, noDamage);

        expect(a.swords).toEqual([]);
        expect(battle.projectiles).toEqual([]);
    });

    it("свой снаряд свой меч не трогает", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(500, 0)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0]);
        const tip = P(45, 0);

        projectile(battle, A, tip.add(new Vec2(0, -20)), tip.add(new Vec2(0, 20)), 5);
        arena.resolve(battle, noDamage);

        expect(a.swords[0].health).toBe(2);
        expect(battle.projectiles).toHaveLength(1);
    });

    it("меч о меч: раненый ломается, другой теряет его остаток здоровья", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(100, 0)]]);
        const a = battle.participant(A)!;
        const b = battle.participant(B)!;

        swordsman(a, [0], 2);
        swordsman(b, [Math.PI], 0.5);
        arena.resolve(battle, noDamage);

        expect(b.swords).toEqual([]);
        expect(a.swords[0].health).toBeCloseTo(1.5);
    });

    it("меч касается врага (TASK-66): удар сразу и каждые 0.2 с; длинный шаг — несколько ударов; отошёл — счёт заново", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(45, 0)]]);
        const a = battle.participant(A)!;
        const b = battle.participant(B)!;
        const hits: number[] = [];
        const damage = (victim: ParticipantEntity, _owner: ProfileId, amount: number) => {
            hits.push(amount);

            return [];
        };

        swordsman(a, [0]);
        arena.resolve(battle, damage, at(0));
        arena.resolve(battle, damage, at(100));
        expect(hits).toHaveLength(1);
        arena.resolve(battle, damage, at(200));
        expect(hits).toHaveLength(2);
        // Шаг на 0.6 с: прошло три интервала — три удара.
        arena.resolve(battle, damage, at(800));
        expect(hits).toHaveLength(5);

        b.position = P(500, 0);
        arena.resolve(battle, damage, at(850));
        b.position = P(45, 0);
        arena.resolve(battle, damage, at(900));
        expect(hits).toHaveLength(6);
    });

    it("меч о игрока: урон 2 при новом касании, пока касается — повторно нет", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(45, 0)]]);
        const a = battle.participant(A)!;
        const b = battle.participant(B)!;
        const hits: number[] = [];
        const damage = (victim: ParticipantEntity, _owner: ProfileId, amount: number) => {
            victim.hit(T0, 0, amount);
            hits.push(amount);

            return [];
        };

        swordsman(a, [0]);
        arena.resolve(battle, damage);
        arena.resolve(battle, damage);

        expect(hits).toEqual([2]);
        expect(b.lives.value).toBe(3);
        expect(a.swords[0].health).toBe(2);

        b.position = P(500, 0);
        arena.resolve(battle, damage);
        b.position = P(45, 0);
        arena.resolve(battle, damage);
        expect(hits).toEqual([2, 2]);
    });

    it("мечи бота тренировки (holdsFire) игрока не ранят", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(45, 0)]]);
        const hits: number[] = [];

        battle.botIds = [A];
        Object.assign(battle, {training: true});
        swordsman(battle.participant(A)!, [0]);
        arena.resolve(battle, (_v, _o, amount) => {
            hits.push(amount);
            return [];
        });

        expect(battle.holdsFire(A)).toBe(true);
        expect(hits).toEqual([]);
    });

    it("снаряд игроку — урон снаряда (из поля снаряда)", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -100)]]);
        const b = battle.participant(B)!;

        projectile(battle, A, P(0, -140), P(0, -130), 3);
        battle.projectiles[0].advance(0);
        domain.tick(at(500), 0.3);

        expect(b.lives.value).toBe(2);
    });
});

describe("Мечи: движение (TASK-56)", () => {
    it("вращаются в одну сторону, 1 оборот в секунду без стика", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0]);
        arena.spin(battle, 0.25);

        expect(a.swords[0].angle).toBeCloseTo(Math.PI / 2);
    });

    it("в сторону правого стика медленнее, напротив — быстрее (залипание)", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0, Math.PI]);
        a.aim = new AimVector(0, 0, new Vec2(1, 0));
        arena.spin(battle, 0.01);

        const toward = a.swords[0].angle;
        const away = a.swords[1].angle - Math.PI;

        expect(toward).toBeCloseTo(2 * Math.PI * 0.25 * 0.01);
        expect(away).toBeCloseTo(2 * Math.PI * 1.75 * 0.01);
    });

    it("здоровье восстанавливается с нуля до полного за 5 с", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0], 0.0001);
        arena.spin(battle, 2.5);
        expect(a.swords[0].health).toBeCloseTo(1, 2);
        arena.spin(battle, 5);
        expect(a.swords[0].health).toBe(2);
    });

    it("выбывший мечник теряет мечи", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0, 1]);
        a.eliminate();

        expect(a.swords).toEqual([]);
    });
});

describe("Мечи: лутбоксы", () => {
    it("оружие-мечи и стрельба различаются содержимым", () => {
        expect(swordsContent()).not.toEqual(weaponContent(WeaponPatternEnum.Single, WeaponRoleEnum.Primary));
    });
});

describe("Управление по типу оружия через тик боя (TASK-57)", () => {
    const stick = (domain: BattleDomain, fire: Vec2, now: Date) => domain.move(BattleMove.create({
        battleId: new BattleId("battle-1"), profileId: A, move: MoveVector.zero, aim: new AimVector(0, 0, fire),
    }), now);
    /** Средний вектор мечей от владельца: куда они сместились. */
    const lean = (p: ParticipantEntity): Vec2 => p.swords
        .map(s => new Vec2(Math.cos(s.angle), Math.sin(s.angle)))
        .reduce((sum, v) => sum.add(v), Vec2.zero)
        .scale(1 / p.swords.length);

    it("мечник: стик собирает мечи в свою сторону, выстрелов нет; подобрал стрельбу — тот же стик задаёт направление выстрела", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -1500)]]);
        const a = battle.participant(A)!;

        swordsman(a, [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]);
        a.autoFireReadyAt = new Date(0);
        const right = new Vec2(1, 0);
        for (let t = 1; t <= 40; t++) {
            stick(domain, right, at(t * 50 - 10));
            domain.tick(at(t * 50), 0.05);
        }

        expect(lean(a).x).toBeGreaterThan(0.3);
        expect(Math.abs(lean(a).y)).toBeLessThan(lean(a).x);
        expect(battle.projectiles.filter(p => p.ownerId.equals(A))).toEqual([]);

        battle.addPickup(PickupEntity.create({
            id: new PickupId("gun"), rarity: RarityEnum.Common, content: weaponContent(WeaponPatternEnum.Single, WeaponRoleEnum.Primary),
            position: a.position, radius: new Radius(14),
        }));
        a.autoFireReadyAt = new Date(0);
        stick(domain, right, at(2040));
        domain.tick(at(2050), 0.05);
        stick(domain, right, at(2090));
        domain.tick(at(2100), 0.05);

        const shots = battle.projectiles.filter(p => p.ownerId.equals(A));
        expect(a.isSwordsman()).toBe(false);
        expect(shots.length).toBeGreaterThan(0);
        expect(shots[0].velocity().normalize().x).toBeCloseTo(1);
    });
});

describe("Spin Sword Arena: битва только с мечами (TASK-60)", () => {
    const swordBattle = (positions: Array<[ProfileId, Vec2]>, training = false) => {
        const battle = BattleEntity.create({
            id: new BattleId("battle-1"),
            playerIds: new BattlePlayerIds(positions.map(([id]) => id)),
            status: new BattleStatus(BattleStatusEnum.Matched),
            game: GameEnum.SpinSword,
            training,
        });
        const domain = BattleDomain.of(battle, buildBattleOperations(config(), new SpawnPointResolver(fixed(0.5)), fixed(0)));

        domain.init(positions.map(([id]) => id), T0);
        positions.forEach(([id]) => domain.join(id, T0));
        positions.forEach(([id, position]) => {
            battle.participant(id)!.position = position;
        });

        return {battle, domain};
    };
    const box = (battle: BattleEntity, id: string, content: ReturnType<typeof swordsContent>, at: Vec2) => battle.addPickup(PickupEntity.create({
        id: new PickupId(id), rarity: RarityEnum.Common, content, position: at, radius: new Radius(14),
    }));

    it("каждый входит мечником с одним мечом и не стреляет", () => {
        const {battle, domain} = swordBattle([[A, P(0, 0)], [B, P(0, -1500)]]);
        const a = battle.participant(A)!;

        expect(a.isSwordsman()).toBe(true);
        expect(a.swords).toHaveLength(1);
        expect(battle.participant(B)!.swords).toHaveLength(1);

        a.autoFireReadyAt = new Date(0);
        domain.tick(at(50), 0.05);
        expect(battle.projectiles).toEqual([]);
    });

    it("лутбокс со стрельбой даёт мечи; скорострельность, мультивыстрел, взрыв — +1 меч", () => {
        const {battle, domain} = swordBattle([[A, P(0, 0)], [B, P(0, -1500)]]);
        const a = battle.participant(A)!;
        battle.pickups = [];

        box(battle, "gun", weaponContent(WeaponPatternEnum.Single, WeaponRoleEnum.Primary), a.position);
        domain.tick(at(50), 0.05);
        expect(a.isSwordsman()).toBe(true);
        expect(a.swords).toHaveLength(2);

        [BonusKindEnum.FireRate, BonusKindEnum.Multishot, BonusKindEnum.Blast].forEach((bonus, i) => {
            box(battle, `b${i}`, bonusContent(bonus), a.position);
            domain.tick(at(100 + i * 50), 0.05);
        });
        expect(a.swords).toHaveLength(5);
        expect(a.effects).toEqual([]);
    });

    it("выпадают только мечи из оружия; бонусы стрельбы остаются", () => {
        const loot = new LootTable(fixed(0), {...domainBattleConfig.loot, content: {bonus: 0, primary: 1, swords: 0}}, 10, domainBattleConfig.patterns.kinds);

        expect(loot.rollContent(true)).toEqual(swordsContent());
        expect(loot.rollContent(false)).not.toEqual(swordsContent());
    });

    it("тренировка: рядом выкладываются только мечи", () => {
        const {battle} = swordBattle([[A, P(0, 0)]], true);

        expect(battle.pickups.filter(p => p.isWeapon()).map(p => p.content)).toEqual([swordsContent()]);
    });

    it("Dodgepoint: стрелку бонус стрельбы — эффект (TASK-69)", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -1500)]]);
        const a = battle.participant(A)!;

        expect(a.isSwordsman()).toBe(false);
        battle.addPickup(PickupEntity.create({
            id: new PickupId("fr"), rarity: RarityEnum.Common, content: bonusContent(BonusKindEnum.FireRate), position: a.position, radius: new Radius(14),
        }));
        domain.tick(at(50), 0.05);

        expect(a.swords).toEqual([]);
        expect(a.effects.map(e => e.kind)).toEqual([BonusKindEnum.FireRate]);
    });
});

describe("Старт мечником во всех играх (TASK-64)", () => {
    const join = (startWithSwords: number) => {
        const battle = BattleEntity.create({
            id: new BattleId("battle-1"),
            playerIds: new BattlePlayerIds([A]),
            status: new BattleStatus(BattleStatusEnum.Matched),
        });
        const cfg = {...config(), participant: {...config().participant, startWithSwords}};
        const domain = BattleDomain.of(battle, buildBattleOperations(cfg, new SpawnPointResolver(fixed(0.5)), fixed(0)));

        domain.init([A], T0);
        domain.join(A, T0);

        return battle.participant(A)!;
    };

    it("Dodgepoint: вход мечником с одним мечом; выключено — стрелком", () => {
        const a = join(1);

        expect(a.isSwordsman()).toBe(true);
        expect(a.swords).toHaveLength(1);
        expect(join(0).isSwordsman()).toBe(false);
    });

    it("мечник подбирает стрельбу — стрелок", () => {
        const a = join(1);

        a.equipPrimary(WeaponLoadout.create(WeaponPatternEnum.Single));

        expect(a.isSwordsman()).toBe(false);
        expect(a.swords).toEqual([]);
    });
});

describe("Сила стрелка — выстрелы за цикл (TASK-65)", () => {
    const shots = (boosts: number): number => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -300)]]);
        const a = battle.participant(A)!;

        a.equipPrimary(WeaponLoadout.create(WeaponPatternEnum.Single));
        for (let i = 0; i < boosts; i++) a.boost();
        a.selectTarget(B);
        a.autoFireReadyAt = T0;
        // Один цикл автоогня (интервал оружия × паттерн), 20 шагов; последний — раньше конца цикла.
        const cycle = a.weapon.autoFireInterval * new WeaponFirer(domainBattleConfig.patterns).primaryInterval(a.primary) * 1000;
        // Шаг длинный (интервал в тестовом конфиге большой) — снаряд улетает за тот же шаг,
        // поэтому считаем выстрелы по вызовам WeaponFirer.fire.
        const fire = jest.spyOn(WeaponFirer.prototype, "fire");
        for (let t = 0; t < 20; t++) {
            // Не выпасть по таймауту бездействия на длинных шагах.
            [a, battle.participant(B)!].forEach(p => p.seen(at(t * cycle / 20)));
            domain.tick(at(t * cycle / 20), cycle / 20 / 1000);
        }
        const count = fire.mock.calls.filter(([, shooter]) => shooter === a).length;
        fire.mockRestore();

        return count;
    };

    it("за один интервал автоогня (1 с): без усилений 1 выстрел, одно — 2, три — 4", () => {
        expect(shots(0)).toBe(1);
        expect(shots(1)).toBe(2);
        expect(shots(3)).toBe(4);
    });

    it("выстрелы цикла идут равномерно", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;

        a.equipPrimary(WeaponLoadout.create(WeaponPatternEnum.Single));
        a.boost();
        a.boost();
        a.boost();
        a.autoFireReadyAt = T0;
        const cycle = a.weapon.autoFireInterval * 1000;
        const fired: number[] = [];
        for (let t = 0; t < 20; t++) {
            if (a.takeAutoFireShots(at(t * cycle / 20), cycle / 20 / 1000) > 0) fired.push(t);
        }

        expect(fired).toEqual([0, 5, 10, 15]);
    });
});

describe("Мечник одинаково во всех играх; сломанный меч падает бонусом (TASK-69)", () => {
    const box = (battle: BattleEntity, id: string, content: ReturnType<typeof swordsContent>, at: Vec2) => battle.addPickup(PickupEntity.create({
        id: new PickupId(id), rarity: RarityEnum.Common, content, position: at, radius: new Radius(14),
    }));

    it("Dodgepoint: мечнику скорострельность, мультивыстрел и взрыв — по +1 мечу, эффектов нет", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -1500)]]);
        const a = battle.participant(A)!;
        battle.pickups = [];
        swordsman(a, [0]);

        [BonusKindEnum.FireRate, BonusKindEnum.Multishot, BonusKindEnum.Blast].forEach((bonus, i) => {
            box(battle, `b${i}`, bonusContent(bonus), a.position);
            domain.tick(at(50 + i * 50), 0.05);
        });

        expect(a.swords).toHaveLength(4);
        expect(a.effects).toEqual([]);
    });

    it("сломанный меч падает бонусом: усиление или бонус стрелка, не мечи; поднял — +1 меч", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(0, -1500)]]);
        const a = battle.participant(A)!;
        battle.pickups = [];
        const dropping = new SwordArena(SWORDS, () => BonusKindEnum.Multishot);

        swordsman(a, [0, Math.PI]);
        const tip = P(45, 0);
        projectile(battle, B, tip.add(new Vec2(0, -20)), tip.add(new Vec2(0, 20)), 1);
        projectile(battle, B, tip.add(new Vec2(0, -20)), tip.add(new Vec2(0, 20)), 1);
        dropping.resolve(battle, noDamage);
        dropping.resolve(battle, noDamage);
        expect(a.swords).toHaveLength(1);
        expect(battle.pickups.map(p => p.content)).toEqual([bonusContent(BonusKindEnum.Multishot)]);

        a.position = battle.pickups[0].position;
        domain.tick(at(50), 0.05);

        expect(battle.pickups).toEqual([]);
        expect(a.swords).toHaveLength(2);
        expect(a.effects).toEqual([]);
    });

    it("выпадение со сломанного меча — только усиление и бонусы стрелка, по весам", () => {
        const kinds = new Set<BonusKindEnum>();
        for (const r of [0, 0.2, 0.4, 0.6, 0.8, 0.99]) {
            kinds.add(new LootTable(fixed(r), domainBattleConfig.loot, 10).rollSwordDrop());
        }

        expect([...kinds].sort()).toEqual([BonusKindEnum.WeaponBoost, BonusKindEnum.FireRate, BonusKindEnum.Multishot, BonusKindEnum.Blast].sort());
    });
});

describe("Сломанный меч падает с разлётом (TASK-78)", () => {
    const DROP: SwordConfig = {...SWORDS, dropDistance: 100, dropTime: 0.4, dropSpread: 30};

    const breakSword = (battle: BattleEntity, owner: ProfileId, enemy: ProfileId, random: number): PickupEntity => {
        const a = battle.participant(owner)!;
        const tip = a.position.add(new Vec2(45, 0));
        const dropping = new SwordArena(DROP, () => BonusKindEnum.Blast, fixed(random));

        swordsman(a, [0, Math.PI], 1);
        projectile(battle, enemy, tip.add(new Vec2(0, -20)), tip.add(new Vec2(0, 20)), 1);
        dropping.resolve(battle, noDamage);
        expect(battle.pickups).toHaveLength(1);

        return battle.pickups[0];
    };

    const fly = (pickup: PickupEntity, battle: BattleEntity, seconds: number): void => {
        for (let t = 0; t < seconds - 1e-9; t += 0.05) {
            pickup.fly(0.05, battle.map);
        }
    };

    it("вылетает наружу по направлению меча, пролетает 100 ед. за 0.4 с и падает", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(0, -1500)]]);
        const pickup = breakSword(battle, A, B, 0.5);

        expect(pickup.position).toEqual(P(45, 0));
        expect(pickup.isAirborne()).toBe(true);

        fly(pickup, battle, 0.2);
        expect(pickup.isAirborne()).toBe(true);
        expect(pickup.position.x - P(45, 0).x).toBeCloseTo(75);

        fly(pickup, battle, 0.2);
        expect(pickup.isAirborne()).toBe(false);
        expect(pickup.velocity).toEqual(Vec2.zero);
        expect(pickup.position.x).toBeCloseTo(P(145, 0).x);
        expect(pickup.position.y).toBeCloseTo(P(145, 0).y);
    });

    it("разброс ±30° от направления меча", () => {
        for (const [random, degrees] of [[0, -30], [1 - 1e-12, 30]]) {
            const {battle} = started([[A, P(0, 0)], [B, P(0, -1500)]]);
            const pickup = breakSword(battle, A, B, random);
            const heading = Math.atan2(pickup.velocity.y, pickup.velocity.x);

            expect(heading).toBeCloseTo(degrees * Math.PI / 180);
        }
    });

    it("не вылетает за край карты", () => {
        const {battle} = started([[A, P(0, 0)], [B, P(0, -1500)]]);
        const pickup = breakSword(battle, A, B, 0.5);

        pickup.position = battle.map.clamp(new Vec2(battle.map.center.x + battle.map.radius, battle.map.center.y), 14);
        fly(pickup, battle, 0.5);

        expect(pickup.position.distanceTo(battle.map.center)).toBeLessThanOrEqual(battle.map.radius - 14 + 1e-6);
    });

    it("в полёте не подобрать; упал — ничей, подбирает любой", () => {
        const {battle, domain} = started([[A, P(0, 0)], [B, P(300, 0)]]);
        const b = battle.participant(B)!;
        const pickup = PickupEntity.create({
            id: new PickupId("drop"), content: bonusContent(BonusKindEnum.Blast), position: P(300, 0), radius: new Radius(14),
        });

        pickup.launch(new Vec2(500, 0), 1250);
        battle.addPickup(pickup);
        domain.tick(at(50), 0.05);
        expect(battle.pickups).toEqual([pickup]);

        for (let i = 2; i <= 8; i++) {
            domain.tick(at(50 * i), 0.05);
        }

        expect(pickup.isAirborne()).toBe(false);
        b.position = pickup.position;
        domain.tick(at(450), 0.05);
        expect(battle.pickups).toEqual([]);
    });
});

describe("Отпущенный стик — мечи равномерно по окружности (TASK-80)", () => {
    const EVEN: SwordConfig = {...SWORDS, speed: 0, spreadTime: 0.5};
    const gaps = (angles: number[]): number[] => {
        const sorted = [...angles].sort((x, y) => x - y);

        return sorted.map((a, i) => ((i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI) - a));
    };
    const spin = (arena: SwordArena, battle: BattleEntity, seconds: number): void => {
        for (let t = 0; t < seconds - 1e-9; t += 0.05) {
            arena.spin(battle, 0.05);
        }
    };

    it("кучка из 4 мечей за 0.5 с расходится почти до 90°, дальше — ровно", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;
        const even = new SwordArena(EVEN);

        swordsman(a, [0, 0.1, 0.2, 0.3]);
        spin(even, battle, 0.5);
        gaps(a.swords.map(s => s.angle)).forEach(g => expect(Math.abs(g - Math.PI / 2)).toBeLessThan(0.1 * Math.PI / 2));

        spin(even, battle, 1.5);
        gaps(a.swords.map(s => s.angle)).forEach(g => expect(g).toBeCloseTo(Math.PI / 2, 3));
    });

    it("сохраняет порядок и средний поворот: кучка вокруг 0 остаётся вокруг 0", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;
        const even = new SwordArena(EVEN);

        swordsman(a, [2 * Math.PI - 0.1, 0.1]);
        spin(even, battle, 3);

        const [first, second] = a.swords.map(s => s.angle);

        expect(Math.cos(first)).toBeCloseTo(0, 3);
        expect(Math.cos(second)).toBeCloseTo(0, 3);
        expect(Math.sin(first)).toBeCloseTo(-1, 3);
        expect(Math.sin(second)).toBeCloseTo(1, 3);
    });

    it("стик нажат — не выравнивает (щит)", () => {
        const {battle} = started([[A, P(0, 0)]]);
        const a = battle.participant(A)!;
        const even = new SwordArena(EVEN);

        swordsman(a, [0, 0.1]);
        a.aim = new AimVector(0, 0, new Vec2(1, 0));
        spin(even, battle, 1);

        expect(a.swords[1].angle - a.swords[0].angle).toBeCloseTo(0.1);
    });
});
