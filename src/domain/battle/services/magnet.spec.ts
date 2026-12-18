import Magnet from "./magnet";
import BattleEntity from "../battle.entity";
import BonusKindEnum from "../enums/bonus-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import WeaponRoleEnum from "../enums/weapon-role.enum";
import PickupEntity from "../entities/pickup.entity";
import ParticipantEntity from "../entities/participant.entity";
import {bonusContent, swordsContent, weaponContent, LootContent} from "../value-objects/loot-content.vo";
import PickupId from "../value-objects/pickup-id.vo";
import Radius from "../value-objects/radius.vo";
import Vec2 from "../../common/value-objects/vec2.vo";

const NOW = new Date(10_000);

const pickup = (id: string, content: LootContent, position: Vec2) => PickupEntity.create({
    id: new PickupId(id), rarity: RarityEnum.Common, content, position, radius: new Radius(14),
});

/** Магнит не тянет оружие и мечи (TASK-71). */
describe("Магнит (TASK-71)", () => {
    it("тянет бонус, а оружие и мечи стоят", () => {
        const holder = {
            position: new Vec2(0, 0),
            effectStrength: (kind: BonusKindEnum) => (kind === BonusKindEnum.Magnet ? 300 : 0),
        } as unknown as ParticipantEntity;
        const bonus = pickup("bonus", bonusContent(BonusKindEnum.Heart), new Vec2(100, 0));
        const gun = pickup("gun", weaponContent(WeaponPatternEnum.Triple, WeaponRoleEnum.Primary), new Vec2(100, 0));
        const swords = pickup("swords", swordsContent(), new Vec2(-100, 0));
        const battle = {activeParticipants: () => [holder], pickups: [bonus, gun, swords]} as unknown as BattleEntity;

        new Magnet(220).apply(battle, NOW, 0.1);

        expect(bonus.position.x).toBeLessThan(100);
        expect(gun.position).toEqual(new Vec2(100, 0));
        expect(swords.position).toEqual(new Vec2(-100, 0));
        expect(gun.velocity.length()).toBe(0);
    });

    it("летящий бонус сломанного меча не тянет, пока не упадёт (TASK-78)", () => {
        const holder = {
            position: new Vec2(0, 0),
            effectStrength: (kind: BonusKindEnum) => (kind === BonusKindEnum.Magnet ? 300 : 0),
        } as unknown as ParticipantEntity;
        const flying = pickup("flying", bonusContent(BonusKindEnum.Blast), new Vec2(100, 0));
        const battle = {activeParticipants: () => [holder], pickups: [flying]} as unknown as BattleEntity;

        flying.launch(new Vec2(500, 0), 1250);
        new Magnet(220).apply(battle, NOW, 0.1);

        expect(flying.position).toEqual(new Vec2(100, 0));
        expect(flying.velocity).toEqual(new Vec2(500, 0));
    });
});
