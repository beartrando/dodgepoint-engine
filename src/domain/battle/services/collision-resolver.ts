import BattleEntity from "../battle.entity";
import BattleEvent from "../events/battle-event";
import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import ParticipantEntity from "../entities/participant.entity";
import PickupEntity from "../entities/pickup.entity";
import ProjectileHitRule from "../rules/projectile-hit.rule";
import PickupTouchRule from "../rules/pickup-touch.rule";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import LootTable from "./loot-table";
import SwordArena from "./sword-arena";
import {isSwordsContent} from "../value-objects/loot-content.vo";

/**
 * Столкновения шага симуляции: попадания снарядов и лучей, подбор лутбоксов.
 * Снаряд поражает не больше одного участника и после попадания удаляется.
 * Снаряд, пролетевший сквозь неуязвимого участника, продолжает полёт.
 * Луч лазера (DODGEPOINT-38) проходит насквозь и поражает каждого участника
 * не больше одного раза за выстрел.
 * Попадание в щит (DODGEPOINT-37) снаряд гасит, но жизнь не отнимает и в
 * рейтинг не идёт.
 * Лутбокс с бонусом подбирается наездом — бонус сразу действует; с оружием
 * (DODGEPOINT-38) — только если участник тапнул «взять» (hasPickRequest).
 */
export class CollisionResolver {
    /** Кто уже взял оружие на этом шаге — одно оружие за шаг. */
    private readonly tookWeapon = new Set<ParticipantEntity>();

    constructor(
        private readonly projectileHitRule: ProjectileHitRule,
        private readonly pickupTouchRule: PickupTouchRule,
        private readonly lootTable: LootTable,
        /** Мечи (TASK-56); нет — мечи не сталкиваются. */
        private readonly swords?: SwordArena,
    ) {
    }

    resolve(battle: BattleEntity, now: Date, invulnerability: number): BattleEvent[] {
        // Мечи первыми: снаряд, погашенный мечом, игрока уже не заденет.
        const swordEvents = this.swords?.resolve(
            battle,
            (victim, ownerId, damage) => this.damage(battle, victim, ownerId, now, invulnerability, damage),
            now,
        ) ?? [];

        return [
            ...swordEvents,
            ...this.resolveHits(battle, now, invulnerability),
            ...this.resolveBeams(battle, now, invulnerability),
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

            battle.removeProjectile(projectile.id);
            events.push(...this.damage(battle, victim, projectile.ownerId, now, invulnerability, projectile.damage));
        }

        return events;
    }

    private resolveBeams(battle: BattleEntity, now: Date, invulnerability: number): BattleEvent[] {
        const events: BattleEvent[] = [];

        for (const beam of battle.beams) {
            for (const victim of battle.activeParticipants()) {
                if (
                    victim.id.equals(beam.ownerId)
                    || beam.hasHit(victim.id)
                    || victim.isInvulnerable(now)
                    || !beam.touches(victim.position, victim.radius.value)
                ) {
                    continue;
                }

                beam.markHit(victim.id);
                events.push(...this.damage(battle, victim, beam.ownerId, now, invulnerability, beam.damage));
            }
        }

        return events;
    }

    /** Попадание по victim от ownerId: жизни, рейтинг, события. Щит — без последствий. */
    private damage(battle: BattleEntity, victim: ParticipantEntity, ownerId: ProfileId, now: Date, invulnerability: number, amount: number = 1): BattleEvent[] {
        if (!victim.isActive() || victim.isInvulnerable(now) || !victim.hit(now, invulnerability, amount)) {
            return [];
        }

        // Рейтинг (DODGEPOINT-19): входящее — цели; исходящее и выбивание — автору
        // выстрела, если он ещё в битве (вышел или выбыл — его часть не засчитывается).
        const owner = battle.participant(ownerId);
        const ownerInRating = owner !== null && owner.isActive() && !owner.id.equals(victim.id);

        victim.score = victim.score.withHitTaken();

        if (ownerInRating) {
            owner.score = owner.score.withHitDealt();

            if (!victim.isActive()) {
                owner.score = owner.score.withElimination();
            }
        }

        const events: BattleEvent[] = [{
            type: BattleEventTypeEnum.ParticipantHit,
            profileId: victim.id,
            ownerId,
            livesLeft: victim.lives.value,
        }];

        if (!victim.isActive()) {
            events.push({type: BattleEventTypeEnum.ParticipantEliminated, profileId: victim.id, ownerId});
        }

        return events;
    }

    private resolvePickups(battle: BattleEntity, now: Date): BattleEvent[] {
        const events: BattleEvent[] = [];

        this.tookWeapon.clear();

        for (const pickup of [...battle.pickups]) {
            const collector = this.collector(battle, pickup);

            if (!collector) {
                continue;
            }

            const content = pickup.content;

            if (content.kind === "Weapon") {
                // Spin Sword Arena (TASK-60): любое оружие — мечи.
                this.lootTable.equip(collector, content.pattern, pickup.rarity, isSwordsContent(content) || battle.swordsOnly());
                this.tookWeapon.add(collector);
            } else {
                this.lootTable.apply(collector, content.bonus, pickup.rarity, now);
                battle.changeArena(this.lootTable.arenaChange(content.bonus, pickup.rarity));
            }

            battle.removePickup(pickup.id);

            events.push({
                type: BattleEventTypeEnum.PickupCollected,
                profileId: collector.id,
                pickupId: pickup.id,
                content,
                rarity: pickup.rarity,
            });
        }

        return events;
    }

    /**
     * Кто подбирает лутбокс: касающийся участник. Оружие тоже берётся касанием, тап не
     * нужен (TASK-55); касается нескольких — за шаг берёт одно, ближайшее.
     */
    private collector(battle: BattleEntity, pickup: PickupEntity): ParticipantEntity | null {
        // Летящий бонус сломанного меча не подобрать, пока не упадёт (TASK-78).
        if (pickup.isAirborne()) {
            return null;
        }

        const touching = battle.participants.filter(p => this.pickupTouchRule.calculate(p, pickup));

        if (!pickup.isWeapon()) {
            return touching[0] ?? null;
        }

        return touching.find(p => !this.tookWeapon.has(p) && this.isNearestWeapon(battle, p, pickup)) ?? null;
    }

    private isNearestWeapon(battle: BattleEntity, participant: ParticipantEntity, pickup: PickupEntity): boolean {
        const distance = participant.position.distanceTo(pickup.position);

        return !battle.pickups.some(other =>
            other !== pickup
            && other.isWeapon()
            && this.pickupTouchRule.calculate(participant, other)
            && participant.position.distanceTo(other.position) < distance);
    }
}

export default CollisionResolver;
