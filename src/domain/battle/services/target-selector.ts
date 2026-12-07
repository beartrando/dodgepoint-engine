import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import ProfileId from "../../profile/value-objects/profile-id.vo";

/**
 * Выбор цели (DODGEPOINT-37): цель — ближайший другой активный участник, вручную
 * не переключается. Цель выбыла, вышла или пропала — сразу ближайшая. Новая
 * ближайшая сменяет действующую цель, только если ближе её на долю switchMargin:
 * иначе цель (и камера за ней) металась бы между почти равноудалёнными.
 */
export class TargetSelector {
    constructor(private readonly switchMargin: number = 0) {
    }

    nearest(battle: BattleEntity, participant: ParticipantEntity): ParticipantEntity | null {
        let best: ParticipantEntity | null = null;
        let bestDistance = Infinity;

        for (const other of battle.activeParticipants()) {
            if (other.id.equals(participant.id)) {
                continue;
            }

            const distance = other.position.distanceTo(participant.position);

            if (distance < bestDistance) {
                best = other;
                bestDistance = distance;
            }
        }

        return best;
    }

    /** Цель участника после выбора: текущая или новая ближайшая. */
    select(battle: BattleEntity, participant: ParticipantEntity): ProfileId | null {
        const nearest = this.nearest(battle, participant);
        const current = this.current(battle, participant);

        if (!nearest || !current || current.id.equals(nearest.id)) {
            return (current ?? nearest)?.id ?? null;
        }

        const toCurrent = current.position.distanceTo(participant.position);
        const toNearest = nearest.position.distanceTo(participant.position);

        return toNearest < toCurrent * (1 - this.switchMargin) ? nearest.id : current.id;
    }

    /** Пересчитать цели всех активных участников. */
    ensureTargets(battle: BattleEntity): void {
        for (const participant of battle.activeParticipants()) {
            participant.selectTarget(this.select(battle, participant));
        }
    }

    /** Действующая цель: другой активный участник, иначе null. */
    private current(battle: BattleEntity, participant: ParticipantEntity): ParticipantEntity | null {
        if (!participant.targetId || participant.targetId.equals(participant.id)) {
            return null;
        }

        const target = battle.participant(participant.targetId);

        return target?.isActive() ? target : null;
    }
}

export default TargetSelector;
