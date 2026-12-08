import * as battleProto from "../../../contracts/proto/battle";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleStatusProtoMapper from "./battle/battle-status.proto.mapper";
import Vec2ProtoMapper from "./battle/vec2.proto.mapper";
import ParticipantStateProtoMapper from "./battle/participant-state.proto.mapper";
import WeaponKindProtoMapper from "./battle/weapon-kind.proto.mapper";
import PickupKindProtoMapper from "./battle/pickup-kind.proto.mapper";
import LootProtoMapper from "./battle/loot.proto.mapper";

export class BattleProtoMapper {
    /**
     * Состояние арены (снимок). Игроки, принятые из matchmaking, но ещё
     * не подключившиеся, не показываются.
     */
    static toProto(battle: BattleEntity, now: Date = new Date()): battleProto.BattleObject {
        return battleProto.BattleObject.create({
            id: battle.id.value,
            status: BattleStatusProtoMapper.toProto(battle.status),
            participants: battle.visibleParticipants().map(p => battleProto.BattleParticipant.create({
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
                lastIntentSeq: p.lastIntentSeq,
                abilities: p.abilities.map(a => battleProto.BattleAbility.create({
                    slot: LootProtoMapper.slot(a.slot),
                    kind: LootProtoMapper.ability(a.kind),
                    charge: a.charge,
                    weapon: LootProtoMapper.weapon(a.weapon),
                })),
                effects: p.effects.filter(e => e.isActive(now)).map(e => battleProto.BattleEffect.create({
                    kind: LootProtoMapper.bonus(e.kind),
                    rarity: LootProtoMapper.rarity(e.rarity),
                    until: e.until,
                    charges: e.charges,
                })),
                primary: LootProtoMapper.weapon(p.primary),
            })),
            projectiles: battle.projectiles.map(p => battleProto.BattleProjectile.create({
                id: p.id.value,
                ownerId: p.ownerId.value,
                weapon: WeaponKindProtoMapper.toProto(p.weaponKind),
                position: Vec2ProtoMapper.toProto(p.position()),
                velocity: Vec2ProtoMapper.toProto(p.velocity()),
                radius: p.radius.value,
                pattern: LootProtoMapper.pattern(p.pattern),
            })),
            pickups: battle.pickups.map(p => battleProto.BattlePickup.create({
                id: p.id.value,
                kind: PickupKindProtoMapper.toProto(p.kind),
                position: Vec2ProtoMapper.toProto(p.position),
                radius: p.radius.value,
                rarity: LootProtoMapper.rarity(p.rarity),
                velocity: Vec2ProtoMapper.toProto(p.velocity),
                bonus: p.content.kind === "Bonus" ? LootProtoMapper.bonus(p.content.bonus) : undefined,
                weapon: p.content.kind === "Weapon" ? LootProtoMapper.pattern(p.content.pattern) : undefined,
                role: p.content.kind === "Weapon" ? LootProtoMapper.role(p.content.role) : undefined,
            })),
            beams: battle.beams.map(b => battleProto.BattleBeam.create({
                id: b.id.value,
                ownerId: b.ownerId.value,
                from: Vec2ProtoMapper.toProto(b.from),
                to: Vec2ProtoMapper.toProto(b.to),
                width: b.width,
                until: b.until,
            })),
            arenaRadius: battle.map.radius,
        });
    }

    /** Свойства битвы для engine.battle_properties. */
    static toProperties(battle: BattleEntity): battleProto.BattleProperties {
        return battleProto.BattleProperties.create({
            id: battle.id.value,
            status: BattleStatusProtoMapper.toProto(battle.status),
            playerIds: battle.playerIds.value.map(id => id.value),
            botIds: battle.botIds.map(id => id.value),
            activePlayerIds: battle.activePlayerIds().map(id => id.value),
            map: battleProto.BattleMap.create({
                width: battle.map.width,
                height: battle.map.height,
            }),
            createdAt: battle.createdAt,
            finishedAt: battle.finishedAt ?? undefined,
            rating: battle.ratedParticipants().map(p => battleProto.BattleRatingRow.create({
                profileId: p.id.value,
                hitsDealt: p.score.hitsDealt,
                hitsTaken: p.score.hitsTaken,
                eliminations: p.score.eliminations,
            })),
        });
    }
}

export default BattleProtoMapper;
