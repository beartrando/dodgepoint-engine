import BattleEntity from "../battle.entity";
import ProfileId from "../../profile/value-objects/profile-id.vo";

/** Участник есть в битве и находится в состоянии ACTIVE. */
export class ParticipantActiveRule {
    calculate(entity: BattleEntity, profileId: ProfileId): boolean {
        return entity.participant(profileId)?.isActive() ?? false;
    }
}

export default ParticipantActiveRule;
