import BattleEntity from "../../../domain/battle/battle.entity";
import StatusMapper from "./battle/status.cache.mapper";
import BattlePlayerIds from "../../../domain/battle/value-objects/battle-player-ids.vo";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import BattleMap from "../../../domain/battle/value-objects/battle-map.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import Vec2 from "../../../domain/common/value-objects/vec2.vo";
import ParticipantEntity from "../../../domain/battle/entities/participant.entity";
import ParticipantScore from "../../../domain/battle/value-objects/participant-score.vo";
import ProjectileEntity from "../../../domain/battle/entities/projectile.entity";
import PickupEntity from "../../../domain/battle/entities/pickup.entity";
import ParticipantStateEnum from "../../../domain/battle/enums/participant-state.enum";
import WeaponKindEnum from "../../../domain/battle/enums/weapon-kind.enum";
import PickupKindEnum from "../../../domain/battle/enums/pickup-kind.enum";
import AbilityKindEnum from "../../../domain/battle/enums/ability-kind.enum";
import AbilitySlotEnum from "../../../domain/battle/enums/ability-slot.enum";
import BonusKindEnum from "../../../domain/battle/enums/bonus-kind.enum";
import RarityEnum from "../../../domain/battle/enums/rarity.enum";
import Ability from "../../../domain/battle/value-objects/ability.vo";
import ActiveEffect from "../../../domain/battle/value-objects/active-effect.vo";
import ParticipantFactory from "../../../domain/battle/services/participant-factory";
import Radius from "../../../domain/battle/value-objects/radius.vo";
import Lives from "../../../domain/battle/value-objects/lives.vo";
import Weapon from "../../../domain/battle/value-objects/weapon.vo";
import AimVector from "../../../domain/battle/value-objects/aim-vector.vo";
import MoveVector from "../../../domain/battle/value-objects/move-vector.vo";
import Intent from "../../../domain/battle/value-objects/intent.vo";
import Trajectory from "../../../domain/battle/value-objects/trajectory.vo";
import ProjectileId from "../../../domain/battle/value-objects/projectile-id.vo";
import PickupId from "../../../domain/battle/value-objects/pickup-id.vo";
import domainBattleConfig from "../../../domain/battle/config/config";

type Vec2Cache = { x: number; y: number };

type IntentCache = {
    move: Vec2Cache;
    aim: Vec2Cache;
    receivedAt: string;
    expiresAt: string;
};

type ParticipantCache = {
    id: string;
    state: string;
    connected: boolean;
    disconnectedAt?: string | null;
    lastSeenAt?: string | null;
    position: Vec2Cache;
    velocity: Vec2Cache;
    radius: number;
    lives: number;
    invulnerableUntil: string | null;
    weapon: string;
    targetId: string | null;
    aim: Vec2Cache;
    autoFireReadyAt: string;
    /** Нет в снимках старого формата → способности по раскладке слотов с пустыми шкалами. */
    abilities?: Array<{ slot: string; kind: string; charge: number }>;
    effects?: Array<{ kind: string; rarity: string; strength: number; until: string; charges: number }>;
    intent: IntentCache | null;
    /** Нет в снимках старого формата → 0. */
    lastIntentSeq?: number;
    score?: { hitsDealt: number; hitsTaken: number; eliminations: number };
};

type ProjectileCache = {
    id: string;
    ownerId: string;
    weaponKind: string;
    trajectory: { start: Vec2Cache; control: Vec2Cache; end: Vec2Cache };
    speed: number;
    radius: number;
    spawnedAt: string;
    lifetime: number;
    travelled: number;
    previousTravelled: number;
};

type PickupCache = {
    id: string;
    /** Старый формат: "ExtraLife" → лутбокс. */
    kind: string;
    rarity?: string;
    position: Vec2Cache;
    velocity?: Vec2Cache;
    radius: number;
};

