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
import BonusKindEnum from "../../../domain/battle/enums/bonus-kind.enum";
import RarityEnum from "../../../domain/battle/enums/rarity.enum";
import ActiveEffect from "../../../domain/battle/value-objects/active-effect.vo";
import ParticipantFactory from "../../../domain/battle/services/participant-factory";
import Radius from "../../../domain/battle/value-objects/radius.vo";
import Lives from "../../../domain/battle/value-objects/lives.vo";
import Weapon from "../../../domain/battle/value-objects/weapon.vo";
import AimVector from "../../../domain/battle/value-objects/aim-vector.vo";
import MoveVector from "../../../domain/battle/value-objects/move-vector.vo";
import Intent from "../../../domain/battle/value-objects/intent.vo";
import ProjectileId from "../../../domain/battle/value-objects/projectile-id.vo";
import PickupId from "../../../domain/battle/value-objects/pickup-id.vo";
import domainBattleConfig from "../../../domain/battle/config/config";
import WeaponPatternEnum from "../../../domain/battle/enums/weapon-pattern.enum";
import WeaponLoadout from "../../../domain/battle/value-objects/weapon-loadout.vo";
import WeaponTypeEnum from "../../../domain/battle/enums/weapon-type.enum";
import SwordEntity from "../../../domain/battle/entities/sword.entity";
import LootContent from "../../../domain/battle/value-objects/loot-content.vo";
import ParticipantLeftReasonEnum from "../../../domain/battle/enums/participant-left-reason.enum";
import WeaponRoleEnum from "../../../domain/battle/enums/weapon-role.enum";
import ProjectileMotion from "../../../domain/battle/value-objects/projectile-motion.vo";
import BeamEntity from "../../../domain/battle/entities/beam.entity";
import BeamId from "../../../domain/battle/value-objects/beam-id.vo";
import GameEnum from "../../../domain/battle/enums/game.enum";

type Vec2Cache = { x: number; y: number };

type WeaponCache = { pattern: string; rarity: string; type?: string };

/** Меч (TASK-56). */
/** touching: id врага → следующий удар, мс (TASK-66); старый формат — массив id. */
type SwordCache = { angle: number; health: number; touching?: Record<string, number> | string[] };

type MotionCache =
    | { kind: "Straight" }
    | { kind: "Wave"; origin: Vec2Cache; heading: Vec2Cache; amplitude: number; wavelength: number; phase: number }
    | { kind: "Spiral"; origin: Vec2Cache; angle: number; radialSpeed: number; angularSpeed: number }
    | { kind: "Homing"; targetId: string | null; turnRate: number };

/** Правый стик; fire (TASK-57) нет в снимках старого формата — автоприцел. */
type AimCache = Vec2Cache & { fire?: Vec2Cache };

type IntentCache = {
    move: Vec2Cache;
    aim: AimCache;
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
    aim: AimCache;
    autoFireReadyAt: string;
    /** Способности до TASK-61: при восстановлении игнорируются. */
    abilities?: Array<{ slot: string; kind: string; charge: number; weapon?: WeaponCache; lastUsedAt?: string | null }>;
    /** Нет до DODGEPOINT-38 → стартовое основное оружие. */
    primary?: WeaponCache;
    pickRequestedUntil?: string | null;
    /** Нет до TASK-58 → null. */
    leftReason?: string | null;
    /** TASK-56; нет — 0 и без мечей. */
    power?: number;
    swords?: SwordCache[];
    effects?: Array<{ kind: string; rarity: string; strength: number; until: string; charges: number }>;
    intent: IntentCache | null;
    /** Нет в снимках старого формата → 0. */
    lastIntentSeq?: number;
    score?: { hitsDealt: number; hitsTaken: number; eliminations: number };
};

/** До DODGEPOINT-38 снаряды хранили траекторию (position нет) — такие не восстанавливаются: живут секунды. */
type ProjectileCache = {
    id: string;
    ownerId: string;
    weaponKind: string;
    pattern?: string;
    position?: Vec2Cache;
    previousPosition?: Vec2Cache;
    velocity?: Vec2Cache;
    motion?: MotionCache;
    age?: number;
    /** TASK-56; нет — 1. */
    damage?: number;
    speed: number;
    radius: number;
    spawnedAt: string;
    lifetime: number;
};

type BeamCache = {
    id: string;
    ownerId: string;
    from: Vec2Cache;
    direction: Vec2Cache;
    length: number;
    width: number;
    until: string;
    offset: number;
    hitIds: string[];
    damage?: number;
};

