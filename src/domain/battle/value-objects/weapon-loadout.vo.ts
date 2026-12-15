import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import RarityEnum from "../enums/rarity.enum";
import WeaponTypeEnum from "../enums/weapon-type.enum";

/**
 * Оружие в руках участника (DODGEPOINT-38): паттерн стрельбы и редкость.
 * Базовые характеристики снаряда (скорость, время жизни) — у Weapon участника,
 * паттерн задаёт, сколько снарядов и как они летят, редкость — радиус поражения.
 */
export class WeaponLoadout {
    private constructor(
        readonly pattern: WeaponPatternEnum,
        readonly rarity: RarityEnum,
        readonly type: WeaponTypeEnum = WeaponTypeEnum.Shooting,
    ) {
    }

    static create(pattern: WeaponPatternEnum, rarity: RarityEnum = RarityEnum.Common): WeaponLoadout {
        return new WeaponLoadout(pattern, rarity);
    }

    /** Мечи (TASK-56): один вид, без паттерна и редкости. */
    static swords(): WeaponLoadout {
        return new WeaponLoadout(WeaponPatternEnum.Single, RarityEnum.Common, WeaponTypeEnum.Swords);
    }

    isSwords(): boolean {
        return this.type === WeaponTypeEnum.Swords;
    }

    equals(other: WeaponLoadout): boolean {
        return this.pattern === other.pattern && this.rarity === other.rarity && this.type === other.type;
    }
}

export default WeaponLoadout;
