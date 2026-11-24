import * as battleProto from "../../../../contracts/proto/battle";
import Vec2 from "../../../../domain/common/value-objects/vec2.vo";

export class Vec2ProtoMapper {
    static toProto(vec: Vec2): battleProto.Vec2 {
        return battleProto.Vec2.create({x: vec.x, y: vec.y});
    }

    static toDomain(vec: battleProto.Vec2 | undefined): Vec2 {
        if (!vec || !Number.isFinite(vec.x) || !Number.isFinite(vec.y)) {
            return Vec2.zero;
        }

        return new Vec2(vec.x, vec.y);
    }
}

export default Vec2ProtoMapper;
