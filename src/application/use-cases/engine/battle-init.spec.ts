import BattleMatchedUseCase, {BattleMatched} from "./battle-init";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import BattleLeave from "../../../domain/battle/value-objects/battle-leave.vo";
import BattleDomain from "../../../domain/battle/battle.domain";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import CachedIdStateStoreInterface from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";
import BattleProtoMapper from "../../../infrastructure/grpc/mappers/battle.proto.mapper";

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));

const BATTLE_ID = new BattleId("battle-1");
const HUMAN = new ProfileId("human");
const BOT_1 = new ProfileId("bot-1");
const BOT_2 = new ProfileId("bot-2");
const T0 = new Date("2026-01-01T00:00:00.000Z");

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

    async isDeleted(): Promise<boolean> {
        return false;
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

const matched = (props: Partial<BattleMatched>): BattleMatched => ({
    battleId: BATTLE_ID,
    playerIds: [],
    botIds: [],
    createdAt: T0,
    joined: [],
    ...props,
});

const ids = (list: ProfileId[]) => list.map(id => id.value);

describe("BattleMatchedUseCase: боты и активные участники", () => {
    let store: MemoryStore;
    let useCase: BattleMatchedUseCase;

    beforeEach(() => {
        store = new MemoryStore();
        useCase = new BattleMatchedUseCase(store);
    });

    it("старт: боты берутся из matched, принятые сразу в activePlayerIds", async () => {
        const {battle} = await useCase.execute(matched({
            playerIds: [HUMAN, BOT_1],
            botIds: [BOT_1],
            joined: [HUMAN, BOT_1],
        }), T0);

        expect(ids(battle.botIds)).toEqual(["bot-1"]);
        expect(ids(battle.activePlayerIds())).toEqual(["human", "bot-1"]);

        const properties = BattleProtoMapper.toProperties(battle);

        expect(properties.botIds).toEqual(["bot-1"]);
        expect(properties.activePlayerIds).toEqual(["human", "bot-1"]);
        expect(properties.playerIds).toEqual(["human", "bot-1"]);
    });

    it("добор: боты объединяются, повторы не дублируются", async () => {
        await useCase.execute(matched({playerIds: [HUMAN, BOT_1], botIds: [BOT_1], joined: [HUMAN, BOT_1]}), T0);

        const {battle} = await useCase.execute(matched({
            playerIds: [HUMAN, BOT_1, BOT_2],
            botIds: [BOT_1, BOT_2],
            joined: [BOT_2],
        }), T0);

        expect(ids(battle.botIds)).toEqual(["bot-1", "bot-2"]);
        expect(ids(battle.activePlayerIds())).toEqual(["human", "bot-1", "bot-2"]);
    });

    it("сообщение добора раньше старта: боты из него не теряются при последующем старте", async () => {
        await useCase.execute(matched({playerIds: [HUMAN, BOT_1, BOT_2], botIds: [BOT_1, BOT_2], joined: [BOT_2]}), T0);
        const {battle} = await useCase.execute(matched({playerIds: [HUMAN, BOT_1], botIds: [BOT_1], joined: [HUMAN, BOT_1]}), T0);

        expect(ids(battle.botIds)).toEqual(["bot-1", "bot-2"]);
    });

    it("activePlayerIds: подключившиеся и ждущие подключения, без вышедших", async () => {
        const {battle} = await useCase.execute(matched({playerIds: [HUMAN, BOT_1], botIds: [BOT_1], joined: [HUMAN, BOT_1]}), T0);
        const domain = BattleDomain.of(battle);

        domain.join(HUMAN, T0);
        expect(ids(battle.activePlayerIds())).toEqual(["human", "bot-1"]);

        domain.join(BOT_1, T0);
        domain.leave(BattleLeave.create({battleId: BATTLE_ID, profileId: HUMAN}), T0);

        expect(ids(battle.activePlayerIds())).toEqual(["bot-1"]);
        expect(ids(battle.playerIds.value)).toEqual(["human", "bot-1"]);

        // Вышедший принят заново — снова активен, пока подключается.
        await useCase.execute(matched({playerIds: [HUMAN, BOT_1], botIds: [BOT_1], joined: [HUMAN]}), T0);

        expect(ids(battle.activePlayerIds())).toEqual(["bot-1", "human"]);
    });
});

describe("повтор matchmaking.matched после восстановления consumer (TASK-18)", () => {
    const message = (joined: ProfileId[]): BattleMatched => ({
        battleId: BATTLE_ID,
        playerIds: [HUMAN, BOT_1],
        botIds: [BOT_1],
        createdAt: T0,
        joined,
    });

    it("то же сообщение дважды — битва одна, подключившийся игрок не тронут", async () => {
        const store = new MemoryStore();
        const useCase = new BattleMatchedUseCase(store);

        const first = await useCase.execute(message([HUMAN, BOT_1]), T0);
        BattleDomain.of(first.battle).join(HUMAN, T0);
        const before = first.battle.participant(HUMAN);

        const second = await useCase.execute(message([HUMAN, BOT_1]), new Date(T0.getTime() + 5000));

        expect(first.created).toBe(true);
        expect(second.created).toBe(false);
        expect(store.all()).toHaveLength(1);
        expect(second.battle.participant(HUMAN)).toBe(before);
        expect(second.battle.isPending(HUMAN)).toBe(false);
        expect(second.battle.pending.map(p => p.id.value)).toEqual(["bot-1"]);
    });
});
