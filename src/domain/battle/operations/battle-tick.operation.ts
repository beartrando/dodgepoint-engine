import BattleEntity from "../battle.entity";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import BattleStatusStartedRule from "../rules/battle-status-started.rule";
import ProjectileOutOfMapRule from "../rules/projectile-out-of-map.rule";
import BattleFinishRule from "../rules/battle-finish.rule";
import BonusKindEnum from "../enums/bonus-kind.enum";
import TargetSelector from "../services/target-selector";
import WeaponFirer from "../services/weapon-firer";
import BeamTracker from "../services/beam-tracker";
import CollisionResolver from "../services/collision-resolver";
import PickupSpawner from "../services/pickup-spawner";
import PendingDeparture from "../services/pending-departure";
import ArenaShrinker from "../services/arena-shrinker";
import Magnet from "../services/magnet";
import SwordArena from "../services/sword-arena";
import ParticipantLeftReasonEnum from "../enums/participant-left-reason.enum";

export type BattleTickConfig = {
    maxSpeed: number;
    /** Торможение без ввода, ед/с²: maxSpeed / время остановки; 0 — мгновенно. */
    deceleration: number;
    /** Разгон и смена направления, ед/с²: maxSpeed / время разгона; 0 — мгновенно (TASK-54). */
    acceleration: number;
    invulnerability: number;
    /** Сколько секунд участник может быть без связи, прежде чем выйдет из битвы. */
    disconnectTimeout: number;
    /** Сколько секунд участник может не присылать управляющих пакетов, прежде чем выйдет из битвы. */
    idleTimeout: number;
    /** Сколько секунд принятый игрок может не подключаться (BattleStart), прежде чем выйдет из битвы. */
    startTimeout: number;
    /** Угол между снарядами мультивыстрела, радианы. */
    multishotSpread: number;
};

/**
 * Один шаг симуляции мира на dt секунд в момент now.
 *
 * Порядок:
 *  0. Выход участников, которые без связи дольше disconnectTimeout
 *     или замерли (нет управляющих пакетов) дольше idleTimeout, и принятых
 *     игроков, не подключившихся за startTimeout.
 *  1. Истечение намерений и бонусов.
 *  2. Применение намерений: скорость (с бонусом скорости), правый стик.
 *  3. Сужение арены, перемещение участников с ограничением картой, магниты тянут лутбоксы.
 *  4. Цели — ближайшие противники; стрельба: автоогонь основным оружием по цели
 *     (мультивыстрел — копиями веером) и способности, шкалы которых заполнились
 *     (DODGEPOINT-37) — оружием слота (DODGEPOINT-38).
 *     Боты тренировочной битвы не стреляют (TASK-2).
 *  5. Движение снарядов (самонаводящиеся — к своей цели), удаление истёкших и
 *     вышедших за карту; лучи лазеров — за стрелком, закончившиеся гаснут.
 *  6. Попадания снарядов и лучей (щит поглощает) и подбор лутбоксов.
 *  7. Переназначение целей, адаптация числа лутбоксов к темпу выбываний,
 *     появление лутбоксов, проверка завершения.
 */
export class BattleTickOperation {
    constructor(
        private readonly statusStartedRule: BattleStatusStartedRule,
        private readonly projectileOutOfMapRule: ProjectileOutOfMapRule,
        private readonly finishRule: BattleFinishRule,
        private readonly targetSelector: TargetSelector,
        private readonly firer: WeaponFirer,
        private readonly beamTracker: BeamTracker,
        private readonly collisionResolver: CollisionResolver,
        private readonly pickupSpawner: PickupSpawner,
        private readonly pendingDeparture: PendingDeparture,
        private readonly arenaShrinker: ArenaShrinker,
        private readonly magnet: Magnet,
        private readonly config: BattleTickConfig,
        /** Мечи (TASK-56); нет — мечи не вращаются. */
        private readonly swords?: SwordArena,
    ) {
    }

    execute(entity: BattleEntity, now: Date, dt: number): BattleEvent[] {
        if (!this.statusStartedRule.calculate(entity)) {
            return [];
        }

        // 0. Потерявшие связь и замершие
        const leftEvents: BattleEvent[] = [];

        for (const participant of entity.activeParticipants()) {
            const reason = participant.isDisconnectedFor(now, this.config.disconnectTimeout)
                ? ParticipantLeftReasonEnum.DisconnectTimeout
                : participant.isIdleFor(now, this.config.idleTimeout)
                    ? ParticipantLeftReasonEnum.IdleTimeout
                    : null;

            if (reason) {
                participant.leave(reason);
                leftEvents.push({type: BattleEventTypeEnum.ParticipantLeft, profileId: participant.id, reason});
            }
        }

        for (const pending of [...entity.pending]) {
            if (now.getTime() - pending.admittedAt.getTime() >= this.config.startTimeout * 1000) {
                leftEvents.push(this.pendingDeparture.depart(entity, pending.id, ParticipantLeftReasonEnum.StartTimeout));
            }
        }

        const active = entity.activeParticipants();

        // 1–2. Намерения и бонусы
        for (const participant of active) {
            participant.expireIntent(now);
            participant.expireEffects(now);
            participant.applyIntent(this.config.maxSpeed, dt, this.config.deceleration, now, this.config.acceleration);
        }

        // 3. Сужение арены, перемещение, магниты
        this.arenaShrinker.apply(entity, now, dt);

        for (const participant of active) {
            participant.moveBy(dt, entity.map);
        }

        for (const pickup of entity.pickups) {
            pickup.fly(dt, entity.map);
        }

        this.magnet.apply(entity, now, dt);
        this.swords?.spin(entity, dt);

        // 4. Стрельба
        this.targetSelector.ensureTargets(entity);

        // Мечник не стреляет (TASK-56).
        const shooters = active.filter(p => !entity.holdsFire(p.id) && !p.isSwordsman());

        for (const participant of shooters) {
            const selected = participant.targetId ? entity.participant(participant.targetId) : null;
            const target = selected?.isActive() ? selected : null;

            // Стрелок с направлением правого стика (TASK-57) стреляет и без цели.
            if (!target && !participant.aim.isDirected) {
                continue;
            }

            const autoShots = participant.takeAutoFireShots(now, dt, this.firer.primaryInterval(participant.primary));
            const multishot = participant.effectStrength(BonusKindEnum.Multishot, now, 1);

            for (let i = 0; i < autoShots; i++) {
                this.firer.volley(entity, participant, target, now, participant.primary, multishot, this.config.multishotSpread);
            }
        }

        // 5. Снаряды и лучи
        const locate = (id: Parameters<typeof entity.participant>[0]) => {
            const target = entity.participant(id);

            return target?.isActive() ? target.position : null;
        };

        for (const projectile of [...entity.projectiles]) {
            projectile.advance(dt, locate);

            if (projectile.isExpired(now) || this.projectileOutOfMapRule.calculate(projectile, entity.map)) {
                entity.removeProjectile(projectile.id);
            }
        }

        this.beamTracker.apply(entity, now);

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
