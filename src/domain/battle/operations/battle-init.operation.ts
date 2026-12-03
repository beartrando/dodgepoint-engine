import BattleEntity from "../battle.entity";
import BattleStatusMatchedRule from "../rules/battle-status-matched.rule";
import BattleMap from "../value-objects/battle-map.vo";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import PickupSpawner from "../services/pickup-spawner";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import {DomainBattleConfig} from "../config/config";

/**
 * Создание мира битвы из MATCHED и немедленный старт: matchmaking присылает
 * битву, когда в ней набралось достаточно участников. Игроки принимаются
 * ожидающими (pending): на поле каждый появляется после своего BattleStart.
 * Планируется появление бонусов.
 */
export class BattleInitOperation {
    constructor(
        private readonly statusMatchedRule: BattleStatusMatchedRule,
        private readonly pickupSpawner: PickupSpawner,
        private readonly config: DomainBattleConfig,
    ) {
    }

    execute(entity: BattleEntity, joined: ProfileId[], now: Date): BattleEvent[] {
        if (!this.statusMatchedRule.calculate(entity)) {
            throw new Error("Cannot init battle: battle is not in MATCHED status");
        }

        entity.map = BattleMap.create(this.config.arena.width, this.config.arena.height);
        entity.participants = [];
        entity.pending = [];
        entity.projectiles = [];
        entity.pickups = [];
        entity.createdAt = now;
        entity.finishedAt = null;

        for (const profileId of joined) {
            entity.admit(profileId, now);
        }

        entity.start();
        this.pickupSpawner.start(entity, now);

        return [{type: BattleEventTypeEnum.BattleStarted}];
    }
}

export default BattleInitOperation;
