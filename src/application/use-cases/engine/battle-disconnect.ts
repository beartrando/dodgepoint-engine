import BattleDomain from "../../../domain/battle/battle.domain";
import BattleDisconnect from "../../../domain/battle/value-objects/battle-disconnect.vo";
import BattleEntity from "../../../domain/battle/battle.entity";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";

/**
 * Потеря связи с участником: он остаётся в мире без управления
 * и выходит из битвы, если связь не вернётся за disconnectTimeout.
 */
export class BattleDisconnectUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(disconnect: BattleDisconnect, now: Date): Promise<BattleEntity | null> {
        const battle = await this.battleStateStore.get(disconnect.battleId);

        if (!battle) {
            return null;
        }

        BattleDomain.of(battle).disconnect(disconnect, now);

        await this.battleStateStore.set(battle);

        return battle;
    }
}

export default BattleDisconnectUseCase;
