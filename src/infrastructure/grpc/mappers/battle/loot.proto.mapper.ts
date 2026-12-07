import * as battleProto from "../../../../contracts/proto/battle";
import BonusKindEnum from "../../../../domain/battle/enums/bonus-kind.enum";
import RarityEnum from "../../../../domain/battle/enums/rarity.enum";
import AbilityKindEnum from "../../../../domain/battle/enums/ability-kind.enum";
import AbilitySlotEnum from "../../../../domain/battle/enums/ability-slot.enum";

const BONUS: Record<BonusKindEnum, battleProto.BonusKind> = {
    [BonusKindEnum.Heart]: battleProto.BonusKind.BONUS_HEART,
    [BonusKindEnum.Speed]: battleProto.BonusKind.BONUS_SPEED,
    [BonusKindEnum.Charge]: battleProto.BonusKind.BONUS_CHARGE,
    [BonusKindEnum.FireRate]: battleProto.BonusKind.BONUS_FIRE_RATE,
    [BonusKindEnum.Shield]: battleProto.BonusKind.BONUS_SHIELD,
    [BonusKindEnum.Multishot]: battleProto.BonusKind.BONUS_MULTISHOT,
    [BonusKindEnum.Blast]: battleProto.BonusKind.BONUS_BLAST,
    [BonusKindEnum.Magnet]: battleProto.BonusKind.BONUS_MAGNET,
};

const RARITY: Record<RarityEnum, battleProto.Rarity> = {
    [RarityEnum.Common]: battleProto.Rarity.RARITY_COMMON,
    [RarityEnum.Rare]: battleProto.Rarity.RARITY_RARE,
    [RarityEnum.Epic]: battleProto.Rarity.RARITY_EPIC,
};

const ABILITY: Record<AbilityKindEnum, battleProto.AbilityKind> = {
    [AbilityKindEnum.Shot]: battleProto.AbilityKind.ABILITY_SHOT,
    [AbilityKindEnum.Volley]: battleProto.AbilityKind.ABILITY_VOLLEY,
};

const SLOT: Record<AbilitySlotEnum, battleProto.AbilitySlot> = {
    [AbilitySlotEnum.Up]: battleProto.AbilitySlot.ABILITY_SLOT_UP,
    [AbilitySlotEnum.Down]: battleProto.AbilitySlot.ABILITY_SLOT_DOWN,
};

/** Способности и бонусы (DODGEPOINT-37) домен → proto. */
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
}

export default LootProtoMapper;
