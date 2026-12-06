import * as engineProto from "../../../contracts/proto/engine";
import * as battleProto from "../../../contracts/proto/battle";
import BattleMove from "../../../domain/battle/value-objects/battle-move.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import MoveVector from "../../../domain/battle/value-objects/move-vector.vo";
import AimVector from "../../../domain/battle/value-objects/aim-vector.vo";
import Vec2ProtoMapper from "./battle/vec2.proto.mapper";
import TargetSwitchProtoMapper from "./battle/target-switch.proto.mapper";

export class BattleMoveProtoMapper {
    static toProto(move: BattleMove): engineProto.BattleMove {
        return engineProto.BattleMove.create({
            battleId: move.battleId.value,
            profileId: move.profileId.value,
            intent: battleProto.BattleIntent.create({
                move: Vec2ProtoMapper.toProto(move.move.value),
                aim: battleProto.Vec2.create({x: move.aim.x, y: move.aim.y}),
                switchTarget: TargetSwitchProtoMapper.toProto(move.switchTarget),
                fire: move.fire,
            }),
            seq: move.seq,
        });
    }

    static toDomain(move: engineProto.BattleMove): BattleMove {
        const intent = move.intent;
        const aim = Vec2ProtoMapper.toDomain(intent?.aim);

        return BattleMove.create({
            battleId: new BattleId(move.battleId),
            profileId: new ProfileId(move.profileId),
            move: new MoveVector(Vec2ProtoMapper.toDomain(intent?.move)),
            aim: new AimVector(aim.x, aim.y),
            switchTarget: TargetSwitchProtoMapper.toDomain(intent?.switchTarget),
            fire: intent?.fire ?? false,
            seq: move.seq ?? 0,
        });
    }
}

export default BattleMoveProtoMapper;
