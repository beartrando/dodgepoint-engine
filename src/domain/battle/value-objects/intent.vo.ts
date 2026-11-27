import MoveVector from "./move-vector.vo";
import AimVector from "./aim-vector.vo";
import TargetSwitchEnum from "../enums/target-switch.enum";

export type IntentProps = {
    move: MoveVector;
    aim: AimVector;
    switchTarget: TargetSwitchEnum;
    fire: boolean;
    receivedAt: Date;
    expiresAt: Date;
};

/**
 * Активное управляющее намерение участника со сроком действия.
 *
 * Непрерывные части (move, aim) действуют весь срок. Дискретные действия
 * (switchTarget, fire) исполняются один раз: после применения намерение
 * заменяется копией без них (withoutActions).
 */
export class Intent {
    private constructor(
        readonly move: MoveVector,
        readonly aim: AimVector,
        readonly switchTarget: TargetSwitchEnum,
        readonly fire: boolean,
        readonly receivedAt: Date,
        readonly expiresAt: Date,
    ) {
        if (expiresAt.getTime() <= receivedAt.getTime()) {
            throw new Error("Intent must expire after it was received");
        }
    }

    static create(props: IntentProps): Intent {
        return new Intent(
            props.move,
            props.aim,
            props.switchTarget,
            props.fire,
            props.receivedAt,
            props.expiresAt,
        );
    }

    isExpired(now: Date): boolean {
        return now.getTime() >= this.expiresAt.getTime();
    }

    hasActions(): boolean {
        return this.fire || this.switchTarget !== TargetSwitchEnum.None;
    }

    /** Копия намерения с уже исполненными дискретными действиями. */
    withoutActions(): Intent {
        return new Intent(
            this.move,
            this.aim,
            TargetSwitchEnum.None,
            false,
            this.receivedAt,
            this.expiresAt,
        );
    }

    /**
     * Новое намерение с перенесёнными неисполненными действиями предыдущего:
     * если между шагами пришло несколько пакетов, выстрел и смена цели из
     * ранних не теряются. Своя смена цели нового намерения важнее.
     */
    withPendingActionsOf(previous: Intent | null): Intent {
        if (!previous || !previous.hasActions()) {
            return this;
        }

        return new Intent(
            this.move,
            this.aim,
            this.switchTarget !== TargetSwitchEnum.None ? this.switchTarget : previous.switchTarget,
            this.fire || previous.fire,
            this.receivedAt,
            this.expiresAt,
        );
    }
}

export default Intent;
