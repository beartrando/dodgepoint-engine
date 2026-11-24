import ProfileId from "../../profile/value-objects/profile-id.vo";

/**
 * Все участники, когда-либо входившие в битву (состав определяет matchmaking,
 * в идущую битву участники добавляются). Количество движок не ограничивает.
 */
export class BattlePlayerIds {
    constructor(
        readonly value: readonly ProfileId[],
    ) {
        if (value.length < 1) {
            throw new Error("Battle must contain at least one player");
        }

        const unique = new Set(value.map(id => id.value));

        if (unique.size !== value.length) {
            throw new Error("Players must be different");
        }
    }

    with(profileId: ProfileId): BattlePlayerIds {
        return this.includes(profileId) ? this : new BattlePlayerIds([...this.value, profileId]);
    }

    includes(profileId: ProfileId): boolean {
        return this.value.some(id => id.equals(profileId));
    }
}

export default BattlePlayerIds;
