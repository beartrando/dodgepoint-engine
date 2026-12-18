import PickupId from "../value-objects/pickup-id.vo";
import PickupKindEnum from "../enums/pickup-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import Vec2 from "../../common/value-objects/vec2.vo";
import Radius from "../value-objects/radius.vo";
import BonusKindEnum from "../enums/bonus-kind.enum";
import LootContent, {bonusContent} from "../value-objects/loot-content.vo";

export type PickupEntityProps = {
    id: PickupId;
    kind?: PickupKindEnum;
    rarity?: RarityEnum;
    /** Нет — сердце (снимки старого формата). */
    content?: LootContent;
    position: Vec2;
    velocity?: Vec2;
    radius: Radius;
    /** Торможение в полёте, ед/с²; нет или 0 — лежит (TASK-78). */
    deceleration?: number;
};

/**
 * Предмет на арене — лутбокс (DODGEPOINT-37). Содержимое и редкость видны до
 * подбора (DODGEPOINT-38): бонус подбирается наездом, оружие — тапом. Магнит
 * участника тянет лутбокс к себе: velocity — скорость на последнем шаге
 * (для отрисовки), иначе 0.
 *
 * Полёт (TASK-78): бонус сломанного меча вылетает со скоростью velocity и тормозит
 * с deceleration до остановки. Пока летит (isAirborne) — его не подобрать и магнит
 * его не тянет; упал — ничей, подбирает кто угодно.
 */
export class PickupEntity {
    constructor(
        readonly id: PickupId,
        readonly kind: PickupKindEnum,
        readonly rarity: RarityEnum,
        readonly content: LootContent,
        public position: Vec2,
        public velocity: Vec2,
        readonly radius: Radius,
        public deceleration: number = 0,
    ) {
    }

    static create(props: PickupEntityProps): PickupEntity {
        return new PickupEntity(
            props.id,
            props.kind ?? PickupKindEnum.Lootbox,
            props.rarity ?? RarityEnum.Common,
            props.content ?? bonusContent(BonusKindEnum.Heart),
            props.position,
            props.velocity ?? Vec2.zero,
            props.radius,
            props.deceleration ?? 0,
        );
    }

    isAirborne(): boolean {
        return this.deceleration > 0;
    }

    /** Бросить со скоростью velocity; тормозит с deceleration до остановки. */
    launch(velocity: Vec2, deceleration: number): void {
        this.velocity = velocity;
        this.deceleration = velocity.length() > 0 && deceleration > 0 ? deceleration : 0;
    }

    /** Шаг полёта за dt: равнозамедленно, не дальше остановки; в пределах карты. */
    fly(dt: number, map: {clamp(position: Vec2, radius: number): Vec2}): void {
        if (!this.isAirborne() || dt <= 0) {
            return;
        }

        const speed = this.velocity.length();
        const next = Math.max(0, speed - this.deceleration * dt);
        const time = next > 0 ? dt : speed / this.deceleration;
        const travel = (speed + next) / 2 * time;

        if (speed > 0) {
            this.position = map.clamp(this.position.add(this.velocity.scale(travel / speed)), this.radius.value);
        }

        if (next > 0) {
            this.velocity = this.velocity.scale(next / speed);
        } else {
            this.velocity = Vec2.zero;
            this.deceleration = 0;
        }
    }

    /** Сдвинуться к точке to со скоростью speed за dt, не проскакивая её. */
    pullTowards(to: Vec2, speed: number, dt: number): void {
        const offset = to.sub(this.position);
        const distance = offset.length();
        const step = speed * dt;

        if (distance < 1e-9 || dt <= 0) {
            this.velocity = Vec2.zero;
            return;
        }

        this.position = step >= distance ? to : this.position.add(offset.scale(step / distance));
        this.velocity = offset.scale(speed / distance);
    }

    isWeapon(): boolean {
        return this.content.kind === "Weapon";
    }

    stop(): void {
        this.velocity = Vec2.zero;
    }
}

export default PickupEntity;
