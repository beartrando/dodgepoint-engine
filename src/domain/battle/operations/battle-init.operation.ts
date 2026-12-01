import BattleEntity from "../battle.entity";
import BattleStatusMatchedRule from "../rules/battle-status-matched.rule";
import BattleMap from "../value-objects/battle-map.vo";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import ParticipantFactory from "../services/participant-factory";
import TargetSelector from "../services/target-selector";
import PickupSpawner from "../services/pickup-spawner";
import {DomainBattleConfig} from "../config/config";

/**
 * Создание мира битвы из MATCHED и немедленный старт: matchmaking присылает
 * битву, когда в ней набралось достаточно участников, подтверждение не требуется.
 * Участники получают оружие, жизни и неуязвимость spawnInvulnerability,
 * расставляются на карте, назначаются
 * начальные цели, планируется появление бонусов.
 */
export class BattleInitOperation {
    constructor(
        private readonly statusMatchedRule: BattleStatusMatchedRule,
        private readonly participantFactory: ParticipantFactory,
        private readonly targetSelector: TargetSelector,
        private readonly pickupSpawner: PickupSpawner,
        private readonly config: DomainBattleConfig,
    ) {
    }

    execute(entity: BattleEntity, now: Date): BattleEvent[] {
        if (!this.statusMatchedRule.calculate(entity)) {
            throw new Error("Cannot init battle: battle is not in MATCHED status");
        }

        entity.map = BattleMap.create(this.config.arena.width, this.config.arena.height);
        entity.participants = [];
        entity.projectiles = [];
        entity.pickups = [];
        entity.winnerId = null;
        entity.createdAt = now;
        entity.finishedAt = null;

        const invulnerableUntil = new Date(now.getTime() + this.config.participant.spawnInvulnerability * 1000);

        for (const profileId of entity.playerIds.value) {
            const participant = this.participantFactory.create(entity, profileId, invulnerableUntil);

            participant.seen(now);
            entity.addParticipant(participant);
        }

        entity.start();
        this.targetSelector.ensureTargets(entity);
        this.pickupSpawner.start(entity, now);

        return [{type: BattleEventTypeEnum.BattleStarted}];
    }
}

export default BattleInitOperation;
