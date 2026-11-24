import BattleEntity from "../../../domain/battle/battle.entity";
import BattleEvent from "../../../domain/battle/events/battle-event";

/** Результат операции над битвой: состояние после операции и доменные события. */
export type BattleResult = {
    battle: BattleEntity;
    events: BattleEvent[];
};

export default BattleResult;
