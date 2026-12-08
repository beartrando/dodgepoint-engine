import AbilityKindEnum from "../enums/ability-kind.enum";
import AbilitySlotEnum from "../enums/ability-slot.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import WeaponLoadout from "./weapon-loadout.vo";

/** Скорости шкалы заряда, доли шкалы в секунду (config.ability). */
export type ChargeRates = {
    passiveRate: number;
    passiveCap: number;
    activeRate: number;
    deadZone: number;
};

const DEFAULT_WEAPON = WeaponLoadout.create(WeaponPatternEnum.Single);

/**
 * Способность в слоте участника со шкалой заряда 0..1 (DODGEPOINT-37).
 *
 * Шкала копится сама со скоростью passiveRate, но пассивно — не выше passiveCap;
 * отклонение стика в сторону слота дальше deadZone ускоряет её от passiveRate
 * до activeRate (полное отклонение) и ведёт до 1. Заряд выше passiveCap без
 * стика не убывает. Что именно делает способность, шкале неважно.
 *
 * Способность Weapon (DODGEPOINT-38) стреляет оружием слота (weapon).
 * lastUsedAt — когда слот последний раз стрелял или получил оружие: новое
 * второстепенное оружие заменяет слот, который использовался раньше.
 */
export class Ability {
    private constructor(
        readonly slot: AbilitySlotEnum,
        readonly kind: AbilityKindEnum,
        readonly charge: number,
        readonly weapon: WeaponLoadout,
        readonly lastUsedAt: Date | null,
    ) {
        if (!Number.isFinite(charge) || charge < 0 || charge > 1) {
            throw new Error("Ability charge must be within 0..1");
        }
    }

    static create(
        slot: AbilitySlotEnum,
        kind: AbilityKindEnum = AbilityKindEnum.Weapon,
        charge: number = 0,
        weapon: WeaponLoadout = DEFAULT_WEAPON,
        lastUsedAt: Date | null = null,
    ): Ability {
        return new Ability(slot, kind, Math.max(0, Math.min(1, charge)), weapon, lastUsedAt);
    }

    isReady(): boolean {
        return this.charge >= 1;
    }

    /**
     * Заряд за dt секунд при отклонении стика в сторону слота input (0..1);
     * multiplier — бонус энергии. Готовая (заряд 1) способность ждёт срабатывания.
     */
    charged(dt: number, input: number, rates: ChargeRates, multiplier: number = 1): Ability {
        if (this.isReady() || dt <= 0) {
            return this;
        }

        const rate = Ability.rate(input, rates) * multiplier;
        const active = input > rates.deadZone;
        let charge = this.charge;

        if (active) {
            charge += rate * dt;
        } else if (charge < rates.passiveCap) {
            charge = Math.min(rates.passiveCap, charge + rate * dt);
        }

        return new Ability(this.slot, this.kind, Math.min(1, charge), this.weapon, this.lastUsedAt);
    }

    /** Способность сработала в now: шкала — в 0. */
    fired(now: Date | null = null): Ability {
        return new Ability(this.slot, this.kind, 0, this.weapon, now ?? this.lastUsedAt);
    }

    /** Новое оружие в слоте (заряд сохраняется); получение считается использованием. */
    armed(weapon: WeaponLoadout, now: Date): Ability {
        return new Ability(this.slot, AbilityKindEnum.Weapon, this.charge, weapon, now);
    }

    /** Скорость шкалы при отклонении input: пассивная в мёртвой зоне, дальше — линейно до activeRate. */
    static rate(input: number, rates: ChargeRates): number {
        const deflection = Math.max(0, Math.min(1, input));

        if (deflection <= rates.deadZone) {
            return rates.passiveRate;
        }

        const t = rates.deadZone < 1 ? (deflection - rates.deadZone) / (1 - rates.deadZone) : 1;

        return rates.passiveRate + (rates.activeRate - rates.passiveRate) * t;
    }
}

export default Ability;
