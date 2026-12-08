import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import RarityEnum from "../enums/rarity.enum";

/**
 * Оружие в руках участника (DODGEPOINT-38): паттерн стрельбы и редкость.
 * Базовые характеристики снаряда (скорость, время жизни) — у Weapon участника,
 * паттерн задаёт, сколько снарядов и как они летят, редкость — радиус поражения.
 */
export class WeaponLoadout {
    private constructor(
        readonly pattern: WeaponPatternEnum,
        readonly rarity: RarityEnum,
    ) {
    }

    static create(pattern: WeaponPatternEnum, rarity: RarityEnum = RarityEnum.Common): WeaponLoadout {
        return new WeaponLoadout(pattern, rarity);
    }

    equals(other: WeaponLoadout): boolean {
        return this.pattern === other.pattern && this.rarity === other.rarity;
    }
}

export default WeaponLoadout;
