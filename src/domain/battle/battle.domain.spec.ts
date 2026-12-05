import BattleDomain, {buildBattleOperations, BattleOperations} from "./battle.domain";
import BattleEntity from "./battle.entity";
import BattleId from "./value-objects/battle-id.vo";
import BattlePlayerIds from "./value-objects/battle-player-ids.vo";
import BattleStatus from "./value-objects/battle-status.vo";
import BattleStatusEnum from "./enums/battle-status.enum";
import BattleMove from "./value-objects/battle-move.vo";
import BattleLeave from "./value-objects/battle-leave.vo";
import BattleDisconnect from "./value-objects/battle-disconnect.vo";
import MoveVector from "./value-objects/move-vector.vo";
import AimVector from "./value-objects/aim-vector.vo";
import TargetSwitchEnum from "./enums/target-switch.enum";
import ParticipantStateEnum from "./enums/participant-state.enum";
import BattleEventTypeEnum from "./enums/battle-event-type.enum";
import WeaponKindEnum from "./enums/weapon-kind.enum";
import ProfileId from "../profile/value-objects/profile-id.vo";
import Vec2 from "../common/value-objects/vec2.vo";
import SpawnPointResolver from "./services/spawn-point-resolver";
import RandomSource from "./services/random-source";
import domainBattleConfig, {DomainBattleConfig} from "./config/config";

const A = new ProfileId("a");
const B = new ProfileId("b");
const C = new ProfileId("c");
const BATTLE_ID = new BattleId("battle-1");

const T0 = new Date("2026-01-01T00:00:00.000Z");
const at = (ms: number): Date => new Date(T0.getTime() + ms);

/** Источник случайности, который всегда возвращает 0.5. */
const fixedRandom: RandomSource = {next: () => 0.5};

/** Детерминированный псевдослучайный источник (LCG) — для подбора точек появления. */
const seededRandom = (seed: number): RandomSource => {
    let state = seed >>> 0;

    return {
        next: () => {
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            return state / 2 ** 32;
        },
    };
};

/**
 * Арена круглая. Тесты расставляют участников в координатах 0..2000; чтобы все такие
 * точки были внутри круга, тестовая арена — 6000 × 6000 (центр (3000, 3000), радиус 3000),
 * а координаты из тестов сдвигаются на OFFSET.
 */
const ARENA = 6000;
const OFFSET = 2000;
const P = (x: number, y: number): Vec2 => new Vec2(x + OFFSET, y + OFFSET);

const config = (overrides: Partial<DomainBattleConfig> = {}): DomainBattleConfig => ({
    ...domainBattleConfig,
    arena: {width: ARENA, height: ARENA},
    participant: {...domainBattleConfig.participant, spawnInvulnerability: 0},
    pickup: {...domainBattleConfig.pickup, spawnInterval: 0, targetMax: 0},
    ...overrides,
});

/** Конфигурация с явными параметрами боя — тесты не зависят от дефолтов и env. */
const combatConfig = (props: Partial<{
    autoFireInterval: number;
    fireCooldown: number;
    invulnerability: number;
    spawnInvulnerability: number;
}> = {}): DomainBattleConfig => {
    const base = config();
    const basic = base.weapons[WeaponKindEnum.Basic];

    return {
        ...base,
        participant: {
            ...base.participant,
            invulnerability: props.invulnerability ?? 0,
            spawnInvulnerability: props.spawnInvulnerability ?? 0,
        },
        weapons: {
            ...base.weapons,
            [WeaponKindEnum.Basic]: {
                ...basic,
                autoFireInterval: props.autoFireInterval ?? basic.autoFireInterval,
                fireCooldown: props.fireCooldown ?? basic.fireCooldown,
            },
        },
    };
};

const shotsBy = (battle: BattleEntity, id: ProfileId): number =>
    battle.projectiles.filter(p => p.ownerId.equals(id)).length;

const operations = (cfg: DomainBattleConfig = config()): BattleOperations =>
    buildBattleOperations(cfg, new SpawnPointResolver(fixedRandom));

const move = (profileId: ProfileId, props: Partial<{
    move: MoveVector; aim: AimVector; switchTarget: TargetSwitchEnum; fire: boolean;
}> = {}): BattleMove => BattleMove.create({
    battleId: BATTLE_ID,
    profileId,
    move: props.move ?? MoveVector.zero,
    aim: props.aim ?? AimVector.zero,
    switchTarget: props.switchTarget ?? TargetSwitchEnum.None,
    fire: props.fire ?? false,
});

