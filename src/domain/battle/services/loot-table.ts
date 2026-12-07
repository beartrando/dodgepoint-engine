import BonusKindEnum from "../enums/bonus-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import ParticipantEntity from "../entities/participant.entity";
import ActiveEffect from "../value-objects/active-effect.vo";
import {BonusConfig} from "../config/config";
import RandomSource from "./random-source";

export type LootConfig = {
    rarity: Record<RarityEnum, number>;
    bonuses: Record<BonusKindEnum, BonusConfig>;
};

/** Что выпало из лутбокса. */
export type Bonus = {kind: BonusKindEnum; rarity: RarityEnum};

/**
 * Лутбоксы (DODGEPOINT-37): редкость — при появлении (по весам редкостей), бонус —
 * при подборе (по весам бонусов) и сразу действует: сердце восстанавливает жизни
 * (не выше максимума), остальные — временные эффекты участника.
 */
export class LootTable {
    constructor(
        private readonly random: RandomSource,
        private readonly config: LootConfig,
        private readonly maxLives: number,
    ) {
    }

    rollRarity(): RarityEnum {
        return this.pick(this.config.rarity) ?? RarityEnum.Common;
    }

    rollBonus(): BonusKindEnum {
        const weights = Object.fromEntries(
            Object.entries(this.config.bonuses).map(([kind, bonus]) => [kind, bonus.weight]),
        ) as Record<BonusKindEnum, number>;

        return this.pick(weights) ?? BonusKindEnum.Heart;
    }

    /** Открыть лутбокс редкости rarity участником: выпавший бонус сразу действует. */
    open(participant: ParticipantEntity, rarity: RarityEnum, now: Date): Bonus {
        const bonus = {kind: this.rollBonus(), rarity};

        this.apply(participant, bonus, now);

        return bonus;
    }

    apply(participant: ParticipantEntity, bonus: Bonus, now: Date): void {
        const config = this.config.bonuses[bonus.kind];
        const strength = config.strength[bonus.rarity];

        if (bonus.kind === BonusKindEnum.Heart || config.duration <= 0) {
            if (bonus.kind === BonusKindEnum.Heart) {
                participant.restoreLives(strength, this.maxLives);
            }
            return;
        }

        participant.addEffect(ActiveEffect.create({
            kind: bonus.kind,
            rarity: bonus.rarity,
            strength,
            until: new Date(now.getTime() + config.duration * 1000),
            charges: bonus.kind === BonusKindEnum.Shield ? Math.max(1, Math.round(strength)) : 0,
        }), now);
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
