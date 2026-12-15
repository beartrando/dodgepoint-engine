import ProjectileId from "../value-objects/projectile-id.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import WeaponKindEnum from "../enums/weapon-kind.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import Radius from "../value-objects/radius.vo";
import Vec2 from "../../common/value-objects/vec2.vo";
import ProjectileMotion, {STRAIGHT} from "../value-objects/projectile-motion.vo";

export type ProjectileEntityProps = {
    id: ProjectileId;
    ownerId: ProfileId;
    weaponKind: WeaponKindEnum;
    pattern?: WeaponPatternEnum;
    position: Vec2;
    /** Начальное направление (длина неважна) или скорость. */
    velocity: Vec2;
    speed: number;
    radius: Radius;
    spawnedAt: Date;
    lifetime: number;
    motion?: ProjectileMotion;
    previousPosition?: Vec2;
    /** Сколько секунд снаряд уже летит. */
    age?: number;
    /** Урон (TASK-56): 1 + сила стрелка; после пробития меча — остаток. */
    damage?: number;
};

/** Где цель самонаводящегося снаряда сейчас; нет цели — null. */
export type TargetLocator = (id: ProfileId) => Vec2 | null;

/**
 * Летящий снаряд. Создаётся оружием в момент выстрела и дальше движется
 * сам (ProjectileMotion), независимо от стрелка. Попадания проверяются по
 * отрезку, пройденному за шаг, чтобы быстрый снаряд не «проскакивал» цель.
 */
export class ProjectileEntity {
    private constructor(
        readonly id: ProjectileId,
        readonly ownerId: ProfileId,
        readonly weaponKind: WeaponKindEnum,
        readonly pattern: WeaponPatternEnum,
        private _position: Vec2,
        private _velocity: Vec2,
        readonly speed: number,
        readonly radius: Radius,
        readonly spawnedAt: Date,
        readonly lifetime: number,
        readonly motion: ProjectileMotion,
        private _previousPosition: Vec2,
        public age: number,
        public damage: number = 1,
    ) {
        if (speed < 0) {
            throw new Error("Projectile speed must be non-negative");
        }
    }

    static create(props: ProjectileEntityProps): ProjectileEntity {
        const direction = props.velocity.isZero() ? new Vec2(0, -1) : props.velocity.normalize();

        return new ProjectileEntity(
            props.id,
            props.ownerId,
            props.weaponKind,
            props.pattern ?? WeaponPatternEnum.Single,
            props.position,
            direction.scale(props.speed),
            props.speed,
            props.radius,
            props.spawnedAt,
            props.lifetime,
            props.motion ?? STRAIGHT,
            props.previousPosition ?? props.position,
            props.age ?? 0,
            props.damage ?? 1,
        );
    }

    position(): Vec2 {
        return this._position;
    }

    /** Вектор движения, ед/с. */
    velocity(): Vec2 {
        return this._velocity;
    }

    /** Отрезок, пройденный за последний шаг. */
    lastStep(): [Vec2, Vec2] {
        return [this._previousPosition, this._position];
    }

    /** Продвинуться на шаг dt. Самонаводящемуся нужна позиция цели (locate). */
    advance(dt: number, locate: TargetLocator = () => null): void {
        this._previousPosition = this._position;
        this.age += dt;

        const motion = this.motion;

        switch (motion.kind) {
            case "Wave": {
                const along = this.speed * this.age;
                const k = motion.wavelength > 0 ? 2 * Math.PI / motion.wavelength : 0;
                const side = new Vec2(-motion.heading.y, motion.heading.x);
                const offset = motion.amplitude * Math.sin(k * along + motion.phase);
                const lateral = motion.amplitude * k * this.speed * Math.cos(k * along + motion.phase);

                this._position = motion.origin.add(motion.heading.scale(along)).add(side.scale(offset));
                this._velocity = motion.heading.scale(this.speed).add(side.scale(lateral));
                break;
            }
            case "Spiral": {
                const r = motion.radialSpeed * this.age;
                const angle = motion.angle + motion.angularSpeed * this.age;
                const radial = new Vec2(Math.cos(angle), Math.sin(angle));
                const tangent = new Vec2(-radial.y, radial.x);

                this._position = motion.origin.add(radial.scale(r));
                this._velocity = radial.scale(motion.radialSpeed).add(tangent.scale(r * motion.angularSpeed));
                break;
            }
            case "Homing": {
                const target = motion.targetId ? locate(motion.targetId) : null;

                if (target && !target.equals(this._position)) {
                    this._velocity = ProjectileEntity.turned(this._velocity, target.sub(this._position), motion.turnRate * dt);
                }

                this._position = this._position.add(this._velocity.scale(dt));
                break;
            }
            default:
                this._position = this._position.add(this._velocity.scale(dt));
        }
    }

    isExpired(now: Date): boolean {
        return now.getTime() - this.spawnedAt.getTime() >= this.lifetime * 1000;
    }

    /** velocity, повёрнутая к направлению desired не больше чем на maxTurn радиан. */
    private static turned(velocity: Vec2, desired: Vec2, maxTurn: number): Vec2 {
        const current = Math.atan2(velocity.y, velocity.x);
        const wanted = Math.atan2(desired.y, desired.x);
        let diff = wanted - current;

        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;

        return velocity.rotate(Math.max(-maxTurn, Math.min(maxTurn, diff)));
    }
}

export default ProjectileEntity;
