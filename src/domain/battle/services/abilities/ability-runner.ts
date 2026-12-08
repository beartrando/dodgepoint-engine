import BattleEntity from "../../battle.entity";
import ParticipantEntity from "../../entities/participant.entity";
import AbilityKindEnum from "../../enums/ability-kind.enum";
import {ChargeRates} from "../../value-objects/ability.vo";
import AbilityExecutor from "./ability-executor";

/**
 * Шкалы способностей за шаг (DODGEPOINT-37): заряжает слоты участника и
 * исполняет способности, шкалы которых заполнились. Исполненная — шкала в 0;
 * не исполнилась (нет цели) — остаётся полной до следующего шага.
 */
export class AbilityRunner {
    constructor(
        private readonly executors: Record<AbilityKindEnum, AbilityExecutor>,
        private readonly rates: ChargeRates,
    ) {
    }

    run(battle: BattleEntity, participant: ParticipantEntity, now: Date, dt: number): void {
        for (const slot of participant.chargeAbilities(dt, this.rates, now)) {
            const ability = participant.ability(slot);
            const executor = ability ? this.executors[ability.kind] : undefined;

            if (ability && executor?.execute(battle, participant, ability, now)) {
                participant.abilityFired(slot, now);
            }
        }
    }
}

export default AbilityRunner;
