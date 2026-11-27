import Vec2 from "../../common/value-objects/vec2.vo";
import Trajectory from "../value-objects/trajectory.vo";

/**
 * Построение траектории выстрела. Точка прицеливания = позиция цели
 * + боковой сдвиг aimX × maxAimOffset перпендикулярно линии «стрелок → цель»
 * (aimX > 0 — вправо, если смотреть на цель). Клиент держит цель вверху экрана,
 * поэтому ползунок прицела совпадает с «влево/вправо» на экране.
 * Контрольная точка лежит на прямой к цели, поэтому снаряд вылетает в сторону
 * цели и по дуге уходит к сдвинутой точке.
 */
export class TrajectoryFactory {
    create(from: Vec2, target: Vec2, aimX: number, maxAimOffset: number): Trajectory {
        return Trajectory.create(
            from,
            Vec2.lerp(from, target, 0.5),
            target.add(TrajectoryFactory.right(from, target).scale(aimX * maxAimOffset)),
        );
    }

    /** Единичный вектор «вправо» для взгляда из from на target; при совпадении точек — ось X мира. */
    private static right(from: Vec2, target: Vec2): Vec2 {
        const dir = target.sub(from).normalize();

        if (dir.isZero()) {
            return new Vec2(1, 0);
        }

        // Ось Y направлена вниз: поворот (x, y) → (−y, x) — по часовой стрелке на экране.
        return new Vec2(-dir.y, dir.x);
    }
}

export default TrajectoryFactory;
