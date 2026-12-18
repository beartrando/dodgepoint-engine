import BattleEntity from "./battle.entity";
import BattleMove from "./value-objects/battle-move.vo";
import BattleLeave from "./value-objects/battle-leave.vo";
import BattleDisconnect from "./value-objects/battle-disconnect.vo";
import BattleEvent from "./events/battle-event";
import BattleEventTypeEnum from "./enums/battle-event-type.enum";

import BattleInitOperation from "./operations/battle-init.operation";
import BattleJoinOperation, {BattleJoinOutcome} from "./operations/battle-join.operation";
import BattleAdmitOperation from "./operations/battle-admit.operation";
import BattleMoveOperation from "./operations/battle-move.operation";
import BattleLeaveOperation from "./operations/battle-leave.operation";
import BattleDisconnectOperation from "./operations/battle-disconnect.operation";
import BattleTickOperation from "./operations/battle-tick.operation";

import BattleStatusMatchedRule from "./rules/battle-status-matched.rule";
import BattleStatusStartedRule from "./rules/battle-status-started.rule";
import ParticipantActiveRule from "./rules/participant-active.rule";
import ProjectileHitRule from "./rules/projectile-hit.rule";
import PickupTouchRule from "./rules/pickup-touch.rule";
import ProjectileOutOfMapRule from "./rules/projectile-out-of-map.rule";
import BattleFinishRule from "./rules/battle-finish.rule";

import SpawnPointResolver from "./services/spawn-point-resolver";
import TargetSelector from "./services/target-selector";
import WeaponFirer from "./services/weapon-firer";
import BeamTracker from "./services/beam-tracker";
import CollisionResolver from "./services/collision-resolver";
import PickupSpawner from "./services/pickup-spawner";
import ParticipantFactory from "./services/participant-factory";
import PendingDeparture from "./services/pending-departure";
import ArenaShrinker from "./services/arena-shrinker";
import SwordArena from "./services/sword-arena";
import LootTable from "./services/loot-table";
import Magnet from "./services/magnet";
import TrainingArmory from "./services/training-armory";
import ProfileId from "../profile/value-objects/profile-id.vo";
import RandomSource, {mathRandomSource} from "./services/random-source";

import domainBattleConfig, {DomainBattleConfig} from "./config/config";

/** Набор операций домена битвы, собранный по конфигу. */
export type BattleOperations = {
    init: BattleInitOperation;
    admit: BattleAdmitOperation;
    join: BattleJoinOperation;
    move: BattleMoveOperation;
    leave: BattleLeaveOperation;
    disconnect: BattleDisconnectOperation;
    tick: BattleTickOperation;
};

export const buildBattleOperations = (
    config: DomainBattleConfig,
    spawnPointResolver: SpawnPointResolver = new SpawnPointResolver(mathRandomSource),
    random: RandomSource = mathRandomSource,
): BattleOperations => {
    const statusStartedRule = new BattleStatusStartedRule();
    const finishRule = new BattleFinishRule();
    const targetSelector = new TargetSelector(config.targeting.switchMargin);
    const lootTable = new LootTable(random, config.loot, config.participant.maxLives, config.patterns.kinds, config.swords.health);
    const swordArena = new SwordArena({...config.swords, pickupRadius: config.pickup.radius}, () => lootTable.rollSwordDrop(), random);
    const pickupSpawner = new PickupSpawner(spawnPointResolver, config.pickup, lootTable, random);
    const firer = new WeaponFirer(config.patterns);
    const participantFactory = new ParticipantFactory(spawnPointResolver, config);
    const pendingDeparture = new PendingDeparture(participantFactory);

    return {
        init: new BattleInitOperation(
            new BattleStatusMatchedRule(),
            pickupSpawner,
            config,
        ),
        admit: new BattleAdmitOperation(statusStartedRule),
        join: new BattleJoinOperation(
            statusStartedRule,
            participantFactory,
            targetSelector,
            config.participant.spawnInvulnerability,
            new TrainingArmory({
                distance: config.training.armoryDistance,
                spacing: config.training.armorySpacing,
                perRow: config.training.armoryPerRow,
                radius: config.pickup.radius,
            }),
            config.swords.health,
            config.participant.startWithSwords > 0,
        ),
        move: new BattleMoveOperation(
            statusStartedRule,
            new ParticipantActiveRule(),
            config.intentDuration,
            config.pickWindow,
        ),
        leave: new BattleLeaveOperation(
            targetSelector,
            finishRule,
            pendingDeparture,
        ),
        disconnect: new BattleDisconnectOperation(),
        tick: new BattleTickOperation(
            statusStartedRule,
            new ProjectileOutOfMapRule(),
            finishRule,
            targetSelector,
            firer,
            new BeamTracker(),
            new CollisionResolver(new ProjectileHitRule(), new PickupTouchRule(), lootTable, swordArena),
            pickupSpawner,
            pendingDeparture,
            new ArenaShrinker(config.arena),
            new Magnet(config.loot.magnetSpeed),
            {
                maxSpeed: config.participant.maxSpeed,
                deceleration: config.participant.stopTime > 0
                    ? config.participant.maxSpeed / config.participant.stopTime
                    : 0,
                acceleration: config.participant.startTime > 0
                    ? config.participant.maxSpeed / config.participant.startTime
                    : 0,
                invulnerability: config.participant.invulnerability,
                disconnectTimeout: config.participant.disconnectTimeout,
                idleTimeout: config.participant.idleTimeout,
                startTimeout: config.participant.startTimeout,
                multishotSpread: config.loot.multishotSpread * Math.PI / 180,
            },
            swordArena,
        ),
    };
};

