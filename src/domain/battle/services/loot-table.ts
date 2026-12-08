import BonusKindEnum from "../enums/bonus-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import WeaponRoleEnum from "../enums/weapon-role.enum";
import AbilitySlotEnum from "../enums/ability-slot.enum";
import ParticipantEntity from "../entities/participant.entity";
import ActiveEffect from "../value-objects/active-effect.vo";
import WeaponLoadout from "../value-objects/weapon-loadout.vo";
import LootContent, {bonusContent, weaponContent} from "../value-objects/loot-content.vo";
import {BonusConfig} from "../config/config";
import RandomSource from "./random-source";

export type LootConfig = {
    rarity: Record<RarityEnum, number>;
    bonuses: Record<BonusKindEnum, BonusConfig>;
    /** Веса содержимого: бонус, основное оружие, второстепенное (DODGEPOINT-38). */
    content: {bonus: number; primary: number; secondary: number};
};

/** Веса паттернов оружия в лутбоксах. */
export type PatternWeights = Record<WeaponPatternEnum, {weight: number}>;

/**
 * Лутбоксы (DODGEPOINT-37, DODGEPOINT-38): редкость и содержимое выбираются при
 * появлении (по весам) и видны до подбора.
 *  - Бонус сразу действует: сердце восстанавливает жизни (не выше максимума),
 *    остальные — временные эффекты участника.
 *  - Оружие встаёт основным или в слот второстепенного (ParticipantEntity.equipSecondary).
 */
export class LootTable {
    constructor(
        private readonly random: RandomSource,
        private readonly config: LootConfig,
        private readonly maxLives: number,
        private readonly patterns: PatternWeights = {} as PatternWeights,
    ) {
    }

    rollRarity(): RarityEnum {
        return this.pick(this.config.rarity) ?? RarityEnum.Common;
    }

    rollContent(): LootContent {
        const category = this.pick({
            bonus: this.config.content.bonus,
            primary: this.config.content.primary,
            secondary: this.config.content.secondary,
        });
        const pattern = category === "bonus" || category === null ? null : this.rollPattern();

        if (!pattern) {
            return bonusContent(this.rollBonus());
        }

        return weaponContent(pattern, category === "primary" ? WeaponRoleEnum.Primary : WeaponRoleEnum.Secondary);
    }

    rollBonus(): BonusKindEnum {
        return this.pick(this.weights(this.config.bonuses)) ?? BonusKindEnum.Heart;
    }

    rollPattern(): WeaponPatternEnum | null {
        return this.pick(this.weights(this.patterns));
    }

    /**
     * Сдвиг стены от бонуса арены (DODGEPOINT-39), ед: «шире» +, «уже» −;
     * остальные бонусы — 0.
     */
    arenaChange(bonus: BonusKindEnum, rarity: RarityEnum): number {
        if (bonus !== BonusKindEnum.ArenaGrow && bonus !== BonusKindEnum.ArenaShrink) {
            return 0;
        }

        const strength = this.config.bonuses[bonus].strength[rarity];

        return bonus === BonusKindEnum.ArenaGrow ? strength : -strength;
    }

    /** Бонус редкости rarity сразу действует на участника. */
    apply(participant: ParticipantEntity, bonus: BonusKindEnum, rarity: RarityEnum, now: Date): void {
        const config = this.config.bonuses[bonus];
        const strength = config.strength[rarity];

        if (bonus === BonusKindEnum.Heart || config.duration <= 0) {
            if (bonus === BonusKindEnum.Heart) {
                participant.restoreLives(strength, this.maxLives);
            }
            return;
        }

        participant.addEffect(ActiveEffect.create({
            kind: bonus,
            rarity,
            strength,
            until: new Date(now.getTime() + config.duration * 1000),
            charges: bonus === BonusKindEnum.Shield ? Math.max(1, Math.round(strength)) : 0,
        }), now);
    }

    /** Оружие в руки: основное — вместо основного; второстепенное — возвращает заменённый слот. */
    equip(participant: ParticipantEntity, pattern: WeaponPatternEnum, role: WeaponRoleEnum, rarity: RarityEnum, now: Date): AbilitySlotEnum | null {
        const weapon = WeaponLoadout.create(pattern, rarity);

        if (role === WeaponRoleEnum.Primary) {
            participant.equipPrimary(weapon);

            return null;
        }

        return participant.equipSecondary(weapon, now);
    }

    private weights<K extends string>(source: Record<K, {weight: number}>): Record<K, number> {
        return Object.fromEntries(
            Object.entries(source).map(([key, value]) => [key, (value as {weight: number}).weight]),
        ) as Record<K, number>;
    }

    /** Ключ по весам; все веса ≤ 0 — null. */
    private pick<K extends string>(weights: Record<K, number>): K | null {
        const entries = (Object.entries(weights) as Array<[K, number]>).filter(([, w]) => w > 0);
        const total = entries.reduce((sum, [, w]) => sum + w, 0);

        if (total <= 0) {
            return null;
        }

        let roll = this.random.next() * total;

        for (const [key, weight] of entries) {
            roll -= weight;
            if (roll < 0) {
                return key;
            }
        }

        return entries[entries.length - 1][0];
    }
}

export default LootTable;
