import * as battleProto from "../../../../contracts/proto/battle";
import TargetSwitchEnum from "../../../../domain/battle/enums/target-switch.enum";
import TargetSwitchProtoMapper from "./target-switch.proto.mapper";

describe("TargetSwitchProtoMapper", () => {
    it("NEAREST в обе стороны (DODGEPOINT-26)", () => {
        expect(TargetSwitchProtoMapper.toDomain(battleProto.TargetSwitch.TARGET_SWITCH_NEAREST)).toBe(TargetSwitchEnum.Nearest);
        expect(TargetSwitchProtoMapper.toProto(TargetSwitchEnum.Nearest)).toBe(battleProto.TargetSwitch.TARGET_SWITCH_NEAREST);
    });

    it("PREV от старых фронтов по-прежнему понимается", () => {
        expect(TargetSwitchProtoMapper.toDomain(battleProto.TargetSwitch.TARGET_SWITCH_PREV)).toBe(TargetSwitchEnum.Prev);
    });
});
