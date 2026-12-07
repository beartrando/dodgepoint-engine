import * as battleProto from "../../../../contracts/proto/battle";
import PickupKindEnum from "../../../../domain/battle/enums/pickup-kind.enum";

export class PickupKindProtoMapper {
    static toProto(kind: PickupKindEnum): battleProto.PickupKind {
        switch (kind) {
            case PickupKindEnum.Lootbox:
                return battleProto.PickupKind.PICKUP_LOOTBOX;
            default:
                return battleProto.PickupKind.PICKUP_KIND_UNKNOWN;
        }
    }
}

export default PickupKindProtoMapper;
