import ProjectileEntity from "../entities/projectile.entity";
import ParticipantEntity from "../entities/participant.entity";

/**
 * Снаряд попадает в участника: хитбокс участника пересекается с отрезком,
 * который снаряд прошёл за последний шаг; участник — не владелец, активен
 * и не неуязвим.
 */
export class ProjectileHitRule {
    calculate(projectile: ProjectileEntity, participant: ParticipantEntity, now: Date): boolean {
        if (!participant.isActive() || participant.id.equals(projectile.ownerId)) {
            return false;
        }

        if (participant.isInvulnerable(now)) {
            return false;
        }

        const reach = projectile.radius.value + participant.radius.value;

        const [from, to] = projectile.lastStep();

        return participant.position.distanceToSegment(from, to) <= reach;
    }
}

export default ProjectileHitRule;
