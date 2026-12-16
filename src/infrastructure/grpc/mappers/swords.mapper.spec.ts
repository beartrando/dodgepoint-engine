import * as battleProto from "../../../contracts/proto/battle";
import BattleProtoMapper from "./battle.proto.mapper";
import BattleCacheMapper from "../../cache/mappers/battle.cache.mapper";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../../domain/battle/value-objects/battle-player-ids.vo";
import ParticipantEntity from "../../../domain/battle/entities/participant.entity";
import SwordEntity from "../../../domain/battle/entities/sword.entity";
import ProjectileEntity from "../../../domain/battle/entities/projectile.entity";
import PickupEntity from "../../../domain/battle/entities/pickup.entity";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import ProjectileId from "../../../domain/battle/value-objects/projectile-id.vo";
import PickupId from "../../../domain/battle/value-objects/pickup-id.vo";
import Vec2 from "../../../domain/common/value-objects/vec2.vo";
import Radius from "../../../domain/battle/value-objects/radius.vo";
import Lives from "../../../domain/battle/value-objects/lives.vo";
import Weapon from "../../../domain/battle/value-objects/weapon.vo";
import WeaponLoadout from "../../../domain/battle/value-objects/weapon-loadout.vo";
import WeaponKindEnum from "../../../domain/battle/enums/weapon-kind.enum";
import BonusKindEnum from "../../../domain/battle/enums/bonus-kind.enum";
import {bonusContent, isSwordsContent, swordsContent} from "../../../domain/battle/value-objects/loot-content.vo";
import domainBattleConfig from "../../../domain/battle/config/config";

/** Мечи и сила оружия (TASK-56): снимок для клиента и Redis. */

const NOW = new Date("2026-01-01T00:00:00.000Z");
const ORBIT = domainBattleConfig.swords.orbit;

const battle = () => {
    const entity = BattleEntity.create({id: new BattleId("b1"), playerIds: new BattlePlayerIds([new ProfileId("me")])});
    const me = ParticipantEntity.create({
        id: new ProfileId("me"),
        position: new Vec2(100, 100),
        radius: new Radius(18),
        lives: new Lives(5),
        weapon: Weapon.of(WeaponKindEnum.Basic, domainBattleConfig.weapons),
        primary: WeaponLoadout.swords(),
        power: 1,
        swords: [new SwordEntity(0, 2, new Map([["x", 1234]])), new SwordEntity(Math.PI / 2, 0.5)],
    });

    entity.participants.push(me);
    entity.addProjectile(ProjectileEntity.create({
        id: new ProjectileId("p1"),
        ownerId: new ProfileId("me"),
        weaponKind: WeaponKindEnum.Basic,
        position: new Vec2(0, 0),
        velocity: new Vec2(1, 0),
        speed: 10,
        radius: new Radius(3),
        spawnedAt: NOW,
        lifetime: 5,
        damage: 4,
    }));
    entity.addPickup(PickupEntity.create({id: new PickupId("s"), content: swordsContent(), position: new Vec2(0, 0), radius: new Radius(14)}));
    entity.addPickup(PickupEntity.create({id: new PickupId("b"), content: bonusContent(BonusKindEnum.WeaponBoost), position: new Vec2(0, 0), radius: new Radius(14)}));

    return entity;
};

describe("Мечи: снимок и Redis (TASK-56)", () => {
    it("снимок: тип оружия, сила, мечи с позициями, урон снаряда, лутбоксы с мечами и усилением", () => {
        const proto = BattleProtoMapper.toProto(battle(), NOW);
        const me = proto.participants[0];

        expect(me.primary?.type).toBe(battleProto.WeaponType.WEAPON_TYPE_SWORDS);
        expect(me.power).toBe(1);
        expect(me.swords.map(s => [s.position!.x, s.position!.y, s.health, s.maxHealth])).toEqual([
            [100 + ORBIT, 100, 2, domainBattleConfig.swords.health],
            [expect.closeTo(100, 6), 100 + ORBIT, 0.5, domainBattleConfig.swords.health],
        ]);
        expect(proto.projectiles[0].damage).toBe(4);
        expect(proto.pickups.map(p => [p.weaponType, p.bonus])).toEqual([
            [battleProto.WeaponType.WEAPON_TYPE_SWORDS, battleProto.BonusKind.BONUS_KIND_UNKNOWN],
            [battleProto.WeaponType.WEAPON_TYPE_SHOOTING, battleProto.BonusKind.BONUS_WEAPON_BOOST],
        ]);
    });

    it("Redis: мечи, сила, урон снаряда и лутбокс с мечами переживают сохранение", () => {
        const restored = BattleCacheMapper.toDomain(JSON.parse(JSON.stringify(BattleCacheMapper.toPersistence(battle()))));
        const me = restored.participants[0];

        expect(me.isSwordsman()).toBe(true);
        expect(me.power).toBe(1);
        expect(me.swords.map(s => [s.angle, s.health, [...s.touching]])).toEqual([[0, 2, [["x", 1234]]], [Math.PI / 2, 0.5, []]]);
        expect(restored.projectiles[0].damage).toBe(4);
        expect(isSwordsContent(restored.pickups[0].content)).toBe(true);
    });

    it("Redis старого формата: стрелок без силы и мечей, урон снаряда 1", () => {
        const cache = BattleCacheMapper.toPersistence(battle());

        delete cache.participants[0].power;
        delete cache.participants[0].swords;
        cache.participants[0].primary = {pattern: "Single", rarity: "Common"};
        delete cache.projectiles[0].damage;

        const restored = BattleCacheMapper.toDomain(cache);

        expect(restored.participants[0].isSwordsman()).toBe(false);
        expect(restored.participants[0].power).toBe(0);
        expect(restored.participants[0].swords).toEqual([]);
        expect(restored.projectiles[0].damage).toBe(1);
    });
});