const defaultOperations = buildBattleOperations(domainBattleConfig);

/**
 * Фасад домена битвы: единственная точка изменения агрегата.
 * Время (now) передаётся снаружи — домен сам часы не читает.
 */
export class BattleDomain {
    private constructor(
        private readonly _entity: BattleEntity,
        private readonly operations: BattleOperations,
    ) {
    }

    get entity(): BattleEntity {
        return this._entity;
    }

    static of(entity: BattleEntity, operations: BattleOperations = defaultOperations): BattleDomain {
        return new BattleDomain(entity, operations);
    }

    /** Создать мир и сразу запустить битву; joined — принятые из matchmaking игроки. */
    init(joined: ProfileId[], now: Date): BattleEvent[] {
        return this.operations.init.execute(this.entity, joined, now);
    }

    /** Принять игроков, добранных matchmaking'ом в идущую битву. */
    admit(profileIds: ProfileId[], now: Date): void {
        this.operations.admit.execute(this.entity, profileIds, now);
    }

    /** Игрок подключился (BattleStart): принятый появляется на поле. */
    join(profileId: ProfileId, now: Date): BattleJoinOutcome {
        return this.operations.join.execute(this.entity, profileId, now);
    }

    /** Принять управляющий пакет. false — пакет отклонён. */
    move(move: BattleMove, now: Date): boolean {
        return this.operations.move.execute(this.entity, move, now);
    }

    leave(leave: BattleLeave, now: Date): BattleEvent[] {
        return this.operations.leave.execute(this.entity, leave, now);
    }

    disconnect(disconnect: BattleDisconnect, now: Date): BattleEntity {
        return this.operations.disconnect.execute(this.entity, disconnect, now);
    }

    /**
     * Битва восстановлена после перезапуска engine: о соединениях участников
     * ничего не известно, поэтому все активные считаются потерявшими связь с now.
     * Кто на связи, восстановит её первым же управляющим пакетом; остальные
     * выйдут по disconnectTimeout. Участникам без отметки lastSeenAt (снимок
     * старого формата) отсчёт замирания начинается с now. Ожидающим подключения
     * отсчёт startTimeout начинается заново.
     */
    restore(now: Date): void {
        for (const participant of this.entity.activeParticipants()) {
            participant.lastSeenAt ??= now;
            participant.disconnect(now);
        }

        for (const pending of this.entity.pending) {
            pending.admittedAt = now;
        }
    }

    tick(now: Date, dt: number): BattleEvent[] {
        return this.operations.tick.execute(this.entity, now, dt);
    }

    /**
     * Завершение по команде matchmaking (TASK-32): в битве давно нет людей. Итог —
     * как при обычном завершении: FINISHED. Завершённая битва не меняется.
     */
    close(now: Date): BattleEvent[] {
        if (this.entity.isTerminal()) {
            return [];
        }

        this.entity.finish(now);

        return [{type: BattleEventTypeEnum.BattleFinished}];
    }

    cancel(now: Date): BattleEvent[] {
        if (this.entity.isTerminal()) {
            return [];
        }

        this.entity.cancel(now);

        return [{type: BattleEventTypeEnum.BattleCancelled}];
    }
}

export default BattleDomain;
