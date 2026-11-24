import BattleEntity from "../battle.entity";
import BattleLeave from "../value-objects/battle-leave.vo";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import BattleStatusEnum from "../enums/battle-status.enum";
import TargetSelector from "../services/target-selector";
import BattleFinishRule from "../rules/battle-finish.rule";

/**
 * Участник выходит из боя.
 *  - До старта битва отменяется.
 *  - В STARTED участник переходит в LEFT, цели пересчитываются; место
 *    освобождается для добора. Когда активных участников не осталось,
 *    битва завершается без победителя.
 *  - В терминальном статусе ничего не происходит.
 */
export class BattleLeaveOperation {
    constructor(
        private readonly targetSelector: TargetSelector,
        private readonly finishRule: BattleFinishRule,
    ) {
    }

    execute(entity: BattleEntity, leave: BattleLeave, now: Date): BattleEvent[] {
        if (entity.isTerminal()) {
            return [];
        }

        if (!entity.is(BattleStatusEnum.Started)) {
            entity.cancel(now);

            return [{type: BattleEventTypeEnum.BattleCancelled}];
        }

        const participant = entity.participant(leave.profileId);

        if (!participant || !participant.isActive()) {
            return [];
        }

        participant.leave();

        const events: BattleEvent[] = [
            {type: BattleEventTypeEnum.ParticipantLeft, profileId: participant.id},
        ];

        this.targetSelector.ensureTargets(entity);

        if (this.finishRule.calculate(entity)) {
            entity.finish(now);
            events.push({type: BattleEventTypeEnum.BattleFinished, winnerId: null});
        }

        return events;
    }
}

export default BattleLeaveOperation;