/** Битва в STARTED с участниками в заданных позициях. */
const startedBattle = (
    positions: Array<[ProfileId, Vec2]>,
    ops: BattleOperations = operations(),
): { battle: BattleEntity; domain: BattleDomain } => {
    const battle = BattleEntity.create({
        id: BATTLE_ID,
        playerIds: new BattlePlayerIds(positions.map(([id]) => id)),
        status: new BattleStatus(BattleStatusEnum.Matched),
    });
    const domain = BattleDomain.of(battle, ops);

    domain.init(positions.map(([id]) => id), T0);

    for (const [id] of positions) {
        domain.join(id, T0);
    }

    for (const [id, position] of positions) {
        battle.participant(id)!.position = position.add(new Vec2(OFFSET, OFFSET));
    }

    // Цели назначены по исходным позициям — пересчитываем по заданным.
    for (const participant of battle.participants) {
        participant.selectTarget(null);
    }
    domain.tick(T0, 0);

    return {battle, domain};
};

/** Добор: matchmaking принял игрока, игрок подключился (BattleStart). */
const admitAndJoin = (domain: BattleDomain, id: ProfileId, now: Date) => {
    domain.admit([id], now);

    return domain.join(id, now);
};

const joinedTypes = (outcome: { events: Array<{ type: BattleEventTypeEnum }> }) => outcome.events.map(e => e.type);

