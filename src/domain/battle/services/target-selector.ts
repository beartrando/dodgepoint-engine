import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import TargetSwitchEnum from "../enums/target-switch.enum";
import ProfileId from "../../profile/value-objects/profile-id.vo";

/**
 * Выбор цели. Кандидаты — другие активные участники, упорядоченные
 * по расстоянию до участника в момент выбора.
 */
export class TargetSelector {
    candidates(battle: BattleEntity, participant: ParticipantEntity): ParticipantEntity[] {
        return battle.activeParticipants()
            .filter(other => !other.id.equals(participant.id))
            .sort((a, b) =>
                a.position.distanceTo(participant.position) - b.position.distanceTo(participant.position),
            );
    }

    nearest(battle: BattleEntity, participant: ParticipantEntity): ProfileId | null {
        return this.candidates(battle, participant)[0]?.id ?? null;
    }

    /**
     * NEXT — на шаг к более дальнему кандидату, PREV — к более ближнему (устарело),
     * NEAREST — ближайший кандидат (уже выбран — без изменений).
     */
    switch(battle: BattleEntity, participant: ParticipantEntity, direction: TargetSwitchEnum): ProfileId | null {
        const candidates = this.candidates(battle, participant);

        if (!candidates.length) {
            return null;
        }

        if (direction === TargetSwitchEnum.Nearest) {
            return candidates[0].id;
        }

        const current = participant.targetId
            ? candidates.findIndex(c => c.id.equals(participant.targetId as ProfileId))
            : -1;

        if (current === -1) {
            return candidates[0].id;
        }

        switch (direction) {
            case TargetSwitchEnum.Next:
                return candidates[Math.min(current + 1, candidates.length - 1)].id;
            case TargetSwitchEnum.Prev:
                return candidates[Math.max(current - 1, 0)].id;
            default:
                return candidates[current].id;
        }
    }

    /** Цель участника валидна, если указывает на другого активного участника. */
    isValid(battle: BattleEntity, participant: ParticipantEntity): boolean {
        if (!participant.targetId || participant.targetId.equals(participant.id)) {
            return false;
        }

        return battle.participant(participant.targetId)?.isActive() ?? false;
    }

    /** Если цель невалидна, назначить ближайшего из оставшихся. */
    ensureTargets(battle: BattleEntity): void {
        for (const participant of battle.activeParticipants()) {
            if (!this.isValid(battle, participant)) {
                participant.selectTarget(this.nearest(battle, participant));
            }
        }
    }
}

export default TargetSelector;
