import BattleDomain from "../../../domain/battle/battle.domain";
import BattleLeave from "../../../domain/battle/value-objects/battle-leave.vo";
import BattleEntity from "../../../domain/battle/battle.entity";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";
import BattleResult from "./battle-result";

/** Выход участника из боя. Завершённая или отменённая битва удаляется из состояния. */
export class BattleLeaveUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(battleLeave: BattleLeave, now: Date): Promise<BattleResult | null> {
        const battle = await this.battleStateStore.get(battleLeave.battleId);

        if (!battle) {
            return null;
        }

        const events = BattleDomain.of(battle).leave(battleLeave, now);

        if (battle.isTerminal()) {
            await this.battleStateStore.delete(battle.id);
        } else {
            await this.battleStateStore.set(battle);
        }

        return {battle, events};
    }
}

export default BattleLeaveUseCase;
