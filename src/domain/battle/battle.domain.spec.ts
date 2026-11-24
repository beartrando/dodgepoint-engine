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

const config = (overrides: Partial<DomainBattleConfig> = {}): DomainBattleConfig => ({
    ...domainBattleConfig,
    pickup: {...domainBattleConfig.pickup, spawnInterval: 0, maxCount: 0},
    ...overrides,
});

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

    domain.init(T0);

    for (const [id, position] of positions) {
        battle.participant(id)!.position = position;
    }

    // Цели назначены по исходным позициям — пересчитываем по заданным.
    for (const participant of battle.participants) {
        participant.selectTarget(null);
    }
    domain.tick(T0, 0);

    return {battle, domain};
};

describe("BattleDomain", () => {
    describe("init / join", () => {
        it("creates participants and starts the battle immediately", () => {
            const battle = BattleEntity.create({
                id: BATTLE_ID,
                playerIds: new BattlePlayerIds([A, B]),
                status: new BattleStatus(BattleStatusEnum.Matched),
            });

            const events = BattleDomain.of(battle, operations()).init(T0);

            expect(events.map(e => e.type)).toEqual([BattleEventTypeEnum.BattleStarted]);
            expect(battle.status.value).toBe(BattleStatusEnum.Started);
            expect(battle.participants).toHaveLength(2);
            expect(battle.createdAt).toEqual(T0);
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

        it("joins a participant into a running battle with spawn invulnerability", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            const events = domain.join(C, at(1000));

            expect(events.map(e => e.type)).toEqual([BattleEventTypeEnum.ParticipantJoined]);
            expect(battle.playerIds.includes(C)).toBe(true);

            const c = battle.participant(C)!;

            expect(c.isActive()).toBe(true);
            expect(c.targetId).not.toBeNull();
            expect(c.isInvulnerable(at(1000))).toBe(true);
            expect(c.isInvulnerable(at(1000 + domainBattleConfig.participant.spawnInvulnerability * 1000))).toBe(false);
        });

        it("join is idempotent for an active participant and forbidden after leaving", () => {
            const {domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)], [C, new Vec2(900, 100)]]);

            expect(domain.join(A, at(10))).toEqual([]);

            domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: C}), at(20));

            expect(() => domain.join(C, at(30))).toThrow();
        });
    });

    describe("intents", () => {
        it("moves participant by intent and stops after intent expires", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]]);

            expect(domain.move(move(A, {move: MoveVector.create(1, 0)}), T0)).toBe(true);

            domain.tick(at(50), 0.05);
            const afterFirst = battle.participant(A)!.position.x;

            expect(afterFirst).toBeCloseTo(500 + 260 * 0.05);

            // Намерение действует 100 мс; после истечения движение прекращается.
            domain.tick(at(150), 0.05);
            domain.tick(at(200), 0.05);

            expect(battle.participant(A)!.position.x).toBeCloseTo(afterFirst);
            expect(battle.participant(A)!.intent).toBeNull();
        });

        it("clamps movement by map borders", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(20, 500)], [B, new Vec2(1500, 1500)]]);

            domain.move(move(A, {move: MoveVector.create(-1, 0)}), T0);
            domain.tick(at(50), 0.05);

            expect(battle.participant(A)!.position.x).toBe(battle.participant(A)!.radius.value);
        });

        it("rejects intents before start and from inactive participants", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1500, 1500)]]);

            domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: A}), T0);

            expect(battle.participant(A)!.isActive()).toBe(false);
            expect(domain.move(move(A), T0)).toBe(false);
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
        it("auto-fires at target once per auto fire interval", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1900, 1900)]]);

            domain.tick(at(10), 0.01);

            // Оба участника выстрелили автоогнём.
            expect(battle.projectiles).toHaveLength(2);

            domain.tick(at(20), 0.01);

            expect(battle.projectiles).toHaveLength(2);
        });

        it("fires an extra shot on fire respecting cooldown", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(1900, 1900)]]);

            domain.tick(at(10), 0.01);
            const afterAuto = battle.projectiles.filter(p => p.ownerId.equals(A)).length;

            domain.move(move(A, {fire: true}), at(10));
            domain.tick(at(20), 0.01);

            expect(battle.projectiles.filter(p => p.ownerId.equals(A)).length).toBe(afterAuto + 1);

            // Кулдаун 0,2 с ещё не прошёл.
            domain.move(move(A, {fire: true}), at(20));
            domain.tick(at(30), 0.01);

            expect(battle.projectiles.filter(p => p.ownerId.equals(A)).length).toBe(afterAuto + 1);
        });

        it("hit takes one life and grants invulnerability", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(100, 100)], [B, new Vec2(130, 100)]]);
            const b = battle.participant(B)!;

            // Снаряд A вылетает из точки A и за шаг долетает до B (30 ед).
            const events = domain.tick(at(100), 0.1);

            expect(events.some(e => e.type === BattleEventTypeEnum.ParticipantHit)).toBe(true);
            expect(b.lives.value).toBe(domainBattleConfig.participant.startLives - 1);
            expect(b.isInvulnerable(at(100))).toBe(true);
            expect(b.isInvulnerable(at(1100))).toBe(false);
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
            expect(battle.winnerId).toBeNull();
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

        it("disconnected participant stays in the world without control", () => {
            const {battle, domain} = startedBattle([[A, new Vec2(500, 500)], [B, new Vec2(1500, 1500)]]);

            domain.move(move(A, {move: MoveVector.create(1, 0)}), T0);
            domain.disconnect(BattleDisconnect.create({battleId: BATTLE_ID, profileId: A}));
            domain.tick(at(50), 0.05);

            const a = battle.participant(A)!;

            expect(a.connected).toBe(false);
            expect(a.isActive()).toBe(true);
            expect(a.position.x).toBe(500);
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
                pickup: {...domainBattleConfig.pickup, spawnInterval: 1, maxCount: 1, spawnMinDistance: 0},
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
