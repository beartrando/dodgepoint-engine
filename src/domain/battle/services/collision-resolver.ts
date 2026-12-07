import BattleEntity from "../battle.entity";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import ProjectileHitRule from "../rules/projectile-hit.rule";
import PickupTouchRule from "../rules/pickup-touch.rule";
import LootTable from "./loot-table";

/**
 * Столкновения шага симуляции: попадания снарядов и подбор лутбоксов.
 * Снаряд поражает не больше одного участника и после попадания удаляется.
 * Снаряд, пролетевший сквозь неуязвимого участника, продолжает полёт.
 * Попадание в щит (DODGEPOINT-37) снаряд гасит, но жизнь не отнимает и в
 * рейтинг не идёт. Подобранный лутбокс открывается: бонус сразу действует.
 */
export class CollisionResolver {
    constructor(
        private readonly projectileHitRule: ProjectileHitRule,
        private readonly pickupTouchRule: PickupTouchRule,
        private readonly lootTable: LootTable,
    ) {
    }

    resolve(battle: BattleEntity, now: Date, invulnerability: number): BattleEvent[] {
        return [
            ...this.resolveHits(battle, now, invulnerability),
            ...this.resolvePickups(battle, now),
        ];
    }

    private resolveHits(battle: BattleEntity, now: Date, invulnerability: number): BattleEvent[] {
        const events: BattleEvent[] = [];

        for (const projectile of [...battle.projectiles]) {
            const victim = battle.participants.find(
                participant => this.projectileHitRule.calculate(projectile, participant, now),
            );

            if (!victim) {
                continue;
            }

            const damaged = victim.hit(now, invulnerability);
            battle.removeProjectile(projectile.id);

            if (!damaged) {
                continue;
            }

            // Рейтинг (DODGEPOINT-19): входящее — цели; исходящее и выбивание — автору
            // снаряда, если он ещё в битве (вышел или выбыл — его часть не засчитывается).
            const owner = battle.participant(projectile.ownerId);
            const ownerInRating = owner !== null && owner.isActive() && !owner.id.equals(victim.id);

            victim.score = victim.score.withHitTaken();

            if (ownerInRating) {
                owner.score = owner.score.withHitDealt();

                if (!victim.isActive()) {
                    owner.score = owner.score.withElimination();
                }
            }

            events.push({
                type: BattleEventTypeEnum.ParticipantHit,
                profileId: victim.id,
                ownerId: projectile.ownerId,
                livesLeft: victim.lives.value,
            });

            if (!victim.isActive()) {
                events.push({
                    type: BattleEventTypeEnum.ParticipantEliminated,
                    profileId: victim.id,
                });
            }
        }

        return events;
    }

    private resolvePickups(battle: BattleEntity, now: Date): BattleEvent[] {
        const events: BattleEvent[] = [];

        for (const pickup of [...battle.pickups]) {
            const collector = battle.participants.find(
                participant => this.pickupTouchRule.calculate(participant, pickup),
            );

            if (!collector) {
                continue;
            }

            const bonus = this.lootTable.open(collector, pickup.rarity, now);

            battle.removePickup(pickup.id);

            events.push({
                type: BattleEventTypeEnum.PickupCollected,
                profileId: collector.id,
                pickupId: pickup.id,
                bonus: bonus.kind,
                rarity: bonus.rarity,
            });
        }

        return events;
    }
}

export default CollisionResolver;
