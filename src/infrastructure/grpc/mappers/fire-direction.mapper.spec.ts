import * as battleProto from "../../../contracts/proto/battle";
import * as engineProto from "../../../contracts/proto/engine";
import BattleMoveProtoMapper from "./battle-move.proto.mapper";
import BattleProtoMapper from "./battle.proto.mapper";
import BattleCacheMapper from "../../cache/mappers/battle.cache.mapper";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../../domain/battle/value-objects/battle-player-ids.vo";
import ParticipantEntity from "../../../domain/battle/entities/participant.entity";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import Vec2 from "../../../domain/common/value-objects/vec2.vo";
import Radius from "../../../domain/battle/value-objects/radius.vo";
import Lives from "../../../domain/battle/value-objects/lives.vo";
import Weapon from "../../../domain/battle/value-objects/weapon.vo";
import WeaponKindEnum from "../../../domain/battle/enums/weapon-kind.enum";
import AimVector from "../../../domain/battle/value-objects/aim-vector.vo";
import Intent from "../../../domain/battle/value-objects/intent.vo";
import MoveVector from "../../../domain/battle/value-objects/move-vector.vo";
import domainBattleConfig from "../../../domain/battle/config/config";

/** Направление стрельбы правым стиком (TASK-57): proto ↔ домен, Redis, снимок. */

const NOW = new Date("2026-01-01T00:00:00.000Z");
const LATER = new Date("2026-01-01T00:00:01.000Z");

const battle = (aim: AimVector) => {
    const entity = BattleEntity.create({id: new BattleId("b1"), playerIds: new BattlePlayerIds([new ProfileId("me")])});

    entity.participants.push(ParticipantEntity.create({
        id: new ProfileId("me"),
        position: new Vec2(10, 10),
        radius: new Radius(18),
        lives: new Lives(5),
        weapon: Weapon.of(WeaponKindEnum.Basic, domainBattleConfig.weapons),
        aim,
        intent: Intent.create({move: MoveVector.zero, aim, receivedAt: NOW, expiresAt: LATER}),
    }));

    return entity;
};

describe("Направление стрельбы (TASK-57): маппинг", () => {
    it("BattleIntent.fire_direction → домен; нет поля — автоприцел", () => {
        const move = (fireDirection?: battleProto.Vec2) => BattleMoveProtoMapper.toDomain(engineProto.BattleMove.create({
            battleId: "b1",
            profileId: "me",
            intent: battleProto.BattleIntent.create({aim: {x: 0.5, y: 0}, fireDirection}),
        }));

        expect(move({x: 0, y: -1}).aim.fire).toEqual(new Vec2(0, -1));
        expect(move({x: 0, y: -1}).aim.isDirected).toBe(true);
        expect(move().aim.isDirected).toBe(false);
        expect(move().aim.x).toBe(0.5);
    });

    it("переживает Redis у участника и в намерении; старый снимок без поля — автоприцел", () => {
        const cached = BattleCacheMapper.toPersistence(battle(new AimVector(0, 0, new Vec2(0.6, -0.8))));
        const restored = BattleCacheMapper.toDomain(cached).participants[0];

        expect(restored.aim.fire).toEqual(new Vec2(0.6, -0.8));
        expect(restored.intent!.aim.fire).toEqual(new Vec2(0.6, -0.8));

        const old = {...cached, participants: [{...cached.participants[0], aim: {x: 0.3, y: 0}}]};
        expect(BattleCacheMapper.toDomain(old).participants[0].aim).toMatchObject({x: 0.3, isDirected: false});
    });

    it("уходит в снимок BattleParticipant.fire_direction", () => {
        const proto = BattleProtoMapper.toProto(battle(new AimVector(0, 0, new Vec2(-1, 0))), NOW);

        expect(proto.participants[0].fireDirection).toEqual({x: -1, y: 0});
    });
});
