import * as battleProto from "../../../../contracts/proto/battle";
import WeaponKindEnum from "../../../../domain/battle/enums/weapon-kind.enum";

export class WeaponKindProtoMapper {
    static toProto(kind: WeaponKindEnum): battleProto.WeaponKind {
        switch (kind) {
            case WeaponKindEnum.Basic:
                return battleProto.WeaponKind.WEAPON_BASIC;
            default:
                return battleProto.WeaponKind.WEAPON_KIND_UNKNOWN;
        }
    }
}

export default WeaponKindProtoMapper;
