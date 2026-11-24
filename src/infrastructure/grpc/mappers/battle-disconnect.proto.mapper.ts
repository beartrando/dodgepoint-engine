import * as engineProto from "../../../contracts/proto/engine";
import BattleDisconnect from "../../../domain/battle/value-objects/battle-disconnect.vo";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";

export class BattleDisconnectProtoMapper {
    static toProto(disconnect: BattleDisconnect): engineProto.BattleDisconnect {
        return engineProto.BattleDisconnect.create({
            battleId: disconnect.battleId.value,
            profileId: disconnect.profileId.value,
        });
    }

    static toDomain(disconnect: engineProto.BattleDisconnect): BattleDisconnect {
        return BattleDisconnect.create({
            battleId: new BattleId(disconnect.battleId),
            profileId: new ProfileId(disconnect.profileId),
        });
    }
}

export default BattleDisconnectProtoMapper;