type PickupCache = {
    id: string;
    /** Старый формат: "ExtraLife" → лутбокс. */
    kind: string;
    rarity?: string;
    position: Vec2Cache;
    velocity?: Vec2Cache;
    radius: number;
    /** Торможение летящего бонуса (TASK-78); нет — лежит. */
    deceleration?: number;
    /** Нет до DODGEPOINT-38 → сердце. */
    content?: LootContent;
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
    /** Нет до DODGEPOINT-38. */
    beams?: BeamCache[];
    /** Сдвиг стены лутбоксами арены; нет до DODGEPOINT-39. */
    arenaOffset?: number;
    arenaPending?: number;
    arenaShownOffset?: number;
    /** Тренировка; нет до TASK-2. */
    training?: boolean;
    /** Игра; нет до TASK-60 — Dodgepoint. */
    game?: GameEnum;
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
const aimCache = (aim: AimVector): AimCache => ({x: aim.x, y: aim.y, fire: {x: aim.fire.x, y: aim.fire.y}});
/** Старый формат (массив id) — удар сразу при следующем шаге. */
const toTouching = (touching: SwordCache["touching"]): Map<string, number> => Array.isArray(touching)
    ? new Map(touching.map(id => [id, 0]))
    : new Map(Object.entries(touching ?? {}));

const toAim = (aim: AimCache): AimVector => new AimVector(aim.x, aim.y, aim.fire ? new Vec2(aim.fire.x, aim.fire.y) : Vec2.zero);
const weaponCache = (w: WeaponLoadout): WeaponCache => ({pattern: w.pattern, rarity: w.rarity, type: w.type});
/** Паттерн из кэша; убранный (Ring, TASK-61) или неизвестный — Single. */
const toPattern = (pattern: string | undefined): WeaponPatternEnum =>
    Object.values(WeaponPatternEnum).includes(pattern as WeaponPatternEnum) ? pattern as WeaponPatternEnum : WeaponPatternEnum.Single;
const isBonus = (kind: string): boolean => Object.values(BonusKindEnum).includes(kind as BonusKindEnum);
const toWeapon = (w: WeaponCache): WeaponLoadout => w.type === WeaponTypeEnum.Swords
    ? WeaponLoadout.swords()
    : WeaponLoadout.create(toPattern(w.pattern), w.rarity as RarityEnum);
/** Лутбокс из кэша жив, если его содержимое ещё есть в игре (TASK-61: нет второстепенного, Ring, «Энергии»). */
const isLiveContent = (content: LootContent | undefined): boolean => !content
    || (content.kind === "Weapon"
        ? content.role === WeaponRoleEnum.Primary && toPattern(content.pattern) === content.pattern
        : isBonus(content.bonus));

const motionCache = (m: ProjectileMotion): MotionCache => {
    switch (m.kind) {
        case "Wave":
            return {...m, origin: vec(m.origin), heading: vec(m.heading)};
        case "Spiral":
            return {...m, origin: vec(m.origin)};
        case "Homing":
            return {...m, targetId: m.targetId?.value ?? null};
        default:
            return {kind: "Straight"};
    }
};

const toMotion = (m: MotionCache | undefined): ProjectileMotion => {
    switch (m?.kind) {
        case "Wave":
            return {...m, origin: toVec(m.origin), heading: toVec(m.heading)};
        case "Spiral":
            return {...m, origin: toVec(m.origin)};
        case "Homing":
            return {...m, targetId: m.targetId ? new ProfileId(m.targetId) : null};
        default:
            return {kind: "Straight"};
    }
};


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
                aim: aimCache(p.aim),
                autoFireReadyAt: p.autoFireReadyAt.toISOString(),
                primary: weaponCache(p.primary),
                pickRequestedUntil: p.pickRequestedUntil?.toISOString() ?? null,
                leftReason: p.leftReason,
                power: p.power,
                swords: p.swords.map(sw => ({angle: sw.angle, health: sw.health, touching: Object.fromEntries(sw.touching)})),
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
                        aim: aimCache(p.intent.aim),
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
                pattern: p.pattern,
                position: vec(p.position()),
                previousPosition: vec(p.lastStep()[0]),
                velocity: vec(p.velocity()),
                motion: motionCache(p.motion),
                age: p.age,
                damage: p.damage,
                speed: p.speed,
                radius: p.radius.value,
                spawnedAt: p.spawnedAt.toISOString(),
                lifetime: p.lifetime,
            })),
            beams: battle.beams.map(b => ({
                id: b.id.value,
                ownerId: b.ownerId.value,
                from: vec(b.from),
                direction: vec(b.direction),
                length: b.length,
                width: b.width,
                until: b.until.toISOString(),
                offset: b.offset,
                hitIds: b.hitIds.map(id => id.value),
                damage: b.damage,
            })),
            pickups: battle.pickups.map(p => ({
                id: p.id.value,
                kind: p.kind,
                rarity: p.rarity,
                position: vec(p.position),
                velocity: vec(p.velocity),
                radius: p.radius.value,
                deceleration: p.deceleration || undefined,
                content: p.content,
            })),
            createdAt: battle.createdAt.toISOString(),
            finishedAt: battle.finishedAt?.toISOString() ?? null,
            sequence: battle.sequence,
            nextPickupAt: battle.nextPickupAt?.toISOString() ?? null,
            pickupTarget: battle.pickupTarget,
            lastEliminationAt: battle.lastEliminationAt?.toISOString() ?? null,
            arenaOffset: battle.arenaOffset,
            arenaPending: battle.arenaPending,
            arenaShownOffset: battle.arenaShownOffset,
            training: battle.training,
            game: battle.game,
        };
    }

    static toDomain(battle: BattleCacheObject): BattleEntity {
        return BattleEntity.create({
            id: new BattleId(battle.id),
            playerIds: new BattlePlayerIds(battle.playerIds.map(id => new ProfileId(id))),
            botIds: (battle.botIds ?? []).map(id => new ProfileId(id)),
            training: battle.training ?? false,
            game: battle.game ?? GameEnum.Dodgepoint,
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
                aim: toAim(p.aim),
                autoFireReadyAt: new Date(p.autoFireReadyAt),
                primary: p.primary ? toWeapon(p.primary) : WeaponLoadout.create(domainBattleConfig.loadout.primary),
                pickRequestedUntil: date(p.pickRequestedUntil ?? null),
                leftReason: (p.leftReason as ParticipantLeftReasonEnum | null | undefined) ?? null,
                power: p.power ?? 0,
                swords: (p.swords ?? []).map(sw => new SwordEntity(sw.angle, sw.health, toTouching(sw.touching))),
                effects: (p.effects ?? []).filter(e => isBonus(e.kind)).map(e => ActiveEffect.create({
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
                        aim: toAim(p.intent.aim),
                        receivedAt: new Date(p.intent.receivedAt),
                        expiresAt: new Date(p.intent.expiresAt),
                    })
                    : null,
            })),
            pending: (battle.pending ?? []).map(p => ({id: new ProfileId(p.id), admittedAt: new Date(p.admittedAt)})),
            projectiles: battle.projectiles.filter(p => p.position && p.velocity).map(p => ProjectileEntity.create({
                id: new ProjectileId(p.id),
                ownerId: new ProfileId(p.ownerId),
                weaponKind: p.weaponKind as WeaponKindEnum,
                pattern: toPattern(p.pattern),
                position: toVec(p.position!),
                previousPosition: p.previousPosition ? toVec(p.previousPosition) : undefined,
                velocity: toVec(p.velocity!),
                motion: toMotion(p.motion),
                age: p.age ?? 0,
                damage: p.damage ?? 1,
                speed: p.speed,
                radius: new Radius(p.radius),
                spawnedAt: new Date(p.spawnedAt),
                lifetime: p.lifetime,
            })),
            beams: (battle.beams ?? []).map(b => BeamEntity.create({
                id: new BeamId(b.id),
                ownerId: new ProfileId(b.ownerId),
                from: toVec(b.from),
                direction: toVec(b.direction),
                length: b.length,
                width: b.width,
                until: new Date(b.until),
                offset: b.offset,
                hitIds: b.hitIds.map(id => new ProfileId(id)),
                damage: b.damage ?? 1,
            })),
            pickups: battle.pickups.filter(p => isLiveContent(p.content)).map(p => PickupEntity.create({
                id: new PickupId(p.id),
                kind: PickupKindEnum.Lootbox,
                rarity: (p.rarity as RarityEnum | undefined) ?? RarityEnum.Common,
                position: toVec(p.position),
                velocity: p.velocity ? toVec(p.velocity) : undefined,
                radius: new Radius(p.radius),
                deceleration: p.deceleration,
                content: p.content,
            })),
            createdAt: new Date(battle.createdAt),
            finishedAt: date(battle.finishedAt),
            sequence: battle.sequence,
            nextPickupAt: date(battle.nextPickupAt),
            pickupTarget: battle.pickupTarget,
            lastEliminationAt: date(battle.lastEliminationAt ?? null),
            arenaOffset: battle.arenaOffset ?? 0,
            arenaPending: battle.arenaPending ?? 0,
            arenaShownOffset: battle.arenaShownOffset ?? 0,
        });
    }
}

export default BattleCacheMapper;
