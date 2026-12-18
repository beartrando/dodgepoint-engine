import BattleOperationLogger, {BattleOperation} from "./battle-operation-logger";
import BattleService from "../battle/service";
import BattleMatchedUseCase from "../../application/use-cases/engine/battle-init";
import BattleJoinUseCase from "../../application/use-cases/engine/battle-join";
import BattleLeaveUseCase from "../../application/use-cases/engine/battle-leave";
import BattleDisconnectUseCase from "../../application/use-cases/engine/battle-disconnect";
import BattleTickUseCase from "../../application/use-cases/engine/battle-tick";
import BattleEntity from "../../domain/battle/battle.entity";
import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../domain/battle/value-objects/battle-player-ids.vo";
import BattleStatus from "../../domain/battle/value-objects/battle-status.vo";
import BattleLeave from "../../domain/battle/value-objects/battle-leave.vo";
import BattleDisconnect from "../../domain/battle/value-objects/battle-disconnect.vo";
import ParticipantScore from "../../domain/battle/value-objects/participant-score.vo";
import BattleStatusEnum from "../../domain/battle/enums/battle-status.enum";
import BattleEventTypeEnum from "../../domain/battle/enums/battle-event-type.enum";
import ParticipantLeftReasonEnum from "../../domain/battle/enums/participant-left-reason.enum";
import ParticipantEntity from "../../domain/battle/entities/participant.entity";
import ParticipantStateEnum from "../../domain/battle/enums/participant-state.enum";
import WeaponKindEnum from "../../domain/battle/enums/weapon-kind.enum";
import Vec2 from "../../domain/common/value-objects/vec2.vo";
import Radius from "../../domain/battle/value-objects/radius.vo";
import Lives from "../../domain/battle/value-objects/lives.vo";
import Weapon from "../../domain/battle/value-objects/weapon.vo";
import domainBattleConfig from "../../domain/battle/config/config";
import ProfileId from "../../domain/profile/value-objects/profile-id.vo";
import CachedIdStateStoreInterface from "../state-store/interfaces/cached-id-state-store.interface";

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));

const BATTLE_ID = new BattleId("battle-1");
const A = new ProfileId("a");
const B = new ProfileId("b");
const BOT = new ProfileId("bot");

type Logged = { operation: string; fields: Record<string, unknown>; at: Date };

const operationLogger = () => {
    const logged: Logged[] = [];
    const log = jest.fn(async (operation: string, fields: Record<string, unknown> = {}, at: Date = new Date()) => {
        logged.push({operation, fields, at});
    });

    return {logged, logger: new BattleOperationLogger({log} as any)};
};

class MemoryStateStore implements CachedIdStateStoreInterface<BattleEntity> {
    private readonly battles = new Map<string, BattleEntity>();

    async set(battle: BattleEntity) { this.battles.set(battle.id.value, battle); }
    async get(id: BattleId) { return this.battles.get(id.value) ?? null; }
    async delete(id: BattleId) { this.battles.delete(id.value); }
    async isDeleted() { return false; }
    async clear() { this.battles.clear(); }
    async restore() { return this.all(); }
    all() { return [...this.battles.values()]; }
}

