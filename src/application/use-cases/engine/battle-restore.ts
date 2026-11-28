import BattleEntity from "../../../domain/battle/battle.entity";
import BattleDomain from "../../../domain/battle/battle.domain";
import BattleStatusEnum from "../../../domain/battle/enums/battle-status.enum";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";

/**
 * Подготовка битв, восстановленных из Redis после перезапуска engine:
 * соединения участников неизвестны, поэтому все активные считаются
 * потерявшими связь. Кто на связи, вернётся первым же управляющим пакетом.
 */
export class BattleRestoreUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(now: Date): Promise<number> {
        let restored = 0;

        for (const battle of this.battleStateStore.all()) {
            if (!battle.is(BattleStatusEnum.Started)) {
                continue;
            }

            BattleDomain.of(battle).restore(now);
            await this.battleStateStore.set(battle);
            restored++;
        }

        return restored;
    }
}

export default BattleRestoreUseCase;
