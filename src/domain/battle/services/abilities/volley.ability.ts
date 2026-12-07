import BattleEntity from "../../battle.entity";
import ParticipantEntity from "../../entities/participant.entity";
import ShootingService from "../shooting.service";
import AbilityExecutor from "./ability-executor";

export type VolleyConfig = {
    /** Снарядов в веере. */
    count: number;
    /** Угол между соседними снарядами, градусы. */
    spread: number;
};

/** Веер снарядов в сторону цели. */
export class VolleyAbility implements AbilityExecutor {
    constructor(
        private readonly shooting: ShootingService,
        private readonly config: VolleyConfig,
    ) {
    }

    execute(battle: BattleEntity, participant: ParticipantEntity, now: Date): boolean {
        const target = participant.targetId ? battle.participant(participant.targetId) : null;

        if (!target || !target.isActive()) {
            return false;
        }

        this.shooting.fan(battle, participant, target, now, this.config.count, this.config.spread * Math.PI / 180);

        return true;
    }
}

export default VolleyAbility;