export interface BattleCacheObject {
    id: string;
    playerIds: string[];
    /** Нет в снимках старого формата. */
    botIds?: string[];
    status: string;
    /** radius — текущий радиус стены (сужение арены); нет в снимках старого формата. */
    map: { width: number; height: number; radius?: number };
    participants: ParticipantCache[];
    /** Нет в снимках старого формата. */
    pending?: Array<{ id: string; admittedAt: string }>;
    projectiles: ProjectileCache[];
    pickups: PickupCache[];
    createdAt: string;
    finishedAt: string | null;
    sequence: number;
    nextPickupAt: string | null;
    pickupTarget?: number;
    lastEliminationAt?: string | null;
}

const vec = (v: Vec2): Vec2Cache => ({x: v.x, y: v.y});
const toVec = (v: Vec2Cache): Vec2 => new Vec2(v.x, v.y);
const date = (value: string | null): Date | null => (value ? new Date(value) : null);

/** Полная сериализация агрегата Battle для Redis. */
export class BattleCacheMapper {

    static toPersistence(battle: BattleEntity): BattleCacheObject {
        return {
            id: battle.id.value,
            playerIds: battle.playerIds.value.map(id => id.value),
            botIds: battle.botIds.map(id => id.value),
            status: StatusMapper.toPersistence(battle.status),
            map: {width: battle.map.width, height: battle.map.height, radius: battle.map.radius},
            participants: battle.participants.map(p => ({
                id: p.id.value,
                state: p.state,
                connected: p.connected,
                disconnectedAt: p.disconnectedAt?.toISOString() ?? null,
                lastSeenAt: p.lastSeenAt?.toISOString() ?? null,
                position: vec(p.position),
                velocity: vec(p.velocity),
                radius: p.radius.value,
                lives: p.lives.value,
                invulnerableUntil: p.invulnerableUntil?.toISOString() ?? null,
                weapon: p.weapon.kind,
                targetId: p.targetId?.value ?? null,
                aim: {x: p.aim.x, y: p.aim.y},
                autoFireReadyAt: p.autoFireReadyAt.toISOString(),
                abilities: p.abilities.map(a => ({slot: a.slot, kind: a.kind, charge: a.charge})),
                effects: p.effects.map(e => ({
                    kind: e.kind,
                    rarity: e.rarity,
                    strength: e.strength,
                    until: e.until.toISOString(),
                    charges: e.charges,
                })),
                lastIntentSeq: p.lastIntentSeq,
                score: {hitsDealt: p.score.hitsDealt, hitsTaken: p.score.hitsTaken, eliminations: p.score.eliminations},
                intent: p.intent
                    ? {
                        move: vec(p.intent.move.value),
                        aim: {x: p.intent.aim.x, y: p.intent.aim.y},
                        receivedAt: p.intent.receivedAt.toISOString(),
                        expiresAt: p.intent.expiresAt.toISOString(),
                    }
                    : null,
            })),
            pending: battle.pending.map(p => ({id: p.id.value, admittedAt: p.admittedAt.toISOString()})),
            projectiles: battle.projectiles.map(p => ({
                id: p.id.value,
                ownerId: p.ownerId.value,
                weaponKind: p.weaponKind,
                trajectory: {
                    start: vec(p.trajectory.start),
                    control: vec(p.trajectory.control),
                    end: vec(p.trajectory.end),
                },
                speed: p.speed,
                radius: p.radius.value,
                spawnedAt: p.spawnedAt.toISOString(),
                lifetime: p.lifetime,
                travelled: p.travelled,
                previousTravelled: p.previousTravelled,
            })),
            pickups: battle.pickups.map(p => ({
                id: p.id.value,
                kind: p.kind,
                rarity: p.rarity,
                position: vec(p.position),
                velocity: vec(p.velocity),
                radius: p.radius.value,
            })),
            createdAt: battle.createdAt.toISOString(),
            finishedAt: battle.finishedAt?.toISOString() ?? null,
            sequence: battle.sequence,
            nextPickupAt: battle.nextPickupAt?.toISOString() ?? null,
            pickupTarget: battle.pickupTarget,
            lastEliminationAt: battle.lastEliminationAt?.toISOString() ?? null,
        };
    }

