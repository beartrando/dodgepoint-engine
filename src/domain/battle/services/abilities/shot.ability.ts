import BattleEntity from "../../battle.entity";
import ParticipantEntity from "../../entities/participant.entity";
import ShootingService from "../shooting.service";
import AbilityExecutor from "./ability-executor";

/** Дополнительный выстрел по цели. */
export class ShotAbility implements AbilityExecutor {
    constructor(private readonly shooting: ShootingService) {
    }

    execute(battle: BattleEntity, participant: ParticipantEntity, now: Date): boolean {
        const target = participant.targetId ? battle.participant(participant.targetId) : null;

        if (!target || !target.isActive()) {
            return false;
        }

        this.shooting.shoot(battle, participant, target, now);

        return true;
    }
}

export default ShotAbility;
