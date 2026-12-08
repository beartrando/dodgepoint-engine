import BattleId from "./battle-id.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import MoveVector from "./move-vector.vo";
import AimVector from "./aim-vector.vo";

export type MoveProps = {
    battleId: BattleId;
    profileId: ProfileId;
    move: MoveVector;
    aim: AimVector;
    /** Номер пакета от клиента (BattleMove.seq); 0 — не нумерован. */
    seq?: number;
    /** Тап по правому стику: взять оружие из лутбокса (DODGEPOINT-38). */
    pick?: boolean;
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
        public readonly seq: number,
        public readonly pick: boolean,
    ) {
    }

    static create(props: MoveProps): BattleMove {
        return new BattleMove(props.battleId, props.profileId, props.move, props.aim, props.seq ?? 0, props.pick ?? false);
    }
}

export default BattleMove;
