import BattleCacheMapper from "./battle.cache.mapper";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../../domain/battle/value-objects/battle-player-ids.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";

describe("BattleCacheMapper: боты", () => {
    const battle = () => BattleEntity.create({
        id: new BattleId("battle-1"),
        playerIds: new BattlePlayerIds([new ProfileId("human"), new ProfileId("bot-1")]),
        botIds: [new ProfileId("bot-1")],
    });

    it("botIds переживают сохранение в Redis и восстановление", () => {
        const restored = BattleCacheMapper.toDomain(BattleCacheMapper.toPersistence(battle()));

        expect(restored.botIds.map(id => id.value)).toEqual(["bot-1"]);
    });

    it("снимок старого формата без botIds восстанавливается с пустым списком", () => {
        const {botIds, ...old} = BattleCacheMapper.toPersistence(battle());

        expect(BattleCacheMapper.toDomain(old).botIds).toEqual([]);
    });
});
