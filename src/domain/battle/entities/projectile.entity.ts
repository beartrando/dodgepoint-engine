import ProjectileId from "../value-objects/projectile-id.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import WeaponKindEnum from "../enums/weapon-kind.enum";
import Trajectory from "../value-objects/trajectory.vo";
import Radius from "../value-objects/radius.vo";
import Vec2 from "../../common/value-objects/vec2.vo";

export type ProjectileEntityProps = {
    id: ProjectileId;
    ownerId: ProfileId;
    weaponKind: WeaponKindEnum;
    trajectory: Trajectory;
    speed: number;
    acceleration?: number;
    radius: Radius;
    spawnedAt: Date;
    lifetime: number;
    travelled?: number;
    previousTravelled?: number;
};

/**
 * Летящий снаряд. Создаётся оружием в момент выстрела и дальше движется
 * по своей траектории независимо от стрелка.
 */
export class ProjectileEntity {
    constructor(
        readonly id: ProjectileId,
        readonly ownerId: ProfileId,
        readonly weaponKind: WeaponKindEnum,
        readonly trajectory: Trajectory,
        public speed: number,
        readonly acceleration: number,
        readonly radius: Radius,
        readonly spawnedAt: Date,
        readonly lifetime: number,
        public travelled: number,
        /** Пройденная дистанция до последнего шага: начало отрезка, пройденного за шаг. */
        public previousTravelled: number,
    ) {
        if (speed < 0) {
            throw new Error("Projectile speed must be non-negative");
        }
    }

    static create(props: ProjectileEntityProps): ProjectileEntity {
        return new ProjectileEntity(
            props.id,
            props.ownerId,
            props.weaponKind,
            props.trajectory,
            props.speed,
            props.acceleration ?? 0,
            props.radius,
            props.spawnedAt,
            props.lifetime,
            props.travelled ?? 0,
            props.previousTravelled ?? props.travelled ?? 0,
        );
    }

    /** Продвинуться на шаг: скорость меняется на acceleration × dt, но не уходит ниже нуля. */
    advance(dt: number): void {
        this.previousTravelled = this.travelled;
        this.speed = Math.max(0, this.speed + this.acceleration * dt);
        this.travelled += this.speed * dt;
    }

    position(): Vec2 {
        return this.trajectory.pointAt(this.travelled);
    }

    /**
     * Отрезок, пройденный за последний шаг. По нему проверяются попадания,
     * чтобы быстрый снаряд не «проскакивал» цель между шагами.
     */
    lastStep(): [Vec2, Vec2] {
        return [this.trajectory.pointAt(this.previousTravelled), this.position()];
    }

    /** Вектор движения, ед/с. */
    velocity(): Vec2 {
        return this.trajectory.tangentAt(this.travelled).scale(this.speed);
    }

    isExpired(now: Date): boolean {
        return now.getTime() - this.spawnedAt.getTime() >= this.lifetime * 1000;
    }
}

export default ProjectileEntity;
