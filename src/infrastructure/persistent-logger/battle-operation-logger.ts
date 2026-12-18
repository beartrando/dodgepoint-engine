import type {OperationLogger} from "@shared/persistent-logger";

import BattleEntity from "../../domain/battle/battle.entity";
import BattleEvent from "../../domain/battle/events/battle-event";
import BattleEventTypeEnum from "../../domain/battle/enums/battle-event-type.enum";
import ParticipantEntity from "../../domain/battle/entities/participant.entity";
import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../domain/profile/value-objects/profile-id.vo";

/** Операции жизненного цикла битвы в индексе battle-operations. */
export enum BattleOperation {
    BattleCreated = "battle_created",
    BattleStarted = "battle_started",
    BattleFinished = "battle_finished",
    BattleCancelled = "battle_cancelled",
    ParticipantAdmitted = "participant_admitted",
    ParticipantJoined = "participant_joined",
    ParticipantJoinRejected = "participant_join_rejected",
    ParticipantAdmitRejected = "participant_admit_rejected",
    ParticipantDisconnected = "participant_disconnected",
    ParticipantLeft = "participant_left",
    ParticipantEliminated = "participant_eliminated",
}

export type ParticipantStanding = {
    profile_id: string;
    is_bot: boolean;
    state: string;
    eliminations: number;
    hits_dealt: number;
    hits_taken: number;
};

/**
 * Журнал операций битвы (TASK-20): события жизненного цикла, а не снимки
 * состояния. Каждый документ — battle_id, profile_id (для операций участника),
 * время операции и подробности. Попадания, подборы и шаги симуляции не пишутся:
 * они идут слишком часто, их видно в снимках service-messages.
 */
export class BattleOperationLogger {
    constructor(
        private readonly logger: OperationLogger,
    ) {
    }

    /** Битва создана из matchmaking.matched. */
    created(battle: BattleEntity, joined: ProfileId[], at: Date): void {
        this.write(BattleOperation.BattleCreated, battle.id, null, at, {
            player_ids: battle.playerIds.value.map(id => id.value),
            bot_ids: battle.botIds.map(id => id.value),
            joined_ids: joined.map(id => id.value),
        });
    }

    /** Игроки приняты в идущую битву (добор matchmaking); на поле — после BattleStart. */
    admitted(battle: BattleEntity, joined: ProfileId[], at: Date): void {
        for (const profileId of joined) {
            this.write(BattleOperation.ParticipantAdmitted, battle.id, profileId, at, {
                is_bot: isBot(battle, profileId),
                battle_status: battle.status.value,
            });
        }
    }

    /**
     * BattleStart отклонён: битвы нет или игрок в неё не принят. is_bot — со слов
     * клиента (тип в BattleStart, TASK-84): в списках битвы отклонённого нет.
     */
    joinRejected(battleId: BattleId, profileId: ProfileId, reason: "battle_not_found" | "not_admitted", isBot: boolean, at: Date): void {
        this.write(BattleOperation.ParticipantJoinRejected, battleId, profileId, at, {reason, is_bot: isBot});
    }

    /** matchmaking.matched отклонён (TASK-35): битва уже завершена. */
    admitRejected(battleId: BattleId, joined: ProfileId[], reason: "battle_closed", at: Date): void {
        if (!joined.length) {
            this.write(BattleOperation.ParticipantAdmitRejected, battleId, null, at, {reason});
            return;
        }

        for (const profileId of joined) {
            this.write(BattleOperation.ParticipantAdmitRejected, battleId, profileId, at, {reason});
        }
    }

    /** Связь с участником потеряна (BattleDisconnect); выйдет, если не вернётся. */
    disconnected(battle: BattleEntity, profileId: ProfileId, at: Date): void {
        this.write(BattleOperation.ParticipantDisconnected, battle.id, profileId, at, {
            is_bot: isBot(battle, profileId),
        });
    }

