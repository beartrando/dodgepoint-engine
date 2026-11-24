import Vec2 from "../../common/value-objects/vec2.vo";
import Trajectory from "../value-objects/trajectory.vo";

/**
 * Построение траектории выстрела. Точка прицеливания = позиция цели
 * + сдвиг по оси X мира (aimX × maxAimOffset). Контрольная точка лежит
 * на прямой к цели, поэтому снаряд вылетает в сторону цели и по дуге
 * уходит к сдвинутой точке.
 */
export class TrajectoryFactory {
    create(from: Vec2, target: Vec2, aimX: number, maxAimOffset: number): Trajectory {
        return Trajectory.create(
            from,
            Vec2.lerp(from, target, 0.5),
            target.add(new Vec2(aimX * maxAimOffset, 0)),
        );
    }
}

export default TrajectoryFactory;
