import BattleEntity from "../../../domain/battle/battle.entity";
import BattleDomain from "../../../domain/battle/battle.domain";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";
import {NotFoundError} from "@shared/errors";
import BattleResult from "./battle-result";

/** Добавление участника в идущую битву (добор на освободившееся место). */
export class BattleJoinUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(battleId: BattleId, profileId: ProfileId, now: Date): Promise<BattleResult> {
        const battle = await this.battleStateStore.get(battleId);

        if (!battle) {
            throw new NotFoundError(`battle ${battleId.value}`);
        }

        const events = BattleDomain.of(battle).join(profileId, now);

        await this.battleStateStore.set(battle);

        return {battle, events};
    }
}

export default BattleJoinUseCase;
