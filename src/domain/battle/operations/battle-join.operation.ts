import BattleEntity from "../battle.entity";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import BattleStatusStartedRule from "../rules/battle-status-started.rule";
import ParticipantFactory from "../services/participant-factory";
import TargetSelector from "../services/target-selector";
import {ValidationError} from "@shared/errors";

/**
 * Добавление участника в идущую битву (добор matchmaking'ом на освободившееся место).
 * Участник входит сразу: появляется на минимальной дистанции от остальных,
 * с начальными жизнями и неуязвимостью spawnInvulnerability.
 * Выбывший или ушедший участник может вернуться — он появляется заново, как новый;
 * вход уже активного только отмечает, что он на связи.
 */
export class BattleJoinOperation {
    constructor(
        private readonly statusStartedRule: BattleStatusStartedRule,
        private readonly participantFactory: ParticipantFactory,
        private readonly targetSelector: TargetSelector,
        private readonly spawnInvulnerability: number,
    ) {
    }

    execute(entity: BattleEntity, profileId: ProfileId, now: Date): BattleEvent[] {
        if (!this.statusStartedRule.calculate(entity)) {
            throw new ValidationError("Cannot join battle: battle is not started");
        }

        const existing = entity.participant(profileId);

        if (existing?.isActive()) {
            existing.seen(now);

            return [];
        }

        const participant = this.participantFactory.create(
            entity,
            profileId,
            new Date(now.getTime() + this.spawnInvulnerability * 1000),
        );

        participant.seen(now);

        if (existing) {
            entity.replaceInactiveParticipant(participant);
        } else {
            entity.addParticipant(participant);
        }

        this.targetSelector.ensureTargets(entity);

        return [{type: BattleEventTypeEnum.ParticipantJoined, profileId}];
    }
}

export default BattleJoinOperation;
