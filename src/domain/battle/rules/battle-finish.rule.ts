import BattleEntity from "../battle.entity";

/**
 * Арена бесконечная: освободившиеся места добирает matchmaking.
 * Битва завершается, только когда в ней не осталось активных участников.
 */
export class BattleFinishRule {
    calculate(entity: BattleEntity): boolean {
        return entity.activeParticipants().length === 0;
    }
}

export default BattleFinishRule;
