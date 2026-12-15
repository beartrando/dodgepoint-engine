import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import PickupEntity from "../entities/pickup.entity";
import PickupKindEnum from "../enums/pickup-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import WeaponRoleEnum from "../enums/weapon-role.enum";
import Radius from "../value-objects/radius.vo";
import LootContent, {swordsContent, weaponContent} from "../value-objects/loot-content.vo";
import Vec2 from "../../common/value-objects/vec2.vo";

export type TrainingArmoryConfig = {
    /** От игрока до первого ряда, ед. */
    distance: number;
    /** Между лутбоксами в ряду и между рядами, ед. */
    spacing: number;
    /** Лутбоксов в ряду. */
    perRow: number;
    /** Радиус лутбокса. */
    radius: number;
};

/**
 * Оружейная тренировки (TASK-55): когда игрок входит в тренировочный бой, прямо
 * перед ним (в сторону цели; цели нет — вверх; у стены не помещается — к центру
 * арены) рядами выкладываются лутбоксы со всеми видами оружия. Прежние лутбоксы с оружием убираются — при повторном входе
 * набор не задваивается. Ряды поперёк направления, по perRow в ряду.
 */
export class TrainingArmory {
    constructor(
        private readonly config: TrainingArmoryConfig,
        private readonly patterns: WeaponPatternEnum[] = Object.values(WeaponPatternEnum),
    ) {
    }

    /** Все паттерны стрельбы и мечи (TASK-56); в Spin Sword Arena — только мечи (TASK-60). */
    private contents(swordsOnly: boolean = false): LootContent[] {
        return swordsOnly
            ? [swordsContent()]
            : [...this.patterns.map(pattern => weaponContent(pattern, WeaponRoleEnum.Primary)), swordsContent()];
    }

    place(battle: BattleEntity, player: ParticipantEntity): void {
        for (const pickup of battle.pickups.filter(p => p.isWeapon())) {
            battle.removePickup(pickup.id);
        }

        const target = player.targetId ? battle.participant(player.targetId) : null;
        const toTarget = target ? target.position.sub(player.position) : new Vec2(0, -1);
        const toCenter = battle.map.center.sub(player.position);
        const fits = (positions: Vec2[]) => positions.every(p => battle.map.clamp(p, this.config.radius).equals(p));
        const contents = this.contents(battle.swordsOnly());
        let positions = this.layout(player.position, toTarget, contents.length);

        // У стены ряды в сторону цели не помещаются — к центру арены.
        if (!fits(positions) && !toCenter.isZero()) {
            positions = this.layout(player.position, toCenter, contents.length);
        }

        contents.forEach((content, i) => {
            battle.addPickup(PickupEntity.create({
                id: battle.nextPickupId(),
                kind: PickupKindEnum.Lootbox,
                rarity: RarityEnum.Common,
                content,
                position: battle.map.clamp(positions[i], this.config.radius),
                radius: new Radius(this.config.radius),
            }));
        });
    }

    /** Точки рядов перед from в направлении toward. */
    private layout(from: Vec2, toward: Vec2, count: number): Vec2[] {
        const forward = toward.isZero() ? new Vec2(0, -1) : toward.normalize();
        const side = new Vec2(-forward.y, forward.x);
        const {distance, spacing, perRow} = this.config;

        return Array.from({length: count}, (_, i) => {
            const row = Math.floor(i / perRow);
            const inRow = Math.min(perRow, count - row * perRow);
            const column = i % perRow - (inRow - 1) / 2;

            return from.add(forward.scale(distance + row * spacing)).add(side.scale(column * spacing));
        });
    }
}

export default TrainingArmory;
