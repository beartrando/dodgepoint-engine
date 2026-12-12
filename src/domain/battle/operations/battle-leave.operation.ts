import BattleEntity from "../battle.entity";
import BattleLeave from "../value-objects/battle-leave.vo";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import BattleStatusEnum from "../enums/battle-status.enum";
import TargetSelector from "../services/target-selector";
import BattleFinishRule from "../rules/battle-finish.rule";
import PendingDeparture from "../services/pending-departure";
import ParticipantLeftReasonEnum from "../enums/participant-left-reason.enum";

/**
 * Участник выходит из боя.
 *  - До старта битва отменяется.
 *  - В STARTED участник переходит в LEFT, цели пересчитываются; место
 *    освобождается для добора. Ожидающий подключения перестаёт ждать.
 *    Когда в битве никого не осталось, она завершается без победителя.
 *  - В терминальном статусе ничего не происходит.
 */
export class BattleLeaveOperation {
    constructor(
        private readonly targetSelector: TargetSelector,
        private readonly finishRule: BattleFinishRule,
        private readonly pendingDeparture: PendingDeparture,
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

        const events: BattleEvent[] = [];
        const participant = entity.participant(leave.profileId);

        if (entity.isPending(leave.profileId)) {
            events.push(this.pendingDeparture.depart(entity, leave.profileId, ParticipantLeftReasonEnum.Left));
        } else if (participant?.isActive()) {
            participant.leave();
            events.push({
                type: BattleEventTypeEnum.ParticipantLeft,
                profileId: participant.id,
                reason: ParticipantLeftReasonEnum.Left,
            });
        } else {
            return [];
        }

        this.targetSelector.ensureTargets(entity);

        if (this.finishRule.calculate(entity)) {
            entity.finish(now);
            events.push({type: BattleEventTypeEnum.BattleFinished});
        }

        return events;
    }
}

export default BattleLeaveOperation;
