import BattleEntity from "../battle.entity";
import BattleEvent from "../events/battle-event";
import ParticipantEntity from "../entities/participant.entity";
import SwordEntity from "../entities/sword.entity";
import PickupEntity from "../entities/pickup.entity";
import PickupKindEnum from "../enums/pickup-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import Radius from "../value-objects/radius.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import Vec2 from "../../common/value-objects/vec2.vo";
import BonusKindEnum from "../enums/bonus-kind.enum";
import {bonusContent} from "../value-objects/loot-content.vo";

export type SwordConfig = {
    /** Радиус орбиты, ед. */
    orbit: number;
    /** Хитбокс меча. */
    radius: number;
    health: number;
    /** С нуля до полного здоровья, с; ≤ 0 — не восстанавливается. */
    regenTime: number;
    /** Урон игроку за удар. */
    damage: number;
    /** Удар раз в столько секунд, пока меч касается врага (TASK-66); нет — 0.2. */
    hitInterval?: number;
    /** Оборотов в секунду без стика. */
    speed: number;
    /** Залипание в направлении стика: скорость × (1 − sticky·s·cos). */
    sticky: number;
    /** Хитбокс выпавшего бонуса «усиление». */
    pickupRadius: number;
};

/** Урон участнику victim от ownerId (CollisionResolver.damage). */
export type DamageFn = (victim: ParticipantEntity, ownerId: ProfileId, damage: number) => BattleEvent[];

type Placed = {owner: ParticipantEntity; sword: SwordEntity; position: Vec2};

/**
 * Вращающиеся мечи (TASK-56).
 *
 * Движение: все мечи вращаются в одну сторону (против часовой в координатах арены).
 * Угловая скорость меча зависит от его угла θ относительно направления правого
 * стика φ (aim.fire, длина s 0..1): ω = ω₀ · (1 − sticky · s · cos(θ − φ)) —
 * в сторону стика мечи замедляются и скапливаются (щит), напротив — ускоряются.
 * Здоровье восстанавливается за regenTime с.
 *
 * Столкновения (только с чужим):
 *  - снаряд о меч: снаряд гаснет, меч теряет урон снаряда (1, TASK-65 — пробивания нет;
 *    меч здоровья 2 держит два попадания);
 *  - луч лазера ранит меч на свой урон один раз за выстрел и летит дальше;
 *  - меч о меч: оба теряют меньшее из здоровий — слабый ломается (равные — оба);
 *  - меч о игрока: урон damage сразу при касании и затем каждые hitInterval с, пока
 *    касается (TASK-66); длинный шаг — несколько ударов по числу прошедших интервалов.
 *    Сам меч об игрока не тупится. Бот тренировки (holdsFire) мечами не ранит.
 * Сломанный меч исчезает у владельца (сила −1) и падает бонусом: усиление, скорострельность,
 * мультивыстрел или взрыв (TASK-69).
 */
export class SwordArena {
    /** dropBonus — что падает со сломанного меча (TASK-69); нет — усиление. */
    constructor(
        private readonly config: SwordConfig,
        private readonly dropBonus: () => BonusKindEnum = () => BonusKindEnum.WeaponBoost,
    ) {
    }

    /** Повернуть мечи и восстановить здоровье за dt. */
    spin(battle: BattleEntity, dt: number): void {
        const base = this.config.speed * 2 * Math.PI;
        const regen = this.config.regenTime > 0 ? this.config.health / this.config.regenTime : 0;

        for (const owner of battle.activeParticipants()) {
            if (!owner.swords.length) {
                continue;
            }

            const stick = owner.aim.fire;
            const strength = Math.min(1, stick.length());
            const heading = Math.atan2(stick.y, stick.x);

            for (const sword of owner.swords) {
                const slow = strength > 0 ? this.config.sticky * strength * Math.cos(sword.angle - heading) : 0;

                sword.angle = SwordArena.wrap(sword.angle + base * (1 - slow) * dt);
                sword.health = Math.min(this.config.health, sword.health + regen * dt);
            }
        }
    }

    /** Столкновения мечей; damage — урон игроку. */
    resolve(battle: BattleEntity, damage: DamageFn, now: Date = new Date(0)): BattleEvent[] {
        const placed = this.placed(battle);

        if (!placed.length) {
            return [];
        }

        const broken = new Set<SwordEntity>();

        this.projectiles(battle, placed, broken);
        this.beams(battle, placed, broken);
        this.clashes(placed, broken);

        const events = this.strikes(battle, placed, broken, damage, now.getTime());

        this.drop(battle, placed, broken);

        return events;
    }

