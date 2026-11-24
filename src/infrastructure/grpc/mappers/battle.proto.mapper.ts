import * as battleProto from "../../../contracts/proto/battle";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleStatusProtoMapper from "./battle/battle-status.proto.mapper";
import Vec2ProtoMapper from "./battle/vec2.proto.mapper";
import ParticipantStateProtoMapper from "./battle/participant-state.proto.mapper";
import WeaponKindProtoMapper from "./battle/weapon-kind.proto.mapper";
import PickupKindProtoMapper from "./battle/pickup-kind.proto.mapper";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../../domain/battle/value-objects/battle-player-ids.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";

export class BattleProtoMapper {
    /** Полное состояние битвы и арены. */
    static toProto(battle: BattleEntity, now: Date = new Date()): battleProto.BattleObject {
        return battleProto.BattleObject.create({
            id: battle.id.value,
            playerIds: battle.playerIds.value.map(id => id.value),
            status: BattleStatusProtoMapper.toProto(battle.status),
            winnerId: battle.winnerId?.value ?? "",
            createdAt: battle.createdAt,
            updatedAt: now,
            finishedAt: battle.finishedAt ?? undefined,
            map: battleProto.BattleMap.create({
                width: battle.map.width,
                height: battle.map.height,
            }),
            participants: battle.participants.map(p => battleProto.BattleParticipant.create({
                profileId: p.id.value,
                state: ParticipantStateProtoMapper.toProto(p.state),
                connected: p.connected,
                position: Vec2ProtoMapper.toProto(p.position),
                velocity: Vec2ProtoMapper.toProto(p.velocity),
                radius: p.radius.value,
                lives: p.lives.value,
                invulnerableUntil: p.isInvulnerable(now) ? (p.invulnerableUntil ?? undefined) : undefined,
                weapon: WeaponKindProtoMapper.toProto(p.weapon.kind),
                targetId: p.targetId?.value ?? "",
                aim: battleProto.Vec2.create({x: p.aim.x, y: p.aim.y}),
            })),
            projectiles: battle.projectiles.map(p => battleProto.BattleProjectile.create({
                id: p.id.value,
                ownerId: p.ownerId.value,
                weapon: WeaponKindProtoMapper.toProto(p.weaponKind),
                position: Vec2ProtoMapper.toProto(p.position()),
                velocity: Vec2ProtoMapper.toProto(p.velocity()),
                radius: p.radius.value,
            })),
            pickups: battle.pickups.map(p => battleProto.BattlePickup.create({
                id: p.id.value,
                kind: PickupKindProtoMapper.toProto(p.kind),
                position: Vec2ProtoMapper.toProto(p.position),
                radius: p.radius.value,
            })),
        });
    }

    /**
     * Битва из matchmaking (Kafka matchmaking.matched / BattleChannel create):
     * берутся только идентификатор, состав участников и статус —
     * мир строится операцией init.
     */
    static toDomain(battle: battleProto.BattleObject): BattleEntity {
        return BattleEntity.create({
            id: new BattleId(battle.id),
            playerIds: new BattlePlayerIds(battle.playerIds.map(id => new ProfileId(id))),
            status: BattleStatusProtoMapper.toDomain(battle.status),
            createdAt: battle.createdAt ?? new Date(),
        });
    }
}

export default BattleProtoMapper;
