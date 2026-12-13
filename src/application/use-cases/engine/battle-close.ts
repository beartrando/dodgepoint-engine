import BattleDomain from "../../../domain/battle/battle.domain";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";
import BattleResult from "./battle-result";

/**
 * Завершение битвы по команде matchmaking (matchmaking.battle-close, TASK-32):
 * битва переходит в FINISHED и удаляется из состояния. null — битвы нет
 * (уже завершена или engine её не знает): повтор команды ничего не меняет.
 */
export class BattleCloseUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(battleId: BattleId, now: Date): Promise<BattleResult | null> {
        const battle = await this.battleStateStore.get(battleId);

        if (!battle) {
            return null;
        }

        const events = BattleDomain.of(battle).close(now);

        await this.battleStateStore.delete(battle.id);

        return events.length ? {battle, events} : null;
    }
}

export default BattleCloseUseCase;
