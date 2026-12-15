import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import ProjectileEntity from "../entities/projectile.entity";
import BeamEntity from "../entities/beam.entity";
import BonusKindEnum from "../enums/bonus-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import Radius from "../value-objects/radius.vo";
import WeaponLoadout from "../value-objects/weapon-loadout.vo";
import ProjectileMotion, {STRAIGHT} from "../value-objects/projectile-motion.vo";
import Vec2 from "../../common/value-objects/vec2.vo";
import {PatternConfig} from "../config/config";

const DEG = Math.PI / 180;

/** Параметры паттернов (config.patterns); углы — в градусах, как в конфиге. */
export type FiringConfig = {
    rarity: Record<RarityEnum, number>;
    kinds: Record<WeaponPatternEnum, PatternConfig>;
    rocketTurnRate: number;
    waveAmplitude: number;
    waveLength: number;
    spiralAngularSpeed: number;
    laserLength: number;
    laserWidth: number;
    laserDuration: number;
};

/**
 * Направление выстрела, повёрнутое ещё на offset радиан (> 0 — вправо, если смотреть
 * по направлению). Правый стик задал направление (aim.fire, TASK-57) — в его сторону;
 * иначе на цель, повёрнутое правым стиком (aim.x × максимальный угол оружия);
 * ни того ни другого — null.
 */
export const aimDirection = (shooter: ParticipantEntity, target: Vec2 | null, offset: number = 0): Vec2 | null => {
    if (shooter.aim.isDirected) {
        return shooter.aim.fire.normalize().rotate(offset);
    }

    if (!target) {
        return null;
    }

    let direction = target.sub(shooter.position);

    if (direction.isZero()) {
        direction = new Vec2(0, -1);
    }

    return direction.normalize().rotate(shooter.aim.x * shooter.weapon.maxAimAngle + offset);
};

/**
 * Выстрел оружием участника по его цели (DODGEPOINT-38): паттерн задаёт, сколько
 * снарядов и как они летят. Базовые скорость, время жизни и радиус снаряда — у
 * оружия участника (Weapon); радиус × сила редкости × бонус «взрыв».
 */
export class WeaponFirer {
    constructor(private readonly config: FiringConfig) {
    }

    /** Интервал автоогня основного оружия weapon относительно базового. */
    primaryInterval(weapon: WeaponLoadout): number {
        return this.config.kinds[weapon.pattern]?.primaryInterval ?? 1;
    }

    fire(battle: BattleEntity, shooter: ParticipantEntity, target: ParticipantEntity | null, now: Date, weapon: WeaponLoadout, offset: number = 0): void {
        const pattern = this.config.kinds[weapon.pattern];
        const forward = aimDirection(shooter, target?.position ?? null, offset);

        if (!forward) {
            return;
        }

        const count = Math.max(1, Math.floor(pattern.count));
        const power = (this.config.rarity[weapon.rarity] ?? 1) * shooter.effectStrength(BonusKindEnum.Blast, now, 1);
        const shot = {
            battle, shooter, now, pattern: weapon.pattern,
            speed: shooter.weapon.projectileSpeed * pattern.speed,
            radius: shooter.weapon.projectileRadius * power,
        };
        const fan = (i: number) => (i - (count - 1) / 2) * pattern.spread * DEG;
        const around = (i: number) => 2 * Math.PI * i / count;

        switch (weapon.pattern) {
            case WeaponPatternEnum.Spread:
            case WeaponPatternEnum.Triple:
                for (let i = 0; i < count; i++) this.projectile(shot, shooter.position, forward.rotate(fan(i)));
                break;
            case WeaponPatternEnum.Cross:
                for (let i = 0; i < count; i++) this.projectile(shot, shooter.position, forward.rotate(around(i)));
                break;
            case WeaponPatternEnum.Double: {
                const side = new Vec2(-forward.y, forward.x);

                for (let i = 0; i < count; i++) {
                    this.projectile(shot, shooter.position.add(side.scale((i - (count - 1) / 2) * pattern.spread)), forward);
                }
                break;
            }
            case WeaponPatternEnum.RocketSalvo:
                for (let i = 0; i < count; i++) {
                    this.projectile(shot, shooter.position, forward.rotate(fan(i)), {
                        kind: "Homing",
                        targetId: target?.id ?? null,
                        turnRate: this.config.rocketTurnRate * DEG,
                    });
                }
                break;
            case WeaponPatternEnum.Spiral:
                for (let i = 0; i < count; i++) {
                    const direction = forward.rotate(around(i));

                    this.projectile(shot, shooter.position, direction, {
                        kind: "Spiral",
                        origin: shooter.position,
                        angle: Math.atan2(direction.y, direction.x),
                        radialSpeed: shot.speed,
                        angularSpeed: this.config.spiralAngularSpeed * DEG,
                    });
                }
                break;
            case WeaponPatternEnum.Wave:
                // Волны в противофазе переплетаются.
                for (let i = 0; i < count; i++) {
                    this.projectile(shot, shooter.position, forward, {
                        kind: "Wave",
                        origin: shooter.position,
                        heading: forward,
                        amplitude: this.config.waveAmplitude,
                        wavelength: this.config.waveLength,
                        phase: i * Math.PI,
                    });
                }
                break;
            case WeaponPatternEnum.Laser:
                for (let i = 0; i < count; i++) {
                    battle.addBeam(BeamEntity.create({
                        id: battle.nextBeamId(),
                        ownerId: shooter.id,
                        from: shooter.position,
                        direction: forward.rotate(fan(i)),
                        length: this.config.laserLength,
                        width: this.config.laserWidth * power,
                        until: new Date(now.getTime() + this.config.laserDuration * 1000),
                        damage: shooter.projectileDamage(),
                        offset: offset + fan(i),
                    }));
                }
                break;
            default:
                this.projectile(shot, shooter.position, forward);
        }
    }

    /** copies выстрелов (мультивыстрел): соседние — через spread радиан. */
    volley(battle: BattleEntity, shooter: ParticipantEntity, target: ParticipantEntity | null, now: Date, weapon: WeaponLoadout, copies: number, spread: number): void {
        const n = Math.max(1, Math.floor(copies));

        for (let i = 0; i < n; i++) {
            this.fire(battle, shooter, target, now, weapon, (i - (n - 1) / 2) * spread);
        }
    }

    private projectile(
        shot: {battle: BattleEntity; shooter: ParticipantEntity; now: Date; pattern: WeaponPatternEnum; speed: number; radius: number},
        from: Vec2,
        direction: Vec2,
        motion: ProjectileMotion = STRAIGHT,
    ): void {
        shot.battle.addProjectile(ProjectileEntity.create({
            id: shot.battle.nextProjectileId(),
            ownerId: shot.shooter.id,
            weaponKind: shot.shooter.weapon.kind,
            pattern: shot.pattern,
            position: from,
            velocity: direction,
            speed: shot.speed,
            radius: new Radius(shot.radius),
            spawnedAt: shot.now,
            lifetime: shot.shooter.weapon.projectileLifetime,
            motion,
            damage: shot.shooter.projectileDamage(),
        }));
    }
}

export default WeaponFirer;
