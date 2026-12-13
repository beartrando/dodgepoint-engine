import BattleService from "./service";
import BattleMatchedUseCase from "../../application/use-cases/engine/battle-init";
import BattleCloseUseCase from "../../application/use-cases/engine/battle-close";
import BattleEntity from "../../domain/battle/battle.entity";
import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../domain/profile/value-objects/profile-id.vo";
import BattleStatusEnum from "../../domain/battle/enums/battle-status.enum";
import CachedIdStateStoreInterface from "../state-store/interfaces/cached-id-state-store.interface";
import * as battleProto from "../../contracts/proto/battle";

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));

class MemoryStore implements CachedIdStateStoreInterface<BattleEntity> {
    readonly items = new Map<string, BattleEntity>();

    async set(entity: BattleEntity): Promise<void> {
        this.items.set(entity.id.value, entity);
    }

    async get(id: BattleId): Promise<BattleEntity | null> {
        return this.items.get(id.value) ?? null;
    }

    async delete(id: BattleId): Promise<void> {
        this.items.delete(id.value);
    }

    async clear(): Promise<void> {
        this.items.clear();
    }

    async restore(): Promise<BattleEntity[]> {
        return this.all();
    }

    all(): BattleEntity[] {
        return [...this.items.values()];
    }
}

const BATTLE_ID = new BattleId("battle-1");
const BOT_1 = new ProfileId("bot-1");
const BOT_2 = new ProfileId("bot-2");

describe("BattleService.close: команда matchmaking.battle-close (TASK-32)", () => {
    let store: MemoryStore;
    let enqueue: jest.Mock;
    let broadcast: jest.Mock;
    let service: BattleService;

    const published = (topic: string) => enqueue.mock.calls.filter(([t]) => t === topic).map(([, message]) => message);

    beforeEach(async () => {
        store = new MemoryStore();
        enqueue = jest.fn();
        broadcast = jest.fn();
        service = new BattleService(
            new BattleMatchedUseCase(store),
            {} as any, {} as any, {} as any, {} as any, {} as any,
            new BattleCloseUseCase(store),
            {enqueue} as any,
            {broadcast} as any,
            {logIn: jest.fn(), logOut: jest.fn()} as any,
            "started", "updated", "terminated", "properties",
            1000, 1000,
        );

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
        expect(store.items.size).toBe(1);

        await service.close(BATTLE_ID);

        expect(store.items.size).toBe(0);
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
        store.items.get(BATTLE_ID.value)!.finish(new Date());

        await service.close(BATTLE_ID);

        expect(store.items.size).toBe(0);
        expect(enqueue).not.toHaveBeenCalled();
    });
});
