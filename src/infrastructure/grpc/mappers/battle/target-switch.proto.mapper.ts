import * as battleProto from "../../../../contracts/proto/battle";
import TargetSwitchEnum from "../../../../domain/battle/enums/target-switch.enum";

export class TargetSwitchProtoMapper {
    static toProto(value: TargetSwitchEnum): battleProto.TargetSwitch {
        switch (value) {
            case TargetSwitchEnum.Next:
                return battleProto.TargetSwitch.TARGET_SWITCH_NEXT;
            case TargetSwitchEnum.Prev:
                return battleProto.TargetSwitch.TARGET_SWITCH_PREV;
            default:
                return battleProto.TargetSwitch.TARGET_SWITCH_NONE;
        }
    }

    static toDomain(value: battleProto.TargetSwitch | undefined): TargetSwitchEnum {
        switch (value) {
            case battleProto.TargetSwitch.TARGET_SWITCH_NEXT:
                return TargetSwitchEnum.Next;
            case battleProto.TargetSwitch.TARGET_SWITCH_PREV:
                return TargetSwitchEnum.Prev;
            default:
                return TargetSwitchEnum.None;
        }
    }
}

export default TargetSwitchProtoMapper;
