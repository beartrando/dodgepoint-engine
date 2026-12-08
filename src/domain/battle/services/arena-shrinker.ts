import BattleEntity from "../battle.entity";

export type ArenaShrinkConfig = {
    /** Через сколько секунд от начала боя стена начинает двигаться. */
    shrinkDelay: number;
    /** Скорость стены к центру, ед/с; 0 — арена не сужается. */
    shrinkSpeed: number;
    /** Радиус, на котором стена останавливается. */
    minRadius: number;
    /** Скорость стены к радиусу, сдвинутому лутбоксом арены, ед/с (DODGEPOINT-39). */
    bonusSpeed?: number;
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
 *
 * Лутбоксы «арена шире / уже» (DODGEPOINT-39) сдвигают цель на arenaOffset:
 *
 *   target = clamp(radius(t) + arenaOffset, floor, fullRadius)
 *
 * Подобранный сдвиг (arenaPending) ограничивается пределами на момент подбора —
 * у полной арены «шире» ничего не копит. Сдвиг доходит до стены плавно:
 * arenaShownOffset едет к arenaOffset со скоростью bonusSpeed по шагам dt, а
 * сужение по времени — как раньше, функцией времени (переживает паузы и перезапуск).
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

    apply(entity: BattleEntity, now: Date, dt: number = Infinity): void {
        const elapsed = (now.getTime() - entity.createdAt.getTime()) / 1000;
        const full = entity.map.fullRadius;
        const floor = Math.min(this.config.minRadius, full);
        const base = this.radiusAt(full, elapsed);
        const clamp = (r: number) => Math.min(full, Math.max(floor, r));

        if (entity.arenaPending !== 0) {
            entity.arenaOffset = clamp(clamp(base + entity.arenaOffset) + entity.arenaPending) - base;
            entity.arenaPending = 0;
        }

        const step = (this.config.bonusSpeed ?? Infinity) * dt;
        const gap = entity.arenaOffset - entity.arenaShownOffset;
        entity.arenaShownOffset = Math.abs(gap) <= step || !Number.isFinite(step)
            ? entity.arenaOffset
            : entity.arenaShownOffset + Math.sign(gap) * step;

        const current = entity.map.radius;
        const radius = clamp(base + entity.arenaShownOffset);

        if (radius === current) {
            return;
        }

        entity.map = entity.map.withRadius(radius);

        if (radius > current) {
            return;
        }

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
