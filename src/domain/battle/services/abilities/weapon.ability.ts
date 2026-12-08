import BattleEntity from "../../battle.entity";
import ParticipantEntity from "../../entities/participant.entity";
import Ability from "../../value-objects/ability.vo";
import WeaponFirer from "../weapon-firer";
import AbilityExecutor from "./ability-executor";

/** Выстрел оружием слота по цели (DODGEPOINT-38). */
export class WeaponAbility implements AbilityExecutor {
    constructor(private readonly firer: WeaponFirer) {
    }

    execute(battle: BattleEntity, participant: ParticipantEntity, ability: Ability, now: Date): boolean {
        const target = participant.targetId ? battle.participant(participant.targetId) : null;

        if (!target || !target.isActive()) {
            return false;
        }

        this.firer.fire(battle, participant, target, now, ability.weapon);

        return true;
    }
}

export default WeaponAbility;