describe("BattleOperationLogger: журнал операций битвы (TASK-20)", () => {
    it("пишет жизненный цикл боя от создания до завершения с итогами", async () => {
        const {logged, logger} = operationLogger();
        const store = new MemoryStateStore();
        const service = new BattleService(
            new BattleMatchedUseCase(store),
            new BattleJoinUseCase(store),
            {} as any,
            new BattleLeaveUseCase(store),
            new BattleDisconnectUseCase(store),
            new BattleTickUseCase(store, 1),
            {} as any,
            {enqueue: jest.fn()} as any,
            {broadcast: jest.fn()} as any,
            {logIn: jest.fn(), logOut: jest.fn()} as any,
            "started", "updated", "terminated", "properties",
            1000, 1000,
            undefined,
            logger,
        );

        const createdAt = new Date();

        await service.matched({battleId: BATTLE_ID, playerIds: [A, B, BOT], botIds: [BOT], createdAt, joined: [A, B, BOT]});
        await service.join(BATTLE_ID, A);
        await service.join(BATTLE_ID, B);
        await service.join(BATTLE_ID, BOT);
        await service.join(BATTLE_ID, new ProfileId("stranger"), true);
        await service.join(new BattleId("missing"), A);
        await service.disconnect(BattleDisconnect.create({battleId: BATTLE_ID, profileId: B}));
        // повтор того же отключения (error и close сокета, второй сокет) — не новое событие (TASK-52)
        await service.disconnect(BattleDisconnect.create({battleId: BATTLE_ID, profileId: B}));
        await service.disconnect(BattleDisconnect.create({battleId: BATTLE_ID, profileId: B}));
        await service.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: A}));
        await service.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: BOT}));

        // Связь с B не вернулась: он выходит по disconnectTimeout, битва пустеет и завершается.
        const later = new Date(Date.now() + 10 * 60_000);

        await service.tick(later, 0.05);

        expect(logged.map(l => [l.operation, l.fields.profile_id])).toEqual([
            [BattleOperation.BattleCreated, null],
            [BattleOperation.BattleStarted, null],
            [BattleOperation.ParticipantJoined, "a"],
            [BattleOperation.ParticipantJoined, "b"],
            [BattleOperation.ParticipantJoined, "bot"],
            [BattleOperation.ParticipantJoinRejected, "stranger"],
            [BattleOperation.ParticipantJoinRejected, "a"],
            [BattleOperation.ParticipantDisconnected, "b"],
            [BattleOperation.ParticipantLeft, "a"],
            [BattleOperation.ParticipantLeft, "bot"],
            [BattleOperation.ParticipantLeft, "b"],
            [BattleOperation.BattleFinished, null],
        ]);

        // У каждой операции — битва и время; битва "missing" — только у отклонённого BattleStart.
        expect(logged.map(l => l.fields.battle_id)).toEqual([...Array(6).fill("battle-1"), "missing", ...Array(5).fill("battle-1")]);
        expect(logged.every(l => l.at instanceof Date)).toBe(true);

        expect(logged[0].fields).toMatchObject({player_ids: ["a", "b", "bot"], bot_ids: ["bot"], joined_ids: ["a", "b", "bot"]});
        expect(logged[4].fields).toMatchObject({is_bot: true});
        // TASK-84: is_bot у отказа — со слов клиента.
        expect(logged[5].fields).toMatchObject({reason: "not_admitted", is_bot: true});
        expect(logged[6].fields).toMatchObject({battle_id: "missing", reason: "battle_not_found", is_bot: false});
        expect(logged[8].fields).toMatchObject({reason: ParticipantLeftReasonEnum.Left, is_bot: false, state: "Left"});
        expect(logged[10].fields).toMatchObject({reason: ParticipantLeftReasonEnum.DisconnectTimeout});

        const finished = logged[11];

        expect(finished.at).toEqual(later);
        // битва создаётся в matched на несколько мс позже createdAt теста
        expect(finished.fields.duration_ms).toBeLessThanOrEqual(later.getTime() - createdAt.getTime());
        expect(finished.fields.duration_ms).toBeGreaterThan(later.getTime() - createdAt.getTime() - 1000);
        expect(finished.fields.standings).toHaveLength(3);
    });

    it("добор в идущую битву пишется как participant_admitted", async () => {
        const {logged, logger} = operationLogger();
        const store = new MemoryStateStore();
        const service = new BattleService(
            new BattleMatchedUseCase(store),
            {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
            {enqueue: jest.fn()} as any,
            {broadcast: jest.fn()} as any,
            {logIn: jest.fn(), logOut: jest.fn()} as any,
            "started", "updated", "terminated", "properties",
            1000, 1000,
            undefined,
            logger,
        );

        await service.matched({battleId: BATTLE_ID, playerIds: [A], botIds: [], createdAt: new Date(), joined: [A]});
        await service.matched({battleId: BATTLE_ID, playerIds: [A, BOT], botIds: [BOT], createdAt: new Date(), joined: [BOT]});

        expect(logged.map(l => l.operation)).toEqual([
            BattleOperation.BattleCreated,
            BattleOperation.BattleStarted,
            BattleOperation.ParticipantAdmitted,
        ]);
        expect(logged[2].fields).toMatchObject({battle_id: "battle-1", profile_id: "bot", is_bot: true});
    });

    describe("события результата", () => {
        const battleWith = (scores: Array<[ProfileId, ParticipantScore]>) => {
            const battle = BattleEntity.create({
                id: BATTLE_ID,
                playerIds: new BattlePlayerIds(scores.map(([id]) => id)),
                botIds: [BOT],
                status: new BattleStatus(BattleStatusEnum.Started),
                createdAt: new Date(1_000),
            });
            for (const [id, score] of scores) {
                battle.participants.push(ParticipantEntity.create({
                    id,
                    state: ParticipantStateEnum.Active,
                    position: new Vec2(10, 10),
                    radius: new Radius(18),
                    lives: new Lives(5),
                    weapon: Weapon.of(WeaponKindEnum.Basic, domainBattleConfig.weapons),
                    score,
                }));
            }

            return battle;
        };

        it("выбывание — с тем, кто выбил, и счётом выбывшего", () => {
            const {logged, logger} = operationLogger();
            const battle = battleWith([[A, new ParticipantScore(2, 4, 1)], [B, ParticipantScore.zero]]);

            logger.events(battle, [{type: BattleEventTypeEnum.ParticipantEliminated, profileId: A, ownerId: B}], new Date(5_000));

            expect(logged).toEqual([{
                operation: BattleOperation.ParticipantEliminated,
                at: new Date(5_000),
                fields: {
                    battle_id: "battle-1",
                    profile_id: "a",
                    owner_id: "b",
                    is_bot: false,
                    state: "Active",
                    eliminations: 1,
                    hits_dealt: 2,
                    hits_taken: 4,
                },
            }]);
        });

        it("завершение — итоги по выбиваниям, затем попаданиям, и лидер", () => {
            const {logged, logger} = operationLogger();
            const battle = battleWith([
                [A, new ParticipantScore(9, 1, 1)],
                [B, new ParticipantScore(3, 0, 2)],
                [BOT, new ParticipantScore(12, 5, 1)],
            ]);

            logger.events(battle, [{type: BattleEventTypeEnum.BattleFinished}], new Date(61_000));

            expect(logged[0].operation).toBe(BattleOperation.BattleFinished);
            expect(logged[0].fields).toMatchObject({battle_id: "battle-1", profile_id: null, duration_ms: 60_000, leader_id: "b"});
            expect((logged[0].fields.standings as Array<{ profile_id: string }>).map(s => s.profile_id)).toEqual(["b", "bot", "a"]);
            expect((logged[0].fields.standings as Array<{ is_bot: boolean }>).map(s => s.is_bot)).toEqual([false, true, false]);
        });

        it("без попаданий и выбиваний лидера нет; отмена пишется как battle_cancelled", () => {
            const {logged, logger} = operationLogger();
            const battle = battleWith([[A, ParticipantScore.zero], [B, ParticipantScore.zero]]);

            logger.events(battle, [{type: BattleEventTypeEnum.BattleCancelled}], new Date(2_000));

            expect(logged[0]).toMatchObject({operation: BattleOperation.BattleCancelled, fields: {leader_id: null}});
        });

        it("единственный участник — лидер и с нулевым счётом", () => {
            const {logged, logger} = operationLogger();

            logger.events(battleWith([[A, ParticipantScore.zero]]), [{type: BattleEventTypeEnum.BattleFinished}], new Date(2_000));

            expect(logged[0].fields.leader_id).toBe(A.value);
        });

        it("попадания и подборы не пишутся", () => {
            const {logged, logger} = operationLogger();
            const battle = battleWith([[A, ParticipantScore.zero], [B, ParticipantScore.zero]]);

            logger.events(battle, [{type: BattleEventTypeEnum.ParticipantHit, profileId: A, ownerId: B, livesLeft: 2}], new Date());

            expect(logged).toEqual([]);
        });
    });
    it("повторные BattleDisconnect одного отключения — одно событие; после возврата связи — снова (TASK-52)", async () => {
        const {logged, logger} = operationLogger();
        const store = new MemoryStateStore();
        const service = new BattleService(
            new BattleMatchedUseCase(store),
            new BattleJoinUseCase(store),
            {} as any,
            new BattleLeaveUseCase(store),
            new BattleDisconnectUseCase(store),
            new BattleTickUseCase(store, 1),
            {} as any,
            {enqueue: jest.fn()} as any,
            {broadcast: jest.fn()} as any,
            {logIn: jest.fn(), logOut: jest.fn()} as any,
            "started", "updated", "terminated", "properties",
            1000, 1000,
            undefined,
            logger,
        );
        const disconnect = () => service.disconnect(BattleDisconnect.create({battleId: BATTLE_ID, profileId: B}));

        await service.matched({battleId: BATTLE_ID, playerIds: [A, B], botIds: [], createdAt: new Date(), joined: [A, B]});
        await service.join(BATTLE_ID, A);
        await service.join(BATTLE_ID, B);

        await Promise.all([disconnect(), disconnect(), disconnect()]);
        await service.join(BATTLE_ID, B); // связь вернулась
        await disconnect();
        await disconnect();

        expect(logged.filter(l => l.operation === BattleOperation.ParticipantDisconnected)).toHaveLength(2);
    });
});
