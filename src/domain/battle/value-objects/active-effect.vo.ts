import BonusKindEnum from "../enums/bonus-kind.enum";
import RarityEnum from "../enums/rarity.enum";

/**
 * Действующий временный бонус участника (DODGEPOINT-37). strength — сила по
 * редкости (смысл — у вида бонуса), charges — для щита: сколько попаданий ещё поглотит.
 */
export class ActiveEffect {
    private constructor(
        readonly kind: BonusKindEnum,
        readonly rarity: RarityEnum,
        readonly strength: number,
        readonly until: Date,
        readonly charges: number,
    ) {
    }

    static create(props: {kind: BonusKindEnum; rarity: RarityEnum; strength: number; until: Date; charges?: number}): ActiveEffect {
        return new ActiveEffect(props.kind, props.rarity, props.strength, props.until, props.charges ?? 0);
    }

    isActive(now: Date): boolean {
        if (now.getTime() >= this.until.getTime()) {
            return false;
        }

        return this.kind !== BonusKindEnum.Shield || this.charges > 0;
    }

    /** Щит поглотил попадание. */
    absorbed(): ActiveEffect {
        return new ActiveEffect(this.kind, this.rarity, this.strength, this.until, Math.max(0, this.charges - 1));
    }

    /**
     * Повторный бонус того же вида: сила — большая из двух (щит — заряды
     * складываются), срок — дальний.
     */
    mergedWith(other: ActiveEffect): ActiveEffect {
        const stronger = other.strength >= this.strength ? other : this;
        const until = other.until.getTime() > this.until.getTime() ? other.until : this.until;

        return new ActiveEffect(
            this.kind,
            stronger.rarity,
            stronger.strength,
            until,
            this.kind === BonusKindEnum.Shield ? this.charges + other.charges : 0,
        );
    }
}

export default ActiveEffect;
