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
};

/**
 * Предмет на арене — лутбокс (DODGEPOINT-37). Содержимое и редкость видны до
 * подбора (DODGEPOINT-38): бонус подбирается наездом, оружие — тапом. Магнит
 * участника тянет лутбокс к себе: velocity — скорость на последнем шаге
 * (для отрисовки), иначе 0.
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
        );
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