    /** Центр меча (для снимка). */
    position(owner: ParticipantEntity, sword: SwordEntity): Vec2 {
        return sword.position(owner.position, this.config.orbit);
    }

    private placed(battle: BattleEntity): Placed[] {
        return battle.activeParticipants().flatMap(owner => owner.swords.map(sword => ({
            owner,
            sword,
            position: this.position(owner, sword),
        })));
    }

    private projectiles(battle: BattleEntity, placed: Placed[], broken: Set<SwordEntity>): void {
        for (const projectile of [...battle.projectiles]) {
            const [from, to] = projectile.lastStep();

            for (const item of placed) {
                if (broken.has(item.sword) || item.owner.id.equals(projectile.ownerId)) {
                    continue;
                }

                if (item.position.distanceToSegment(from, to) > this.config.radius + projectile.radius.value) {
                    continue;
                }

                item.sword.absorb(projectile.damage);

                if (item.sword.isBroken()) {
                    broken.add(item.sword);
                }

                battle.removeProjectile(projectile.id);
                break;
            }
        }
    }

    private beams(battle: BattleEntity, placed: Placed[], broken: Set<SwordEntity>): void {
        for (const beam of battle.beams) {
            for (const item of placed) {
                if (
                    broken.has(item.sword)
                    || item.owner.id.equals(beam.ownerId)
                    || beam.swordHits.has(item.sword)
                    || !beam.touches(item.position, this.config.radius)
                ) {
                    continue;
                }

                beam.swordHits.add(item.sword);
                item.sword.absorb(beam.damage);

                if (item.sword.isBroken()) {
                    broken.add(item.sword);
                }
            }
        }
    }

    private clashes(placed: Placed[], broken: Set<SwordEntity>): void {
        const reach = 2 * this.config.radius;

        for (let i = 0; i < placed.length; i++) {
            for (let j = i + 1; j < placed.length; j++) {
                const a = placed[i];
                const b = placed[j];

                if (
                    a.owner === b.owner
                    || broken.has(a.sword)
                    || broken.has(b.sword)
                    || a.position.distanceTo(b.position) > reach
                ) {
                    continue;
                }

                const blow = Math.min(a.sword.health, b.sword.health);

                a.sword.absorb(blow);
                b.sword.absorb(blow);

                if (a.sword.isBroken()) broken.add(a.sword);
                if (b.sword.isBroken()) broken.add(b.sword);
            }
        }
    }

    private strikes(battle: BattleEntity, placed: Placed[], broken: Set<SwordEntity>, damage: DamageFn, nowMs: number): BattleEvent[] {
        const events: BattleEvent[] = [];
        const intervalMs = Math.max(1, (this.config.hitInterval ?? 0.2) * 1000);

        for (const item of placed) {
            // Бот тренировки (holdsFire, TASK-2) мечами не ранит, как и не стреляет.
            if (broken.has(item.sword) || !item.owner.isActive() || battle.holdsFire(item.owner.id)) {
                continue;
            }

            const touching = new Map<string, number>();

            for (const victim of battle.activeParticipants()) {
                if (
                    victim === item.owner
                    || item.position.distanceTo(victim.position) > this.config.radius + victim.radius.value
                ) {
                    continue;
                }

                // Первое касание — удар сразу; дальше — каждые intervalMs, сколько их прошло.
                let due = item.sword.touching.get(victim.id.value) ?? nowMs;

                while (due <= nowMs && victim.isActive()) {
                    events.push(...damage(victim, item.owner.id, this.config.damage));
                    due += intervalMs;
                }

                touching.set(victim.id.value, due);
            }

            item.sword.touching = touching;
        }

        return events;
    }

    private drop(battle: BattleEntity, placed: Placed[], broken: Set<SwordEntity>): void {
        for (const item of placed) {
            if (!broken.has(item.sword)) {
                continue;
            }

            item.owner.breakSword(item.sword);
            battle.addPickup(PickupEntity.create({
                id: battle.nextPickupId(),
                kind: PickupKindEnum.Lootbox,
                rarity: RarityEnum.Common,
                // Сломанный меч падает бонусом (TASK-69): усиление или бонус стрелка,
                // мечнику любой из них — +1 меч; не лутбокс мечей.
                content: bonusContent(this.dropBonus()),
                position: battle.map.clamp(item.position, 0),
                radius: new Radius(this.config.pickupRadius),
            }));
        }
    }

    private static wrap(angle: number): number {
        const full = 2 * Math.PI;

        return ((angle % full) + full) % full;
    }
}

export default SwordArena;
