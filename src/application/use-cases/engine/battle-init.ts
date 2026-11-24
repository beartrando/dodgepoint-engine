import BattleEntity from "../../../domain/battle/battle.entity";
import BattleDomain from "../../../domain/battle/battle.domain";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";
import logger from "@shared/logger";
import BattleResult from "./battle-result";

/**
 * Создание и немедленный старт битвы по результату matchmaking.
 * Повторное создание возвращает существующую битву без событий.
 */
export class BattleCreateUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(battle: BattleEntity, now: Date): Promise<BattleResult> {
        const existing = await this.battleStateStore.get(battle.id);

        if (existing) {
            logger.warn(`battle ${battle.id.value} already exists`);
            return {battle: existing, events: []};
        }

        const events = BattleDomain.of(battle).init(now);

        await this.battleStateStore.set(battle);

        return {battle, events};
    }
}

export default BattleCreateUseCase;
