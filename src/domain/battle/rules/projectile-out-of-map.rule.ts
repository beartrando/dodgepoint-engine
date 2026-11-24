import ProjectileEntity from "../entities/projectile.entity";
import BattleMap from "../value-objects/battle-map.vo";

/** Снаряд вышел за границы карты. */
export class ProjectileOutOfMapRule {
    calculate(projectile: ProjectileEntity, map: BattleMap): boolean {
        return !map.contains(projectile.position());
    }
}

export default ProjectileOutOfMapRule;
