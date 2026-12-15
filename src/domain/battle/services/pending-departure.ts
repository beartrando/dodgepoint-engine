import BattleEntity from "../battle.entity";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import ParticipantFactory from "./participant-factory";
import ParticipantLeftReasonEnum from "../enums/participant-left-reason.enum";

/**
 * Принятый игрок так и не подключился (startTimeout) или ушёл до подключения:
 * он перестаёт ждать, место в битве освобождается. matchmaking узнаёт об уходе
 * по снимку в engine.battle_updated, поэтому у игрока без записи участника
 * появляется запись LEFT (на поле его не было).
 */
export class PendingDeparture {
    constructor(
        private readonly participantFactory: ParticipantFactory,
    ) {
    }

    depart(entity: BattleEntity, profileId: ProfileId, reason: ParticipantLeftReasonEnum): BattleEvent {
        entity.removePending(profileId);

        if (!entity.participant(profileId)) {
            const participant = this.participantFactory.create(entity, profileId);

            participant.leave(reason);
            entity.addParticipant(participant);
        }

        return {type: BattleEventTypeEnum.ParticipantLeft, profileId, reason};
    }
}

export default PendingDeparture;
