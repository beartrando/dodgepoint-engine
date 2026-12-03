import BattleEntity from "../battle.entity";

/**
 * Арена бесконечная: освободившиеся места добирает matchmaking.
 * Битва завершается, только когда в ней не осталось ни активных участников,
 * ни принятых, но ещё не подключившихся.
 */
export class BattleFinishRule {
    calculate(entity: BattleEntity): boolean {
        return entity.activeParticipants().length === 0 && entity.pending.length === 0;
    }
}

export default BattleFinishRule;
