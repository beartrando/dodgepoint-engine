import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import ProjectileEntity from "../entities/projectile.entity";
import Radius from "../value-objects/radius.vo";
import TrajectoryFactory from "./trajectory-factory";

/**
 * Выстрел оружием участника по его цели: строит траекторию по текущему прицелу
 * и добавляет снаряд в битву. Прицел и ускорение фиксируются в момент выстрела.
 */
export class ShootingService {
    constructor(
        private readonly trajectoryFactory: TrajectoryFactory,
    ) {
    }

    shoot(battle: BattleEntity, shooter: ParticipantEntity, target: ParticipantEntity, now: Date): ProjectileEntity {
        const weapon = shooter.weapon;

        const projectile = ProjectileEntity.create({
            id: battle.nextProjectileId(),
            ownerId: shooter.id,
            weaponKind: weapon.kind,
            trajectory: this.trajectoryFactory.create(
                shooter.position,
                target.position,
                shooter.aim.x,
                weapon.maxAimOffset,
            ),
            speed: weapon.projectileSpeed,
            acceleration: shooter.aim.y * weapon.maxAcceleration,
            radius: new Radius(weapon.projectileRadius),
            spawnedAt: now,
            lifetime: weapon.projectileLifetime,
        });

        battle.addProjectile(projectile);

        return projectile;
    }
}

export default ShootingService;
