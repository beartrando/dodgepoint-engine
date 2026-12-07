import BattleEntity from "../battle.entity";

export type ArenaShrinkConfig = {
    /** Через сколько секунд от начала боя стена начинает двигаться. */
    shrinkDelay: number;
    /** Скорость стены к центру, ед/с; 0 — арена не сужается. */
    shrinkSpeed: number;
    /** Радиус, на котором стена останавливается. */
    minRadius: number;
};

/**
 * Сужение арены (DODGEPOINT-34). Радиус стены — функция времени боя
 * (от createdAt — момента старта битвы в engine), поэтому переживает перезапуск
 * engine и не накапливает ошибку по шагам:
 *
 *   radius = max(minRadius, fullRadius − shrinkSpeed · max(0, t − shrinkDelay))
 *
 * Стена сдвинулась — участники за ней переносятся внутрь, бонусы за ней убираются
 * (снаряды за стеной убирает шаг симуляции, как при вылете за карту).
 */
export class ArenaShrinker {
    constructor(private readonly config: ArenaShrinkConfig) {
    }

    /** Радиус стены через elapsed секунд боя при полном радиусе fullRadius. */
    radiusAt(fullRadius: number, elapsed: number): number {
        const floor = Math.min(this.config.minRadius, fullRadius);
        const shrinking = Math.max(0, elapsed - this.config.shrinkDelay);

        return Math.max(floor, fullRadius - this.config.shrinkSpeed * shrinking);
    }

    apply(entity: BattleEntity, now: Date): void {
        const elapsed = (now.getTime() - entity.createdAt.getTime()) / 1000;
        const radius = this.radiusAt(entity.map.fullRadius, elapsed);

        if (radius >= entity.map.radius) {
            return;
        }

        entity.map = entity.map.withRadius(radius);

        for (const participant of entity.activeParticipants()) {
            participant.keepInside(entity.map);
        }

        for (const pickup of [...entity.pickups]) {
            if (!entity.map.contains(pickup.position)) {
                entity.removePickup(pickup.id);
            }
        }
    }
}

export default ArenaShrinker;
