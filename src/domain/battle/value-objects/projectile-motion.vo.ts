import Vec2 from "../../common/value-objects/vec2.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";

/**
 * Как летит снаряд (DODGEPOINT-38):
 *  - Straight — прямо с постоянной скоростью;
 *  - Wave — вдоль heading из origin, отклоняясь поперёк синусоидой
 *    (amplitude — размах, wavelength — длина волны вдоль пути, phase — сдвиг);
 *  - Spiral — по спирали Архимеда вокруг origin: радиус растёт со скоростью
 *    radialSpeed, угол — с angularSpeed рад/с от angle;
 *  - Homing — поворачивает к цели targetId не быстрее turnRate рад/с.
 */
export type ProjectileMotion =
    | { kind: "Straight" }
    | { kind: "Wave"; origin: Vec2; heading: Vec2; amplitude: number; wavelength: number; phase: number }
    | { kind: "Spiral"; origin: Vec2; angle: number; radialSpeed: number; angularSpeed: number }
    | { kind: "Homing"; targetId: ProfileId | null; turnRate: number };

export const STRAIGHT: ProjectileMotion = {kind: "Straight"};

export default ProjectileMotion;