    static toDomain(battle: BattleCacheObject): BattleEntity {
        return BattleEntity.create({
            id: new BattleId(battle.id),
            playerIds: new BattlePlayerIds(battle.playerIds.map(id => new ProfileId(id))),
            botIds: (battle.botIds ?? []).map(id => new ProfileId(id)),
            status: StatusMapper.toDomain(battle.status),
            map: BattleMap.create(battle.map.width, battle.map.height, battle.map.radius),
            participants: battle.participants.map(p => ParticipantEntity.create({
                id: new ProfileId(p.id),
                state: p.state as ParticipantStateEnum,
                connected: p.connected,
                disconnectedAt: date(p.disconnectedAt ?? null),
                lastSeenAt: date(p.lastSeenAt ?? null),
                position: toVec(p.position),
                velocity: toVec(p.velocity),
                radius: new Radius(p.radius),
                lives: new Lives(p.lives),
                invulnerableUntil: date(p.invulnerableUntil),
                weapon: Weapon.of(p.weapon as WeaponKindEnum, domainBattleConfig.weapons),
                targetId: p.targetId ? new ProfileId(p.targetId) : null,
                aim: new AimVector(p.aim.x, p.aim.y),
                autoFireReadyAt: new Date(p.autoFireReadyAt),
                abilities: p.abilities
                    ? p.abilities.map(a => Ability.create(a.slot as AbilitySlotEnum, a.kind as AbilityKindEnum, a.charge))
                    : ParticipantFactory.abilities(domainBattleConfig),
                effects: (p.effects ?? []).map(e => ActiveEffect.create({
                    kind: e.kind as BonusKindEnum,
                    rarity: e.rarity as RarityEnum,
                    strength: e.strength,
                    until: new Date(e.until),
                    charges: e.charges,
                })),
                lastIntentSeq: p.lastIntentSeq ?? 0,
                score: ParticipantScore.of(p.score),
                intent: p.intent
                    ? Intent.create({
                        move: new MoveVector(toVec(p.intent.move)),
                        aim: new AimVector(p.intent.aim.x, p.intent.aim.y),
                        receivedAt: new Date(p.intent.receivedAt),
                        expiresAt: new Date(p.intent.expiresAt),
                    })
                    : null,
            })),
            pending: (battle.pending ?? []).map(p => ({id: new ProfileId(p.id), admittedAt: new Date(p.admittedAt)})),
            projectiles: battle.projectiles.map(p => ProjectileEntity.create({
                id: new ProjectileId(p.id),
                ownerId: new ProfileId(p.ownerId),
                weaponKind: p.weaponKind as WeaponKindEnum,
                trajectory: Trajectory.create(
                    toVec(p.trajectory.start),
                    toVec(p.trajectory.control),
                    toVec(p.trajectory.end),
                ),
                speed: p.speed,
                radius: new Radius(p.radius),
                spawnedAt: new Date(p.spawnedAt),
                lifetime: p.lifetime,
                travelled: p.travelled,
                previousTravelled: p.previousTravelled,
            })),
            pickups: battle.pickups.map(p => PickupEntity.create({
                id: new PickupId(p.id),
                kind: PickupKindEnum.Lootbox,
                rarity: (p.rarity as RarityEnum | undefined) ?? RarityEnum.Common,
                position: toVec(p.position),
                velocity: p.velocity ? toVec(p.velocity) : undefined,
                radius: new Radius(p.radius),
            })),
            createdAt: new Date(battle.createdAt),
            finishedAt: date(battle.finishedAt),
            sequence: battle.sequence,
            nextPickupAt: date(battle.nextPickupAt),
            pickupTarget: battle.pickupTarget,
            lastEliminationAt: date(battle.lastEliminationAt ?? null),
        });
    }
}

export default BattleCacheMapper;