    /** Доменные события результата операции над битвой. */
    events(battle: BattleEntity, events: BattleEvent[], at: Date): void {
        for (const event of events) {
            this.event(battle, event, at);
        }
    }

    private event(battle: BattleEntity, event: BattleEvent, at: Date): void {
        switch (event.type) {
            case BattleEventTypeEnum.BattleStarted:
                this.write(BattleOperation.BattleStarted, battle.id, null, at, {
                    player_ids: battle.playerIds.value.map(id => id.value),
                    bot_ids: battle.botIds.map(id => id.value),
                });
                break;

            case BattleEventTypeEnum.ParticipantJoined:
                this.write(BattleOperation.ParticipantJoined, battle.id, event.profileId, at, {
                    is_bot: isBot(battle, event.profileId),
                });
                break;

            case BattleEventTypeEnum.ParticipantLeft:
                this.write(BattleOperation.ParticipantLeft, battle.id, event.profileId, at, {
                    reason: event.reason,
                    ...this.participantDetails(battle, event.profileId),
                });
                break;

            case BattleEventTypeEnum.ParticipantEliminated:
                this.write(BattleOperation.ParticipantEliminated, battle.id, event.profileId, at, {
                    owner_id: event.ownerId.value,
                    ...this.participantDetails(battle, event.profileId),
                });
                break;

            case BattleEventTypeEnum.BattleFinished:
            case BattleEventTypeEnum.BattleCancelled: {
                const standings = BattleOperationLogger.standings(battle);
                this.write(
                    event.type === BattleEventTypeEnum.BattleFinished
                        ? BattleOperation.BattleFinished
                        : BattleOperation.BattleCancelled,
                    battle.id,
                    null,
                    at,
                    {
                        duration_ms: at.getTime() - battle.createdAt.getTime(),
                        leader_id: BattleOperationLogger.leaderId(standings),
                        standings,
                    },
                );
                break;
            }

            default:
                // Попадания и подборы не пишутся.
                break;
        }
    }

    /**
     * Итоги участников: больше выбиваний, при равенстве — больше попаданий.
     * Счётчики — за последнюю сессию участника в битве (вернувшийся начинает с нуля).
     */
    static standings(battle: BattleEntity): ParticipantStanding[] {
        return battle.participants
            .map(participant => standing(battle, participant))
            .sort((a, b) => b.eliminations - a.eliminations || b.hits_dealt - a.hits_dealt);
    }

    /**
     * Лидер — первый в итогах. Единственный участник — лидер при любом счёте;
     * если участников несколько и никто ни разу не попал, лидера нет.
     */
    private static leaderId(standings: ParticipantStanding[]): string | null {
        const [first, ...others] = standings;

        if (!first) {
            return null;
        }

        const scored = first.eliminations > 0 || first.hits_dealt > 0;

        return others.length === 0 || scored ? first.profile_id : null;
    }

    private participantDetails(battle: BattleEntity, profileId: ProfileId): Record<string, unknown> {
        const participant = battle.participant(profileId);

        if (!participant) {
            return {is_bot: isBot(battle, profileId)};
        }

        const {profile_id: _, ...details} = standing(battle, participant);

        return details;
    }

    private write(
        operation: BattleOperation,
        battleId: BattleId,
        profileId: ProfileId | null,
        at: Date,
        details: Record<string, unknown>,
    ): void {
        void this.logger.log(operation, {
            battle_id: battleId.value,
            profile_id: profileId?.value ?? null,
            ...details,
        }, at);
    }
}

function isBot(battle: BattleEntity, profileId: ProfileId): boolean {
    return battle.botIds.some(id => id.equals(profileId));
}

function standing(battle: BattleEntity, participant: ParticipantEntity): ParticipantStanding {
    return {
        profile_id: participant.id.value,
        is_bot: isBot(battle, participant.id),
        state: participant.state,
        eliminations: participant.score.eliminations,
        hits_dealt: participant.score.hitsDealt,
        hits_taken: participant.score.hitsTaken,
    };
}

export default BattleOperationLogger;
