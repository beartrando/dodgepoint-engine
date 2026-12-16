import BattleEntity from "../battle.entity";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import BattleStatusStartedRule from "../rules/battle-status-started.rule";
import ParticipantFactory from "../services/participant-factory";
import TargetSelector from "../services/target-selector";
import TrainingArmory from "../services/training-armory";
import WeaponLoadout from "../value-objects/weapon-loadout.vo";

/** Итог подключения: принят ли игрок и что произошло в битве. */
export type BattleJoinOutcome = {
    accepted: boolean;
    events: BattleEvent[];
};

/**
 * Игрок подключился к битве (BattleStart через streaming).
 *  - Ожидающий (принятый из matchmaking) появляется на поле: на минимальной
 *    дистанции от остальных, с начальными жизнями и неуязвимостью spawnInvulnerability.
 *    Выбывший или ушедший возвращается как новый участник.
 *  - Уже активный (переподключение) только отмечается на связи.
 *  - Остальным отказ: engine их не принимал — клиент повторит позже.
 *  - В тренировке перед вошедшим игроком (не ботом) выкладывается всё оружие (TASK-55).
 */
export class BattleJoinOperation {
    constructor(
        private readonly statusStartedRule: BattleStatusStartedRule,
        private readonly participantFactory: ParticipantFactory,
        private readonly targetSelector: TargetSelector,
        private readonly spawnInvulnerability: number,
        private readonly trainingArmory: TrainingArmory | null = null,
        /** Здоровье меча (TASK-56): в Spin Sword Arena участник входит с одним мечом. */
        private readonly swordHealth: number = 2,
        /** Вход мечником во всех играх (TASK-64). */
        private readonly startWithSwords: boolean = false,
    ) {
    }

    execute(entity: BattleEntity, profileId: ProfileId, now: Date): BattleJoinOutcome {
        if (!this.statusStartedRule.calculate(entity)) {
            return {accepted: false, events: []};
        }

        const existing = entity.participant(profileId);

        if (existing?.isActive()) {
            existing.seen(now);

            return {accepted: true, events: []};
        }

        if (!entity.isPending(profileId)) {
            return {accepted: false, events: []};
        }

        const participant = this.participantFactory.create(
            entity,
            profileId,
            new Date(now.getTime() + this.spawnInvulnerability * 1000),
        );

        participant.seen(now);
        entity.removePending(profileId);

        // Каждый вход — мечником с одним мечом: всегда в Spin Sword Arena (TASK-60), в остальных — по настройке (TASK-64).
        if (entity.swordsOnly() || this.startWithSwords) {
            participant.equipPrimary(WeaponLoadout.swords(), this.swordHealth);
        }

        if (existing) {
            entity.replaceInactiveParticipant(participant);
        } else {
            entity.addParticipant(participant);
        }

        this.targetSelector.ensureTargets(entity);

        if (entity.training && !entity.botIds.some(id => id.equals(profileId))) {
            this.trainingArmory?.place(entity, participant);
        }

        return {accepted: true, events: [{type: BattleEventTypeEnum.ParticipantJoined, profileId}]};
    }
}

export default BattleJoinOperation;
