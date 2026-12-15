import * as battleProto from "../../../../contracts/proto/battle";
import ParticipantEntity from "../../../../domain/battle/entities/participant.entity";
import ParticipantStateEnum from "../../../../domain/battle/enums/participant-state.enum";
import ParticipantLeftReasonEnum from "../../../../domain/battle/enums/participant-left-reason.enum";

const LEFT: Record<ParticipantLeftReasonEnum, battleProto.ParticipantExitReason> = {
    [ParticipantLeftReasonEnum.Left]: battleProto.ParticipantExitReason.EXIT_LEFT,
    [ParticipantLeftReasonEnum.DisconnectTimeout]: battleProto.ParticipantExitReason.EXIT_DISCONNECTED,
    [ParticipantLeftReasonEnum.IdleTimeout]: battleProto.ParticipantExitReason.EXIT_IDLE,
    [ParticipantLeftReasonEnum.StartTimeout]: battleProto.ParticipantExitReason.EXIT_NOT_STARTED,
};

/**
 * Почему участник не в бою (TASK-58). Активный участник завершённой или
 * отменённой битвы — «бой закончился»; активный в идущей — UNSPECIFIED.
 */
export class ExitReasonProtoMapper {
    static toProto(participant: ParticipantEntity, battleClosed: boolean): battleProto.ParticipantExitReason {
        switch (participant.state) {
            case ParticipantStateEnum.Eliminated:
                return battleProto.ParticipantExitReason.EXIT_ELIMINATED;
            case ParticipantStateEnum.Left:
                return LEFT[participant.leftReason ?? ParticipantLeftReasonEnum.Left];
            default:
                return battleClosed
                    ? battleProto.ParticipantExitReason.EXIT_BATTLE_FINISHED
                    : battleProto.ParticipantExitReason.EXIT_REASON_UNSPECIFIED;
        }
    }
}

export default ExitReasonProtoMapper;
