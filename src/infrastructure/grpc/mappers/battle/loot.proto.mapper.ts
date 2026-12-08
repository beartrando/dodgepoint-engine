import * as battleProto from "../../../../contracts/proto/battle";
import BonusKindEnum from "../../../../domain/battle/enums/bonus-kind.enum";
import RarityEnum from "../../../../domain/battle/enums/rarity.enum";
import AbilityKindEnum from "../../../../domain/battle/enums/ability-kind.enum";
import AbilitySlotEnum from "../../../../domain/battle/enums/ability-slot.enum";
import WeaponPatternEnum from "../../../../domain/battle/enums/weapon-pattern.enum";
import WeaponRoleEnum from "../../../../domain/battle/enums/weapon-role.enum";
import WeaponLoadout from "../../../../domain/battle/value-objects/weapon-loadout.vo";

const BONUS: Record<BonusKindEnum, battleProto.BonusKind> = {
    [BonusKindEnum.Heart]: battleProto.BonusKind.BONUS_HEART,
    [BonusKindEnum.Speed]: battleProto.BonusKind.BONUS_SPEED,
    [BonusKindEnum.Charge]: battleProto.BonusKind.BONUS_CHARGE,
    [BonusKindEnum.FireRate]: battleProto.BonusKind.BONUS_FIRE_RATE,
    [BonusKindEnum.Shield]: battleProto.BonusKind.BONUS_SHIELD,
    [BonusKindEnum.Multishot]: battleProto.BonusKind.BONUS_MULTISHOT,
    [BonusKindEnum.Blast]: battleProto.BonusKind.BONUS_BLAST,
    [BonusKindEnum.Magnet]: battleProto.BonusKind.BONUS_MAGNET,
    [BonusKindEnum.ArenaGrow]: battleProto.BonusKind.BONUS_ARENA_GROW,
    [BonusKindEnum.ArenaShrink]: battleProto.BonusKind.BONUS_ARENA_SHRINK,
};

const RARITY: Record<RarityEnum, battleProto.Rarity> = {
    [RarityEnum.Common]: battleProto.Rarity.RARITY_COMMON,
    [RarityEnum.Rare]: battleProto.Rarity.RARITY_RARE,
    [RarityEnum.Epic]: battleProto.Rarity.RARITY_EPIC,
};

const ABILITY: Record<AbilityKindEnum, battleProto.AbilityKind> = {
    [AbilityKindEnum.Weapon]: battleProto.AbilityKind.ABILITY_WEAPON,
};

const PATTERN: Record<WeaponPatternEnum, battleProto.WeaponPattern> = {
    [WeaponPatternEnum.Single]: battleProto.WeaponPattern.PATTERN_SINGLE,
    [WeaponPatternEnum.Spread]: battleProto.WeaponPattern.PATTERN_SPREAD,
    [WeaponPatternEnum.Triple]: battleProto.WeaponPattern.PATTERN_TRIPLE,
    [WeaponPatternEnum.Ring]: battleProto.WeaponPattern.PATTERN_RING,
    [WeaponPatternEnum.Laser]: battleProto.WeaponPattern.PATTERN_LASER,
    [WeaponPatternEnum.RocketSalvo]: battleProto.WeaponPattern.PATTERN_ROCKET_SALVO,
    [WeaponPatternEnum.Double]: battleProto.WeaponPattern.PATTERN_DOUBLE,
    [WeaponPatternEnum.Cross]: battleProto.WeaponPattern.PATTERN_CROSS,
    [WeaponPatternEnum.Spiral]: battleProto.WeaponPattern.PATTERN_SPIRAL,
    [WeaponPatternEnum.Wave]: battleProto.WeaponPattern.PATTERN_WAVE,
};

const ROLE: Record<WeaponRoleEnum, battleProto.WeaponRole> = {
    [WeaponRoleEnum.Primary]: battleProto.WeaponRole.WEAPON_PRIMARY,
    [WeaponRoleEnum.Secondary]: battleProto.WeaponRole.WEAPON_SECONDARY,
};

const SLOT: Record<AbilitySlotEnum, battleProto.AbilitySlot> = {
    [AbilitySlotEnum.Up]: battleProto.AbilitySlot.ABILITY_SLOT_UP,
    [AbilitySlotEnum.Down]: battleProto.AbilitySlot.ABILITY_SLOT_DOWN,
};

/** Способности, бонусы (DODGEPOINT-37) и оружие (DODGEPOINT-38) домен → proto. */
export class LootProtoMapper {
    static bonus(kind: BonusKindEnum): battleProto.BonusKind {
        return BONUS[kind] ?? battleProto.BonusKind.BONUS_KIND_UNKNOWN;
    }

    static rarity(rarity: RarityEnum): battleProto.Rarity {
        return RARITY[rarity] ?? battleProto.Rarity.RARITY_UNKNOWN;
    }

    static ability(kind: AbilityKindEnum): battleProto.AbilityKind {
        return ABILITY[kind] ?? battleProto.AbilityKind.ABILITY_KIND_UNKNOWN;
    }

    static slot(slot: AbilitySlotEnum): battleProto.AbilitySlot {
        return SLOT[slot] ?? battleProto.AbilitySlot.ABILITY_SLOT_UNKNOWN;
    }

    static pattern(pattern: WeaponPatternEnum): battleProto.WeaponPattern {
        return PATTERN[pattern] ?? battleProto.WeaponPattern.WEAPON_PATTERN_UNKNOWN;
    }

    static role(role: WeaponRoleEnum): battleProto.WeaponRole {
        return ROLE[role] ?? battleProto.WeaponRole.WEAPON_ROLE_UNKNOWN;
    }

    static weapon(weapon: WeaponLoadout): battleProto.BattleWeapon {
        return battleProto.BattleWeapon.create({
            pattern: LootProtoMapper.pattern(weapon.pattern),
            rarity: LootProtoMapper.rarity(weapon.rarity),
        });
    }
}

export default LootProtoMapper;
