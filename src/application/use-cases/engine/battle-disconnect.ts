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

    /**
     * @returns битва и lost — связь потеряна именно сейчас (участник был на связи).
     *   Повторный BattleDisconnect по уже отключённому (TASK-52: streaming шлёт его на
     *   error и close одного сокета, клиент может держать несколько сокетов) — lost = false.
     */
    async execute(disconnect: BattleDisconnect, now: Date): Promise<{ battle: BattleEntity; lost: boolean } | null> {
        const battle = await this.battleStateStore.get(disconnect.battleId);

        if (!battle) {
            return null;
        }

        const lost = battle.participant(disconnect.profileId)?.connected === true;

        BattleDomain.of(battle).disconnect(disconnect, now);

        await this.battleStateStore.set(battle);

        return {battle, lost};
    }
}

export default BattleDisconnectUseCase;
