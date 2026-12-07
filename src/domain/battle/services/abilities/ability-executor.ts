import BattleEntity from "../../battle.entity";
import ParticipantEntity from "../../entities/participant.entity";

/**
 * Исполнитель способности (DODGEPOINT-37): что происходит, когда шкала слота
 * заполнилась. false — сейчас исполнить нельзя (например, нет цели): шкала
 * остаётся полной, способность сработает, как только станет можно.
 */
export interface AbilityExecutor {
    execute(battle: BattleEntity, participant: ParticipantEntity, now: Date): boolean;
}

export default AbilityExecutor;
