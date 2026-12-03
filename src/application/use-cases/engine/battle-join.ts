import BattleEntity from "../../../domain/battle/battle.entity";
import BattleDomain from "../../../domain/battle/battle.domain";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";
import BattleResult from "./battle-result";

export type BattleJoinResult = BattleResult & {
    accepted: boolean;
};

/**
 * Игрок подключился к битве (BattleStart). null — битвы нет: отказ,
 * клиент повторит подключение позже.
 */
export class BattleJoinUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(battleId: BattleId, profileId: ProfileId, now: Date): Promise<BattleJoinResult | null> {
        const battle = await this.battleStateStore.get(battleId);

        if (!battle) {
            return null;
        }

        const {accepted, events} = BattleDomain.of(battle).join(profileId, now);

        if (events.length) {
            await this.battleStateStore.set(battle);
        }

        return {battle, events, accepted};
    }
}

export default BattleJoinUseCase;
