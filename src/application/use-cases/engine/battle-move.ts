import BattleEntity from "../../../domain/battle/battle.entity";
import BattleMove from "../../../domain/battle/value-objects/battle-move.vo";
import BattleDomain from "../../../domain/battle/battle.domain";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";

/**
 * Приём управляющего пакета. Намерение записывается в состояние в памяти;
 * в Redis оно попадёт со следующим шагом симуляции — пакеты идут слишком
 * часто, чтобы сохранять каждый.
 *
 * @returns null — битвы нет; false — пакет отклонён; true — принят.
 */
export class BattleMoveUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(battleMove: BattleMove, now: Date): Promise<boolean | null> {
        const battle = await this.battleStateStore.get(battleMove.battleId);

        if (!battle) {
            return null;
        }

        return BattleDomain.of(battle).move(battleMove, now);
    }
}

export default BattleMoveUseCase;
