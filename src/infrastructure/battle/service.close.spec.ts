import BattleService from "./service";
import BattleMatchedUseCase from "../../application/use-cases/engine/battle-init";
import BattleCloseUseCase from "../../application/use-cases/engine/battle-close";
import BattleEntity from "../../domain/battle/battle.entity";
import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../domain/profile/value-objects/profile-id.vo";
import BattleStatusEnum from "../../domain/battle/enums/battle-status.enum";
import CachedIdStateStore from "../state-store/state-stores/cached-id-state-store";
import CacheStore from "../cache/cache-store";
import BattleCacheMapper from "../cache/mappers/battle.cache.mapper";
import * as battleProto from "../../contracts/proto/battle";

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));

/** Redis в памяти: ровно те команды, что использует CacheStore. */
class FakeRedis {
    readonly keys = new Map<string, string>();
    readonly sets = new Map<string, Set<string>>();

    async set(key: string, value: string) { this.keys.set(key, value); return "OK"; }
    async get(key: string) { return this.keys.get(key) ?? null; }
    async mget(keys: string[]) { return keys.map(key => this.keys.get(key) ?? null); }
    async exists(key: string) { return this.keys.has(key) ? 1 : 0; }
    async del(...keys: string[]) { keys.forEach(key => { this.keys.delete(key); this.sets.delete(key); }); return keys.length; }
    async sadd(key: string, member: string) { this.sets.set(key, (this.sets.get(key) ?? new Set()).add(member)); return 1; }
    async srem(key: string, member: string) { this.sets.get(key)?.delete(member); return 1; }
    async smembers(key: string) { return [...(this.sets.get(key) ?? [])]; }
}

/** Хранилище битв engine поверх общего Redis: новый экземпляр — как перезапуск engine. */
const storeOn = (redis: FakeRedis) => {
    const cache = new CacheStore<BattleEntity>("engine:", "engine:index", BattleCacheMapper);
    cache.setClient(redis as any);

    return new CachedIdStateStore<BattleEntity>(cache, 3600);
};

const BATTLE_ID = new BattleId("battle-1");
const BOT_1 = new ProfileId("bot-1");
const BOT_2 = new ProfileId("bot-2");
const HUMAN = new ProfileId("human");

describe("BattleService.close: команда matchmaking.battle-close (TASK-32)", () => {
    let redis: FakeRedis;
    let store: CachedIdStateStore<BattleEntity>;
    let admitRejected: jest.Mock;
    let enqueue: jest.Mock;
    let broadcast: jest.Mock;
    let service: BattleService;

    const published = (topic: string) => enqueue.mock.calls.filter(([t]) => t === topic).map(([, message]) => message);

    /** BattleService поверх хранилища; operations — только отказ приёма. */
    const serviceOn = (battleStore: CachedIdStateStore<BattleEntity>) => new BattleService(
        new BattleMatchedUseCase(battleStore),
        {} as any, {} as any, {} as any, {} as any, {} as any,
        new BattleCloseUseCase(battleStore),
        {enqueue} as any,
        {broadcast} as any,
        {logIn: jest.fn(), logOut: jest.fn()} as any,
        "started", "updated", "terminated", "properties",
        1000, 1000,
        undefined,
        {admitRejected, created: jest.fn(), admitted: jest.fn(), events: jest.fn(), finished: jest.fn()} as any,
    );

    /** Запоздалый добор игрока, поставленный matchmaking в очередь до закрытия. */
    const lateAdmit = (target: BattleService) => target.matched({
        battleId: BATTLE_ID,
        playerIds: [BOT_1, BOT_2, HUMAN],
        botIds: [BOT_1, BOT_2],
        createdAt: new Date(),
        joined: [HUMAN],
    });

    beforeEach(async () => {
        redis = new FakeRedis();
        store = storeOn(redis);
        admitRejected = jest.fn();
        enqueue = jest.fn();
        broadcast = jest.fn();
        service = serviceOn(store);

        await service.matched({
            battleId: BATTLE_ID,
            playerIds: [BOT_1, BOT_2],
            botIds: [BOT_1, BOT_2],
            createdAt: new Date(),
            joined: [BOT_1, BOT_2],
        });
        enqueue.mockClear();
        broadcast.mockClear();
    });

    it("битва завершается (FINISHED) и удаляется; снимок, battle_updated и battle_terminated уходят", async () => {
        expect(store.all().length).toBe(1);

        await service.close(BATTLE_ID);

        expect(store.all().length).toBe(0);
        expect(broadcast).toHaveBeenCalledTimes(1);
        expect(broadcast.mock.calls[0][0].battle.status).toBe(battleProto.BattleStatus.FINISHED);
        expect(published("updated").map(b => b.status)).toEqual([battleProto.BattleStatus.FINISHED]);
        expect(published("terminated")).toEqual([{battleId: BATTLE_ID.value}]);
    });

    it("повтор команды и неизвестная битва ничего не меняют", async () => {
        await service.close(BATTLE_ID);
        enqueue.mockClear();
        broadcast.mockClear();

        await service.close(BATTLE_ID);
        await service.close(new BattleId("unknown"));

        expect(enqueue).not.toHaveBeenCalled();
        expect(broadcast).not.toHaveBeenCalled();
    });

    it("уже завершённая битва из состояния удаляется без повторных публикаций", async () => {
        (await store.get(BATTLE_ID))!.finish(new Date());

        await service.close(BATTLE_ID);

        expect(store.all().length).toBe(0);
        expect(enqueue).not.toHaveBeenCalled();
    });

    it("TASK-35: запоздалый matched после закрытия не воскрешает битву и логируется как отклонённый", async () => {
        await service.close(BATTLE_ID);
        enqueue.mockClear();
        broadcast.mockClear();

        await lateAdmit(service);

        expect(store.all()).toEqual([]);
        expect(await store.get(BATTLE_ID)).toBeNull();
        expect(redis.keys.has(`engine:${BATTLE_ID.value}`)).toBe(false);
        expect(enqueue).not.toHaveBeenCalled();
        expect(broadcast).not.toHaveBeenCalled();
        expect(admitRejected).toHaveBeenCalledWith(BATTLE_ID, [HUMAN], "battle_closed", expect.any(Date));
    });

    it("TASK-35: отметка закрытия переживает перезапуск engine (Redis)", async () => {
        await service.close(BATTLE_ID);

        const restarted = storeOn(redis);
        await restarted.restore();
        enqueue.mockClear();

        await lateAdmit(serviceOn(restarted));

        expect(restarted.all()).toEqual([]);
        expect(enqueue).not.toHaveBeenCalled();
        expect(admitRejected).toHaveBeenCalledTimes(1);
    });

    it("TASK-35: битва, завершившаяся на шаге, тоже не воскресает; новая битва создаётся как раньше", async () => {
        (await store.get(BATTLE_ID))!.finish(new Date());
        await store.delete(BATTLE_ID);

        await lateAdmit(service);
        expect(store.all()).toEqual([]);

        const other = new BattleId("battle-2");
        await service.matched({battleId: other, playerIds: [HUMAN], botIds: [], createdAt: new Date(), joined: [HUMAN]});

        expect(store.all().map(b => b.id.value)).toEqual([other.value]);
        expect(enqueue.mock.calls.filter(([topic]) => topic === "started")).toHaveLength(1);
    });
});
