import BattleEntity from "../battle.entity";
import PickupEntity from "../entities/pickup.entity";
import PickupKindEnum from "../enums/pickup-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import BonusKindEnum from "../enums/bonus-kind.enum";
import LootContent, {bonusContent} from "../value-objects/loot-content.vo";
import Radius from "../value-objects/radius.vo";
import SpawnPointResolver from "./spawn-point-resolver";
import RandomSource from "./random-source";

export type PickupSpawnConfig = {
    /** Интервал появления, с. 0 — бонусы не появляются. */
    spawnInterval: number;
    /** Вероятность появления в очередной интервал (0..1); нет — 1. */
    spawnChance?: number;
    /** Целевое число бонусов в начале битвы. */
    targetStart: number;
    /** Нижняя граница целевого числа. */
    targetMin: number;
    /** Верхняя граница целевого числа. 0 — бонусы не появляются. */
    targetMax: number;
    /** На сколько растёт цель за каждое окончательное выбывание. */
    eliminationStep: number;
    /** Сколько секунд без выбываний цель держится, прежде чем начать убывать. */
    decayDelay: number;
    /** На сколько убывает цель в секунду после decayDelay без выбываний. */
    decay: number;
    radius: number;
    spawnMinDistance: number;
};

/** Редкость и содержимое нового лутбокса (LootTable). */
export type LootRoller = { rollRarity(): RarityEnum; rollContent(swordsOnly?: boolean): LootContent };

/**
 * Появление лутбоксов (DODGEPOINT-37) с адаптивным целевым числом на карте.
 * Редкость и содержимое — по весам (LootRoller); в очередной интервал лутбокс
 * появляется с вероятностью spawnChance.
 *
 * Цель растёт на eliminationStep за каждое окончательное выбывание (умирают часто —
 * жизней больше) и убывает на decay в секунду, если никто не выбывал дольше decayDelay
 * (умирают редко — жизней меньше). Новый бонус появляется раз в spawnInterval, пока
 * бонусов на карте меньше цели; лишние не убираются — их просто подбирают.
 */
export class PickupSpawner {
    constructor(
        private readonly spawnPointResolver: SpawnPointResolver,
        private readonly config: PickupSpawnConfig,
        private readonly loot: LootRoller = {
            rollRarity: () => RarityEnum.Common,
            rollContent: () => bonusContent(BonusKindEnum.Heart),
        },
        private readonly random: RandomSource = {next: () => 0},
    ) {
    }

    isEnabled(): boolean {
        return this.config.spawnInterval > 0 && this.config.targetMax > 0;
    }

    /** Начало битвы: стартовая цель, отсчёт затухания с now, первое появление. */
    start(battle: BattleEntity, now: Date): void {
        battle.pickupTarget = this.clamp(this.config.targetStart);
        battle.lastEliminationAt = now;
        this.schedule(battle, now);
    }

    /** Запланировать следующее появление от момента now. */
    schedule(battle: BattleEntity, now: Date): void {
        battle.nextPickupAt = this.isEnabled()
            ? new Date(now.getTime() + this.config.spawnInterval * 1000)
            : null;
    }

    /** Пересчитать цель за шаг dt, на котором выбыло eliminations участников. */
    adapt(battle: BattleEntity, now: Date, dt: number, eliminations: number): void {
        if (eliminations > 0) {
            battle.pickupTarget = this.clamp(battle.pickupTarget + eliminations * this.config.eliminationStep);
            battle.lastEliminationAt = now;

            return;
        }

        const quietSince = battle.lastEliminationAt ?? battle.createdAt;
        const quiet = (now.getTime() - quietSince.getTime()) / 1000;

        if (quiet >= this.config.decayDelay) {
            battle.pickupTarget = this.clamp(battle.pickupTarget - this.config.decay * dt);
        }
    }

    spawnDue(battle: BattleEntity, now: Date): void {
        if (!battle.nextPickupAt || now.getTime() < battle.nextPickupAt.getTime()) {
            return;
        }

        const chance = this.config.spawnChance ?? 1;

        if (battle.pickups.length < Math.floor(battle.pickupTarget) && (chance >= 1 || this.random.next() < chance)) {
            const occupied = battle.activeParticipants().map(p => p.position);

            battle.addPickup(PickupEntity.create({
                id: battle.nextPickupId(),
                kind: PickupKindEnum.Lootbox,
                rarity: this.loot.rollRarity(),
                content: this.loot.rollContent(battle.swordsOnly()),
                position: this.spawnPointResolver.resolve(
                    battle.map,
                    occupied,
                    this.config.spawnMinDistance,
                    this.config.radius,
                ),
                radius: new Radius(this.config.radius),
            }));
        }

        this.schedule(battle, now);
    }

    private clamp(target: number): number {
        const min = Math.min(this.config.targetMin, this.config.targetMax);

        return Math.max(min, Math.min(this.config.targetMax, target));
    }
}

export default PickupSpawner;
