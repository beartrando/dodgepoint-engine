import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import ProjectileEntity from "../entities/projectile.entity";
import BonusKindEnum from "../enums/bonus-kind.enum";
import Radius from "../value-objects/radius.vo";
import TrajectoryFactory from "./trajectory-factory";

/**
 * Выстрел оружием участника по его цели: направление на цель, повёрнутое правым
 * стиком (aim.x × максимальный угол оружия) и дополнительно на offset радиан
 * (веер). Бонус «взрыв» увеличивает радиус поражения снаряда.
 */
export class ShootingService {
    constructor(
        private readonly trajectoryFactory: TrajectoryFactory,
    ) {
    }

    shoot(battle: BattleEntity, shooter: ParticipantEntity, target: ParticipantEntity, now: Date, offset: number = 0): ProjectileEntity {
        const weapon = shooter.weapon;
        const blast = shooter.effectStrength(BonusKindEnum.Blast, now, 1);

        const projectile = ProjectileEntity.create({
            id: battle.nextProjectileId(),
            ownerId: shooter.id,
            weaponKind: weapon.kind,
            trajectory: this.trajectoryFactory.create(
                shooter.position,
                target.position,
                shooter.aim.x * weapon.maxAimAngle + offset,
            ),
            speed: weapon.projectileSpeed,
            radius: new Radius(weapon.projectileRadius * blast),
            spawnedAt: now,
            lifetime: weapon.projectileLifetime,
        });

        battle.addProjectile(projectile);

        return projectile;
    }

    /** count снарядов веером: соседние — через spread радиан, центр — по прицелу. */
    fan(battle: BattleEntity, shooter: ParticipantEntity, target: ParticipantEntity, now: Date, count: number, spread: number): void {
        const n = Math.max(1, Math.floor(count));

        for (let i = 0; i < n; i++) {
            this.shoot(battle, shooter, target, now, (i - (n - 1) / 2) * spread);
        }
    }
}

export default ShootingService;
