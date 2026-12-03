import BattleEntity from "../battle.entity";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import BattleStatusStartedRule from "../rules/battle-status-started.rule";
import {ValidationError} from "@shared/errors";

/**
 * Добор: matchmaking посадил игроков в идущую битву (matchmaking.matched).
 * Игроки принимаются ожидающими и появляются на поле после своего BattleStart.
 * Уже активный участник не трогается; повторно принятый ожидающий получает
 * новый отсчёт startTimeout. Выбывший или ушедший может вернуться.
 */
export class BattleAdmitOperation {
    constructor(
        private readonly statusStartedRule: BattleStatusStartedRule,
    ) {
    }

    execute(entity: BattleEntity, profileIds: ProfileId[], now: Date): void {
        if (!this.statusStartedRule.calculate(entity)) {
            throw new ValidationError("Cannot admit to battle: battle is not started");
        }

        for (const profileId of profileIds) {
            if (entity.participant(profileId)?.isActive()) {
                continue;
            }

            entity.admit(profileId, now);
        }
    }
}

export default BattleAdmitOperation;
