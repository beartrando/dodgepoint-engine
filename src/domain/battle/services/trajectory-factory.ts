import Vec2 from "../../common/value-objects/vec2.vo";
import Trajectory from "../value-objects/trajectory.vo";

/**
 * Траектория выстрела (DODGEPOINT-37): прямая из точки стрелка в направлении на
 * цель, повёрнутом на angle радиан (> 0 — вправо, если смотреть на цель; клиент
 * держит цель вверху экрана, поэтому это «вправо» на экране). Длина отрезка — до
 * цели, дальше снаряд летит по той же прямой.
 */
export class TrajectoryFactory {
    create(from: Vec2, target: Vec2, angle: number): Trajectory {
        let direction = target.sub(from);

        if (direction.isZero()) {
            direction = new Vec2(0, -1);
        }

        const end = from.add(direction.rotate(angle));

        return Trajectory.create(from, Vec2.lerp(from, end, 0.5), end);
    }
}

export default TrajectoryFactory;
