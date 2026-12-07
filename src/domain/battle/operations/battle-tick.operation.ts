import BattleEntity from "../battle.entity";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import BattleStatusStartedRule from "../rules/battle-status-started.rule";
import ProjectileOutOfMapRule from "../rules/projectile-out-of-map.rule";
import BattleFinishRule from "../rules/battle-finish.rule";
import TargetSwitchEnum from "../enums/target-switch.enum";
import TargetSelector from "../services/target-selector";
import ShootingService from "../services/shooting.service";
import CollisionResolver from "../services/collision-resolver";
import PickupSpawner from "../services/pickup-spawner";
import PendingDeparture from "../services/pending-departure";
import ArenaShrinker from "../services/arena-shrinker";

export type BattleTickConfig = {
    maxSpeed: number;
    /** Торможение без ввода, ед/с²: maxSpeed / время остановки; 0 — мгновенно. */
    deceleration: number;
    invulnerability: number;
    /** Сколько секунд участник может быть без связи, прежде чем выйдет из битвы. */
    disconnectTimeout: number;
    /** Сколько секунд участник может не присылать управляющих пакетов, прежде чем выйдет из битвы. */
    idleTimeout: number;
    /** Сколько секунд принятый игрок может не подключаться (BattleStart), прежде чем выйдет из битвы. */
    startTimeout: number;
};

/**
 * Один шаг симуляции мира на dt секунд в момент now.
 *
 * Порядок:
 *  0. Выход участников, которые без связи дольше disconnectTimeout
 *     или замерли (нет управляющих пакетов) дольше idleTimeout, и принятых
 *     игроков, не подключившихся за startTimeout.
 *  1. Истечение намерений.
 *  2. Применение намерений: скорость, прицел, смена цели.
 *  3. Сужение арены, перемещение участников с ограничением картой.
 *  4. Стрельба: автоогонь по цели и дополнительный выстрел по fire.
 *  5. Движение снарядов, удаление истёкших и вышедших за карту.
 *  6. Попадания и подбор бонусов.
 *  7. Переназначение целей, адаптация числа бонусов к темпу выбываний,
 *     появление бонусов, проверка завершения.
 */
export class BattleTickOperation {
    constructor(
        private readonly statusStartedRule: BattleStatusStartedRule,
        private readonly projectileOutOfMapRule: ProjectileOutOfMapRule,
        private readonly finishRule: BattleFinishRule,
        private readonly targetSelector: TargetSelector,
        private readonly shootingService: ShootingService,
        private readonly collisionResolver: CollisionResolver,
        private readonly pickupSpawner: PickupSpawner,
        private readonly pendingDeparture: PendingDeparture,
        private readonly arenaShrinker: ArenaShrinker,
        private readonly config: BattleTickConfig,
    ) {
    }

    execute(entity: BattleEntity, now: Date, dt: number): BattleEvent[] {
        if (!this.statusStartedRule.calculate(entity)) {
            return [];
        }

        // 0. Потерявшие связь и замершие
        const leftEvents: BattleEvent[] = [];

        for (const participant of entity.activeParticipants()) {
            if (
                participant.isDisconnectedFor(now, this.config.disconnectTimeout)
                || participant.isIdleFor(now, this.config.idleTimeout)
            ) {
                participant.leave();
                leftEvents.push({type: BattleEventTypeEnum.ParticipantLeft, profileId: participant.id});
            }
        }

        for (const pending of [...entity.pending]) {
            if (now.getTime() - pending.admittedAt.getTime() >= this.config.startTimeout * 1000) {
                leftEvents.push(this.pendingDeparture.depart(entity, pending.id));
            }
        }

        const active = entity.activeParticipants();
        const fireRequests = new Set<string>();

        // 1–2. Намерения
        for (const participant of active) {
            participant.expireIntent(now);

            const actions = participant.applyIntent(this.config.maxSpeed, dt, this.config.deceleration);

            if (actions.switchTarget !== TargetSwitchEnum.None) {
                participant.selectTarget(
                    this.targetSelector.switch(entity, participant, actions.switchTarget),
                );
            }

            if (actions.fire) {
                fireRequests.add(participant.id.value);
            }
        }

        // 3. Сужение арены и перемещение
        this.arenaShrinker.apply(entity, now);

        for (const participant of active) {
            participant.moveBy(dt, entity.map);
        }

        // 4. Стрельба
        this.targetSelector.ensureTargets(entity);

        for (const participant of active) {
            const target = participant.targetId ? entity.participant(participant.targetId) : null;

            if (!target || !target.isActive()) {
                continue;
            }

            const autoShots = participant.takeAutoFireShots(now, dt);

            for (let i = 0; i < autoShots; i++) {
                this.shootingService.shoot(entity, participant, target, now);
            }

            if (fireRequests.has(participant.id.value) && participant.canFire(now)) {
                this.shootingService.shoot(entity, participant, target, now);
                participant.markFired(now);
            }
        }

        // 5. Снаряды
        for (const projectile of [...entity.projectiles]) {
            projectile.advance(dt);

            if (projectile.isExpired(now) || this.projectileOutOfMapRule.calculate(projectile, entity.map)) {
                entity.removeProjectile(projectile.id);
            }
        }

        // 6. Столкновения
        const events: BattleEvent[] = [
            ...leftEvents,
            ...this.collisionResolver.resolve(entity, now, this.config.invulnerability),
        ];

        // 7. Цели, бонусы, завершение
        this.targetSelector.ensureTargets(entity);
        const eliminations = events.filter(e => e.type === BattleEventTypeEnum.ParticipantEliminated).length;

        this.pickupSpawner.adapt(entity, now, dt, eliminations);
        this.pickupSpawner.spawnDue(entity, now);

        if (this.finishRule.calculate(entity)) {
            entity.finish(now);
            events.push({type: BattleEventTypeEnum.BattleFinished});
        }

        return events;
    }
}

export default BattleTickOperation;
