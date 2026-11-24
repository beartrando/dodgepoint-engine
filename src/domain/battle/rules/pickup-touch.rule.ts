import ParticipantEntity from "../entities/participant.entity";
import PickupEntity from "../entities/pickup.entity";

/** Активный участник касается бонуса: хитбоксы пересекаются. */
export class PickupTouchRule {
    calculate(participant: ParticipantEntity, pickup: PickupEntity): boolean {
        if (!participant.isActive()) {
            return false;
        }

        const reach = participant.radius.value + pickup.radius.value;

        return participant.position.distanceTo(pickup.position) <= reach;
    }
}

export default PickupTouchRule;
