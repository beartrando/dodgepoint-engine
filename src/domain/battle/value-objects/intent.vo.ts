import MoveVector from "./move-vector.vo";
import AimVector from "./aim-vector.vo";

export type IntentProps = {
    move: MoveVector;
    aim: AimVector;
    receivedAt: Date;
    expiresAt: Date;
};

/**
 * Активное управляющее намерение участника со сроком действия: движение и
 * правый стик действуют весь срок. Разовых действий нет — выстрелы способностей
 * срабатывают по шкале заряда (DODGEPOINT-37).
 */
export class Intent {
    private constructor(
        readonly move: MoveVector,
        readonly aim: AimVector,
        readonly receivedAt: Date,
        readonly expiresAt: Date,
    ) {
        if (expiresAt.getTime() <= receivedAt.getTime()) {
            throw new Error("Intent must expire after it was received");
        }
    }

    static create(props: IntentProps): Intent {
        return new Intent(props.move, props.aim, props.receivedAt, props.expiresAt);
    }

    isExpired(now: Date): boolean {
        return now.getTime() >= this.expiresAt.getTime();
    }
}

export default Intent;