describe("BattleDomain", () => {
    describe("init / admit / join", () => {
        it("starts the battle at once; matched players wait until they connect", () => {
            const battle = BattleEntity.create({
                id: BATTLE_ID,
                playerIds: new BattlePlayerIds([A, B]),
                status: new BattleStatus(BattleStatusEnum.Matched),
            });
            const domain = BattleDomain.of(battle, operations());

            const events = domain.init([A, B], T0);

            expect(events.map(e => e.type)).toEqual([BattleEventTypeEnum.BattleStarted]);
            expect(battle.status.value).toBe(BattleStatusEnum.Started);
            expect(battle.createdAt).toEqual(T0);
            expect(battle.participants).toHaveLength(0);
            expect(battle.pending.map(p => p.id.value)).toEqual(["a", "b"]);

            expect(joinedTypes(domain.join(A, at(10)))).toEqual([BattleEventTypeEnum.ParticipantJoined]);
            expect(joinedTypes(domain.join(B, at(20)))).toEqual([BattleEventTypeEnum.ParticipantJoined]);

            expect(battle.pending).toHaveLength(0);
            expect(battle.participant(A)!.targetId?.value).toBe("b");
            expect(battle.participant(B)!.targetId?.value).toBe("a");

            for (const participant of battle.participants) {
                expect(participant.lives.value).toBe(domainBattleConfig.participant.startLives);
                expect(participant.weapon.kind).toBe(WeaponKindEnum.Basic);
                expect(participant.state).toBe(ParticipantStateEnum.Active);
            }
        });

        it("supports more than two participants", () => {
            const {battle} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(500, 500)], [C, new Vec2(900, 900)]]);

            expect(battle.activeParticipants()).toHaveLength(3);
        });

        it("rejects BattleStart of a player the battle has not admitted", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            expect(domain.join(C, at(10))).toEqual({accepted: false, events: []});
            expect(battle.participant(C)).toBeNull();
        });

        it("an admitted player is not on the field until BattleStart", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            domain.admit([C], at(1000));

            expect(battle.participant(C)).toBeNull();
            expect(battle.isPending(C)).toBe(true);
            expect(battle.playerIds.includes(C)).toBe(true);

            const outcome = domain.join(C, at(2000));

            expect(outcome.accepted).toBe(true);
            expect(joinedTypes(outcome)).toEqual([BattleEventTypeEnum.ParticipantJoined]);
            expect(battle.isPending(C)).toBe(false);

            const c = battle.participant(C)!;

            expect(c.isActive()).toBe(true);
            expect(c.targetId).not.toBeNull();
            expect(c.isInvulnerable(at(2000))).toBe(false);
        });

        it("admit does not touch an active participant", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            domain.admit([A], at(10));

            expect(battle.isPending(A)).toBe(false);
            expect(battle.participant(A)!.isActive()).toBe(true);
        });

        it("joins a fourth participant into a running battle of three", () => {
            const cfg = config();
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)], [C, new Vec2(1500, 100)]],
                buildBattleOperations(cfg, new SpawnPointResolver(seededRandom(7))),
            );
            const D = new ProfileId("d");

            expect(joinedTypes(admitAndJoin(domain, D, at(1000)))).toEqual([BattleEventTypeEnum.ParticipantJoined]);
            expect(battle.activeParticipants()).toHaveLength(4);

            const d = battle.participant(D)!;

            for (const other of [A, B, C]) {
                expect(battle.participant(other)!.position.distanceTo(d.position))
                    .toBeGreaterThanOrEqual(cfg.participant.spawnMinDistance);
            }

            for (const participant of battle.activeParticipants()) {
                expect(participant.targetId).not.toBeNull();
                expect(participant.targetId!.equals(participant.id)).toBe(false);
                expect(battle.participant(participant.targetId!)!.isActive()).toBe(true);
            }
        });

        it("fills the default 2000×2000 arena up to 20 participants", () => {
            const battle = BattleEntity.create({
                id: BATTLE_ID,
                playerIds: new BattlePlayerIds([A, B]),
                status: new BattleStatus(BattleStatusEnum.Matched),
            });
            const domain = BattleDomain.of(battle, buildBattleOperations(
                config({arena: {width: 2000, height: 2000}}),
                new SpawnPointResolver(seededRandom(42)),
            ));

            domain.init([A, B], T0);
            domain.join(A, T0);
            domain.join(B, T0);

            for (let i = 3; i <= 20; i++) {
                expect(joinedTypes(admitAndJoin(domain, new ProfileId(`p${i}`), at(i * 100))))
                    .toEqual([BattleEventTypeEnum.ParticipantJoined]);
            }

            expect(battle.map.width).toBe(2000);
            expect(battle.activeParticipants()).toHaveLength(20);

            const positions = new Set(battle.participants.map(p => `${p.position.x}:${p.position.y}`));

            expect(positions.size).toBe(20);

            for (const participant of battle.activeParticipants()) {
                expect(battle.map.contains(participant.position)).toBe(true);
                expect(battle.participant(participant.targetId!)!.isActive()).toBe(true);
            }
        });

        it("gives a participant spawn invulnerability from the moment it connects", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]],
                operations(combatConfig({spawnInvulnerability: 5})),
            );

            domain.admit([C], at(500));
            domain.join(C, at(1000));

            const c = battle.participant(C)!;

            expect(c.isInvulnerable(at(5999))).toBe(true);
            expect(c.isInvulnerable(at(6000))).toBe(false);
        });

        it("BattleStart of an active participant is accepted without changes", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            expect(domain.join(A, at(10))).toEqual({accepted: true, events: []});
            expect(battle.participants).toHaveLength(2);
        });

        it("a participant who left returns as a fresh one; until it connects the old record is hidden", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)], [C, new Vec2(900, 100)]]);

            domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: C}), at(20));
            domain.admit([C], at(25));

            expect(battle.visibleParticipants().map(p => p.id.value)).toEqual(["a", "b"]);

            const outcome = domain.join(C, at(30));
            const c = battle.participant(C)!;

            expect(joinedTypes(outcome)).toEqual([BattleEventTypeEnum.ParticipantJoined]);
            expect(c.isActive()).toBe(true);
            expect(c.lives.value).toBe(domainBattleConfig.participant.startLives);
            expect(battle.participants.filter(p => p.id.equals(C))).toHaveLength(1);
            expect(battle.visibleParticipants()).toHaveLength(3);
        });

        it("an eliminated participant returns with start lives", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(130, 100)], [C, new Vec2(1900, 1900)]],
                operations(combatConfig({invulnerability: 0})),
            );
            const b = battle.participant(B)!;

            b.lives = b.lives.decrement().decrement().decrement().decrement();
            domain.tick(at(100), 0.1);

            expect(battle.participant(B)!.state).toBe(ParticipantStateEnum.Eliminated);

            admitAndJoin(domain, B, at(3100));

            const returned = battle.participant(B)!;

            expect(returned.isActive()).toBe(true);
            expect(returned.lives.value).toBe(domainBattleConfig.participant.startLives);
            expect(returned.targetId).not.toBeNull();
        });
    });

    describe("players who do not connect", () => {
        const startTimeout = (seconds: number): BattleOperations => {
            const base = config();

            return operations({...base, participant: {...base.participant, startTimeout: seconds}});
        };

        it("an admitted player who does not connect within startTimeout leaves and frees the slot", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]], startTimeout(30));

            domain.admit([C], at(1000));
            domain.tick(at(30_999), 0.05);

            expect(battle.isPending(C)).toBe(true);

            const events = domain.tick(at(31_000), 0.05);

            expect(events).toContainEqual({type: BattleEventTypeEnum.ParticipantLeft, profileId: C});
            expect(battle.isPending(C)).toBe(false);
            // Запись LEFT: по ней matchmaking освобождает место.
            expect(battle.participant(C)!.state).toBe(ParticipantStateEnum.Left);
            expect(battle.status.value).toBe(BattleStatusEnum.Started);
            expect(domain.join(C, at(32_000)).accepted).toBe(false);
        });

        it("a returning player who does not connect keeps its old record, which becomes visible again", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)], [C, new Vec2(900, 100)]],
                startTimeout(30),
            );

            domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: C}), at(10));
            domain.admit([C], at(20));
            domain.tick(at(30_020), 0.05);

            expect(battle.participants.filter(p => p.id.equals(C))).toHaveLength(1);
            expect(battle.visibleParticipants().map(p => p.id.value)).toContain("c");
        });

        it("the battle waits for admitted players and finishes when none of them connected", () => {
            const battle = BattleEntity.create({
                id: BATTLE_ID,
                playerIds: new BattlePlayerIds([A, B]),
                status: new BattleStatus(BattleStatusEnum.Matched),
            });
            const domain = BattleDomain.of(battle, startTimeout(30));

            domain.init([A, B], T0);

            expect(domain.tick(at(29_000), 0.05)).toEqual([]);
            expect(battle.status.value).toBe(BattleStatusEnum.Started);

            const events = domain.tick(at(30_000), 0.05);

            expect(events.map(e => e.type)).toEqual([
                BattleEventTypeEnum.ParticipantLeft,
                BattleEventTypeEnum.ParticipantLeft,
                BattleEventTypeEnum.BattleFinished,
            ]);
            expect(battle.status.value).toBe(BattleStatusEnum.Finished);
        });

        it("leave of an admitted player frees the slot", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            domain.admit([C], at(10));

            const events = domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: C}), at(20));

            expect(events).toEqual([{type: BattleEventTypeEnum.ParticipantLeft, profileId: C}]);
            expect(battle.isPending(C)).toBe(false);
            expect(battle.participant(C)!.state).toBe(ParticipantStateEnum.Left);
        });

        it("restore restarts the startTimeout of admitted players", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]], startTimeout(30));

            domain.admit([C], at(0));
            domain.restore(at(25_000));
            domain.tick(at(40_000), 0.05);

            expect(battle.isPending(C)).toBe(true);
        });
    });

    describe("intents", () => {
        it("moves participant by intent and stops after intent expires", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]]);

            expect(domain.move(move(A, {move: MoveVector.create(1, 0)}), T0)).toBe(true);

            domain.tick(at(50), 0.05);
            const afterFirst = battle.participant(A)!.position.x;

            expect(afterFirst).toBeCloseTo(P(500, 0).x + domainBattleConfig.participant.maxSpeed * 0.05);

            // Намерение действует 100 мс; после истечения движение прекращается.
            domain.tick(at(150), 0.05);
            domain.tick(at(200), 0.05);

            expect(battle.participant(A)!.position.x).toBeCloseTo(afterFirst);
            expect(battle.participant(A)!.intent).toBeNull();
        });

        it("clamps movement by the round arena wall", () => {
            // Центр тестовой арены — P(1000, 1000), радиус 3000: A у самой стены справа.
            const {battle, domain} = startedBattle([[A, new Vec2(1000 + 2990, 1000)], [B, new Vec2(1000, 1000)]]);

            domain.move(move(A, {move: MoveVector.create(1, 0)}), T0);
            domain.tick(at(50), 0.05);

            const a = battle.participant(A)!;

            expect(a.position.distanceTo(battle.map.center)).toBeCloseTo(battle.map.radius - a.radius.value);
        });

        it("rejects intents before start and from inactive participants", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: A}), T0);

            expect(battle.participant(A)!.isActive()).toBe(false);
            expect(domain.move(move(A), T0)).toBe(false);
        });

        it("keeps fire and target switch from an earlier packet within the same tick", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(200, 100)], [C, new Vec2(900, 100)]],
                operations(combatConfig({autoFireInterval: 100, fireCooldown: 0})),
            );
            const shotsBefore = shotsBy(battle, A);

            // Два пакета до шага: первый с действиями, второй — только движение.
            domain.move(move(A, {fire: true, switchTarget: TargetSwitchEnum.Next}), at(10));
            domain.move(move(A, {move: MoveVector.create(1, 0)}), at(20));
            domain.tick(at(50), 0.05);

            expect(shotsBy(battle, A)).toBe(shotsBefore + 1);
            expect(battle.participant(A)!.targetId?.value).toBe("c");
            expect(battle.participant(A)!.velocity.x).toBeGreaterThan(0);

            // Действия исполнились один раз и дальше не повторяются.
            domain.move(move(A, {move: MoveVector.create(1, 0)}), at(60));
            domain.tick(at(100), 0.05);

            expect(shotsBy(battle, A)).toBe(shotsBefore + 1);
            expect(battle.participant(A)!.targetId?.value).toBe("c");
        });

        it("switches target once per packet", () => {
            const {battle, domain} = startedBattle([
                [A, new Vec2(100, 100)],
                [B, new Vec2(200, 100)],
                [C, new Vec2(900, 100)],
            ]);

            expect(battle.participant(A)!.targetId?.value).toBe("b");

            domain.move(move(A, {switchTarget: TargetSwitchEnum.Next}), T0);
            domain.tick(at(10), 0.01);
            domain.tick(at(20), 0.01);

            expect(battle.participant(A)!.targetId?.value).toBe("c");

            domain.move(move(A, {switchTarget: TargetSwitchEnum.Prev}), at(20));
            domain.tick(at(30), 0.01);

            expect(battle.participant(A)!.targetId?.value).toBe("b");
        });
    });

    describe("shooting and damage", () => {
        it("auto-fire keeps its own pace regardless of the tick rate", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(1900, 1900)]],
                operations(combatConfig({autoFireInterval: 0.06})),
            );

            // Первый выстрел — на стартовом шаге.
            expect(shotsBy(battle, A)).toBe(1);

            // 600 мс тиками по 50 мс: интервал 60 мс не кратен тику,
            // но готовность копится — ровно 10 выстрелов, а не 6.
            for (let ms = 50; ms <= 600; ms += 50) {
                domain.tick(at(ms), 0.05);
            }

            expect(shotsBy(battle, A)).toBe(11);
        });

        it("auto-fires several shots per tick when the interval is shorter than the tick", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(1900, 1900)]],
                operations(combatConfig({autoFireInterval: 0.02})),
            );

            domain.tick(at(50), 0.05);

            // Готовность на 20 и 40 мс.
            expect(shotsBy(battle, A)).toBe(1 + 2);
        });

        it("does not burst accumulated auto-fire after a pause", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(1900, 1900)]],
                operations(combatConfig({autoFireInterval: 0.06})),
            );

            // Шаг после долгой паузы: готовность копится только в пределах шага.
            domain.tick(at(2000), 0.05);

            expect(shotsBy(battle, A)).toBe(1 + 1);
        });

        it("fires one extra shot per fire request respecting cooldown", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(1900, 1900)]],
                operations(combatConfig({autoFireInterval: 100, fireCooldown: 0.1})),
            );
            const afterAuto = shotsBy(battle, A);

            domain.move(move(A, {fire: true}), at(10));
            domain.tick(at(50), 0.05);

            expect(shotsBy(battle, A)).toBe(afterAuto + 1);

            // Кулдаун 0,1 с ещё не прошёл.
            domain.move(move(A, {fire: true}), at(60));
            domain.tick(at(100), 0.05);

            expect(shotsBy(battle, A)).toBe(afterAuto + 1);

            domain.move(move(A, {fire: true}), at(160));
            domain.tick(at(200), 0.05);

            expect(shotsBy(battle, A)).toBe(afterAuto + 2);
        });

        it("every hit takes a life, even in adjacent ticks", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(100, 100)], [B, new Vec2(130, 100)]],
                operations(combatConfig({autoFireInterval: 0.1, invulnerability: 0})),
            );
            const b = battle.participant(B)!;
            const startLives = b.lives.value;

            // Снаряд со стартового шага за 50 мс долетает до B (30 ед).
            const first = domain.tick(at(50), 0.05);
            // Следующий выстрел (готов на 100 мс) попадает в соседнем тике.
            const second = domain.tick(at(100), 0.05);

            const hitsOnB = [...first, ...second]
                .filter(e => e.type === BattleEventTypeEnum.ParticipantHit && e.profileId.equals(B));

            expect(b.lives.value).toBe(startLives - 2);
            expect(hitsOnB.length).toBe(2);
            expect(b.isInvulnerable(at(100))).toBe(false);
        });

        it("eliminates participant at zero lives, the arena keeps running", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(130, 100)]]);
            const b = battle.participant(B)!;

            b.lives = b.lives.decrement().decrement().decrement().decrement();
            battle.participant(A)!.lives = battle.participant(A)!.lives.increment();

            const events = domain.tick(at(100), 0.1);

            expect(b.state).toBe(ParticipantStateEnum.Eliminated);
            expect(events.map(e => e.type)).toContain(BattleEventTypeEnum.ParticipantEliminated);
            expect(events.map(e => e.type)).not.toContain(BattleEventTypeEnum.BattleFinished);
            expect(battle.status.value).toBe(BattleStatusEnum.Started);
        });

        it("finishes without a winner when the last participants are eliminated at once", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(130, 100)]]);

            for (const id of [A, B]) {
                const p = battle.participant(id)!;
                p.lives = p.lives.decrement().decrement().decrement().decrement();
            }

            const events = domain.tick(at(100), 0.1);

            expect(battle.activeParticipants()).toHaveLength(0);
            expect(events).toContainEqual({type: BattleEventTypeEnum.BattleFinished});
        });
    });

    describe("lifecycle", () => {
        it("leave frees a slot; the battle finishes without a winner when nobody is left", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            const first = domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: A}), at(500));

            expect(first.map(e => e.type)).toEqual([BattleEventTypeEnum.ParticipantLeft]);
            expect(battle.status.value).toBe(BattleStatusEnum.Started);

            const second = domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: B}), at(600));

            expect(second.map(e => e.type)).toEqual([
                BattleEventTypeEnum.ParticipantLeft,
                BattleEventTypeEnum.BattleFinished,
            ]);
            expect(battle.status.value).toBe(BattleStatusEnum.Finished);
            expect(battle.finishedAt).toEqual(at(600));
        });

        it("leave before start cancels the battle", () => {
            const battle = BattleEntity.create({
                id: BATTLE_ID,
                playerIds: new BattlePlayerIds([A, B]),
                status: new BattleStatus(BattleStatusEnum.Matched),
            });

            const events = BattleDomain.of(battle, operations())
                .leave(BattleLeave.create({battleId: BATTLE_ID, profileId: A}), at(100));

            expect(events.map(e => e.type)).toEqual([BattleEventTypeEnum.BattleCancelled]);
            expect(battle.status.value).toBe(BattleStatusEnum.Cancelled);
            expect(battle.finishedAt).toEqual(at(100));
        });
    });

    describe("disconnect and idle", () => {
        const timeouts = (disconnectTimeout: number, idleTimeout: number): BattleOperations => {
            const base = config();

            return operations({...base, participant: {...base.participant, disconnectTimeout, idleTimeout}});
        };

        const disconnect = (domain: BattleDomain, profileId: ProfileId, now: Date): void => {
            domain.disconnect(BattleDisconnect.create({battleId: BATTLE_ID, profileId}), now);
        };

        it("disconnected participant stays without control until disconnectTimeout, then leaves", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]],
                timeouts(30, 600),
            );

            domain.move(move(A, {move: MoveVector.create(1, 0)}), T0);
            disconnect(domain, A, T0);

            expect(domain.tick(at(29_999), 0.05).map(e => e.type)).not.toContain(BattleEventTypeEnum.ParticipantLeft);
            expect(battle.participant(A)!.isActive()).toBe(true);
            expect(battle.participant(A)!.connected).toBe(false);
            expect(battle.participant(A)!.position.x).toBe(P(500, 0).x);

            const events = domain.tick(at(30_000), 0.05);

            expect(events).toContainEqual({type: BattleEventTypeEnum.ParticipantLeft, profileId: A});
            expect(battle.participant(A)!.state).toBe(ParticipantStateEnum.Left);
            expect(battle.status.value).toBe(BattleStatusEnum.Started);
        });

        it("repeated disconnect does not postpone the timeout", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]],
                timeouts(30, 600),
            );

            disconnect(domain, A, T0);
            disconnect(domain, A, at(20_000));
            domain.tick(at(30_000), 0.05);

            expect(battle.participant(A)!.state).toBe(ParticipantStateEnum.Left);
        });

        it("restore starts the disconnect timeout for a participant disconnected without a timestamp", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]],
                timeouts(30, 600),
            );

            battle.participant(A)!.connected = false;
            battle.participant(A)!.disconnectedAt = null;
            domain.restore(at(1_000));
            domain.move(move(B), at(2_000));
            domain.tick(at(31_000), 0.05);

            expect(battle.participant(A)!.state).toBe(ParticipantStateEnum.Left);
        });

        it("move restores the connection", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]],
                timeouts(30, 600),
            );

            disconnect(domain, A, T0);
            domain.move(move(A), at(10_000));
            domain.tick(at(40_000), 0.05);

            const a = battle.participant(A)!;

            expect(a.connected).toBe(true);
            expect(a.isActive()).toBe(true);
        });

        it("join of an active participant restores the connection", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]],
                timeouts(30, 600),
            );

            disconnect(domain, A, T0);

            expect(domain.join(A, at(10_000))).toEqual({accepted: true, events: []});

            domain.tick(at(40_000), 0.05);

            expect(battle.participant(A)!.connected).toBe(true);
            expect(battle.participant(A)!.isActive()).toBe(true);
        });

        it("participant without moves for idleTimeout leaves, the one sending moves stays", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]],
                timeouts(600, 60),
            );

            domain.move(move(B), at(30_000));

            expect(domain.tick(at(59_999), 0.05).map(e => e.type)).not.toContain(BattleEventTypeEnum.ParticipantLeft);

            const events = domain.tick(at(60_000), 0.05);

            expect(events).toContainEqual({type: BattleEventTypeEnum.ParticipantLeft, profileId: A});
            expect(battle.participant(A)!.state).toBe(ParticipantStateEnum.Left);
            expect(battle.participant(B)!.isActive()).toBe(true);
        });

        it("battle finishes when all participants left by timeouts", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]],
                timeouts(30, 60),
            );

            disconnect(domain, A, T0);
            disconnect(domain, B, T0);

            const events = domain.tick(at(30_000), 0.05);

            expect(events.map(e => e.type)).toEqual([
                BattleEventTypeEnum.ParticipantLeft,
                BattleEventTypeEnum.ParticipantLeft,
                BattleEventTypeEnum.BattleFinished,
            ]);
            expect(battle.status.value).toBe(BattleStatusEnum.Finished);
        });

        it("restore treats active participants as disconnected until they send a move", () => {
            const {battle, domain} = startedBattle(
                [[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]],
                timeouts(30, 600),
            );

            domain.restore(at(1_000));
            domain.move(move(B), at(2_000));
            domain.tick(at(31_000), 0.05);

            expect(battle.participant(A)!.state).toBe(ParticipantStateEnum.Left);
            expect(battle.participant(B)!.isActive()).toBe(true);
            expect(battle.participant(B)!.connected).toBe(true);
        });
    });

    describe("pickups", () => {
        it("do not spawn when disabled by config", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1900, 1900)]]);

            domain.tick(at(60_000), 0.01);

            expect(battle.pickups).toHaveLength(0);
        });

        it("spawn by interval up to max count and give a life when collected", () => {
            const cfg = config({
                pickup: {...domainBattleConfig.pickup, spawnInterval: 1, targetStart: 1, targetMin: 1, targetMax: 1, spawnMinDistance: 0},
            });
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1900, 1900)]], operations(cfg));

            domain.tick(at(1000), 0.01);
            domain.tick(at(2000), 0.01);

            expect(battle.pickups).toHaveLength(1);

            const a = battle.participant(A)!;
            const lives = a.lives.value;

            a.position = battle.pickups[0].position;

            const events = domain.tick(at(2010), 0.01);

            expect(events.some(e => e.type === BattleEventTypeEnum.PickupCollected)).toBe(true);
            expect(a.lives.value).toBeGreaterThanOrEqual(lives);
            expect(battle.pickups).toHaveLength(0);
        });
    });
});
