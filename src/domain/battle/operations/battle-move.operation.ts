import BattleEntity from "../battle.entity";
import BattleMove from "../value-objects/battle-move.vo";
import Intent from "../value-objects/intent.vo";
import BattleStatusStartedRule from "../rules/battle-status-started.rule";
import ParticipantActiveRule from "../rules/participant-active.rule";

/**
 * Приём управляющего пакета: записывает участнику намерение со сроком
 * now + intentDuration. Мир не двигает — это делает только шаг симуляции.
 * Пакеты вне STARTED и от неактивных участников отклоняются (возвращается false).
 * Принятый пакет означает, что участник на связи и не замер; его seq становится
 * номером последнего принятого пакета участника (в снимке — last_intent_seq).
 * Отклонённый пакет номер не меняет.
 */
export class BattleMoveOperation {
    constructor(
        private readonly statusStartedRule: BattleStatusStartedRule,
        private readonly participantActiveRule: ParticipantActiveRule,
        private readonly intentDuration: number,
    ) {
    }

    execute(entity: BattleEntity, move: BattleMove, now: Date): boolean {
        if (!this.statusStartedRule.calculate(entity)) {
            return false;
        }

        if (!this.participantActiveRule.calculate(entity, move.profileId)) {
            return false;
        }

        const participant = entity.participant(move.profileId);

        if (!participant) {
            return false;
        }

        participant.seen(now);
        participant.acceptIntent(Intent.create({
            move: move.move,
            aim: move.aim,
            switchTarget: move.switchTarget,
            fire: move.fire,
            receivedAt: now,
            expiresAt: new Date(now.getTime() + this.intentDuration * 1000),
        }), move.seq);

        return true;
    }
}

export default BattleMoveOperation;
