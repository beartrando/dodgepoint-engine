import BattleId from "./battle-id.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import MoveVector from "./move-vector.vo";
import AimVector from "./aim-vector.vo";
import TargetSwitchEnum from "../enums/target-switch.enum";

export type MoveProps = {
    battleId: BattleId;
    profileId: ProfileId;
    move: MoveVector;
    aim: AimVector;
    switchTarget: TargetSwitchEnum;
    fire: boolean;
};

/**
 * Команда: управляющий пакет участника. Передаёт намерение, а не результат.
 * Срок действия намерения назначает сервер при приёме.
 */
export class BattleMove {
    private constructor(
        public readonly battleId: BattleId,
        public readonly profileId: ProfileId,
        public readonly move: MoveVector,
        public readonly aim: AimVector,
        public readonly switchTarget: TargetSwitchEnum,
        public readonly fire: boolean,
    ) {
    }

    static create(props: MoveProps): BattleMove {
        return new BattleMove(
            props.battleId,
            props.profileId,
            props.move,
            props.aim,
            props.switchTarget,
            props.fire,
        );
    }
}

export default BattleMove;
