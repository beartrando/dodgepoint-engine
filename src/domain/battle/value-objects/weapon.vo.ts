import WeaponKindEnum from "../enums/weapon-kind.enum";
import {WeaponConfig} from "../config/config";

/**
 * Оружие участника: неизменяемое описание характеристик вида оружия.
 * Готовность к выстрелу хранит участник, интервалы задаёт оружие.
 */
export class Weapon {
    private constructor(
        readonly kind: WeaponKindEnum,
        readonly autoFireInterval: number,
        readonly fireCooldown: number,
        readonly projectileSpeed: number,
        readonly projectileLifetime: number,
        readonly projectileRadius: number,
        readonly maxAimOffset: number,
        readonly maxAcceleration: number,
    ) {
    }

    static of(kind: WeaponKindEnum, weapons: Record<WeaponKindEnum, WeaponConfig>): Weapon {
        const config = weapons[kind];

        if (!config) {
            throw new Error(`Weapon "${kind}" is not configured`);
        }

        return new Weapon(
            kind,
            config.autoFireInterval,
            config.fireCooldown,
            config.projectileSpeed,
            config.projectileLifetime,
            config.projectileRadius,
            config.maxAimOffset,
            config.maxAcceleration,
        );
    }
}

export default Weapon;
