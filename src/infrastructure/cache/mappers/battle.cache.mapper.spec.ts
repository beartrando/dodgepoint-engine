import BattleCacheMapper from "./battle.cache.mapper";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../../domain/battle/value-objects/battle-player-ids.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import ParticipantEntity from "../../../domain/battle/entities/participant.entity";
import ParticipantStateEnum from "../../../domain/battle/enums/participant-state.enum";
import Vec2 from "../../../domain/common/value-objects/vec2.vo";
import Radius from "../../../domain/battle/value-objects/radius.vo";
import Lives from "../../../domain/battle/value-objects/lives.vo";
import Weapon from "../../../domain/battle/value-objects/weapon.vo";
import WeaponKindEnum from "../../../domain/battle/enums/weapon-kind.enum";
import domainBattleConfig from "../../../domain/battle/config/config";
import BattleProtoMapper from "../../grpc/mappers/battle.proto.mapper";
import ParticipantScore from "../../../domain/battle/value-objects/participant-score.vo";
import Ability from "../../../domain/battle/value-objects/ability.vo";
import ActiveEffect from "../../../domain/battle/value-objects/active-effect.vo";
import AbilitySlotEnum from "../../../domain/battle/enums/ability-slot.enum";
import AbilityKindEnum from "../../../domain/battle/enums/ability-kind.enum";
import BonusKindEnum from "../../../domain/battle/enums/bonus-kind.enum";
import RarityEnum from "../../../domain/battle/enums/rarity.enum";
import PickupKindEnum from "../../../domain/battle/enums/pickup-kind.enum";
import PickupEntity from "../../../domain/battle/entities/pickup.entity";
import PickupId from "../../../domain/battle/value-objects/pickup-id.vo";
import * as battleProto from "../../../contracts/proto/battle";

describe("BattleCacheMapper: боты", () => {
    const battle = () => BattleEntity.create({
        id: new BattleId("battle-1"),
        playerIds: new BattlePlayerIds([new ProfileId("human"), new ProfileId("bot-1")]),
        botIds: [new ProfileId("bot-1")],
    });

    it("botIds переживают сохранение в Redis и восстановление", () => {
        const restored = BattleCacheMapper.toDomain(BattleCacheMapper.toPersistence(battle()));

        expect(restored.botIds.map(id => id.value)).toEqual(["bot-1"]);
    });

    it("снимок старого формата без botIds восстанавливается с пустым списком", () => {
        const {botIds, ...old} = BattleCacheMapper.toPersistence(battle());

        expect(BattleCacheMapper.toDomain(old).botIds).toEqual([]);
    });
});

describe("BattleCacheMapper: номер последнего принятого пакета (DODGEPOINT-18)", () => {
    const battleWithParticipant = () => {
        const battle = BattleEntity.create({
            id: new BattleId("battle-1"),
            playerIds: new BattlePlayerIds([new ProfileId("human")]),
        });

        battle.participants.push(ParticipantEntity.create({
            id: new ProfileId("human"),
            position: new Vec2(10, 10),
            radius: new Radius(18),
            lives: new Lives(5),
            weapon: Weapon.of(WeaponKindEnum.Basic, domainBattleConfig.weapons),
            lastIntentSeq: 42,
        }));

        return battle;
    };

    it("lastIntentSeq переживает сохранение в Redis и восстановление", () => {
        const restored = BattleCacheMapper.toDomain(BattleCacheMapper.toPersistence(battleWithParticipant()));

        expect(restored.participants[0].lastIntentSeq).toBe(42);
    });

    it("снимок старого формата без lastIntentSeq восстанавливается с 0", () => {
        const cache = BattleCacheMapper.toPersistence(battleWithParticipant());
        const {lastIntentSeq, ...old} = cache.participants[0];

        expect(BattleCacheMapper.toDomain({...cache, participants: [old]}).participants[0].lastIntentSeq).toBe(0);
    });

    it("номер уходит в снимок (BattleParticipant.last_intent_seq)", () => {
        const battle = battleWithParticipant();

        battle.participants[0].state = ParticipantStateEnum.Active;

        const proto = BattleProtoMapper.toProto(battle);

        expect(proto.participants.find(p => p.profileId === "human")?.lastIntentSeq).toBe(42);
    });
});

describe("Рейтинг битвы (DODGEPOINT-19): Redis и свойства", () => {
    const participant = (id: string, score: ParticipantScore, state = ParticipantStateEnum.Active) => ParticipantEntity.create({
        id: new ProfileId(id),
        state,
        position: new Vec2(10, 10),
        radius: new Radius(18),
        lives: new Lives(5),
        weapon: Weapon.of(WeaponKindEnum.Basic, domainBattleConfig.weapons),
        score,
    });
    const battleWith = (...participants: ParticipantEntity[]) => {
        const battle = BattleEntity.create({
            id: new BattleId("battle-1"),
            playerIds: new BattlePlayerIds(participants.map(p => p.id)),
        });
        battle.participants.push(...participants);
        return battle;
    };

    it("счётчики переживают сохранение в Redis и восстановление", () => {
        const battle = battleWith(participant("human", new ParticipantScore(3, 2, 1)));

        const restored = BattleCacheMapper.toDomain(BattleCacheMapper.toPersistence(battle)).participants[0].score;

        expect([restored.hitsDealt, restored.hitsTaken, restored.eliminations]).toEqual([3, 2, 1]);
    });

    it("снимок старого формата без счётчиков восстанавливается с нулями", () => {
        const cache = BattleCacheMapper.toPersistence(battleWith(participant("human", new ParticipantScore(3, 2, 1))));
        const {score, ...old} = cache.participants[0];

        const restored = BattleCacheMapper.toDomain({...cache, participants: [old]}).participants[0].score;

        expect([restored.hitsDealt, restored.hitsTaken, restored.eliminations]).toEqual([0, 0, 0]);
    });

    it("свойства: строки только у тех, кто в бою; выбывшего и вышедшего нет", () => {
        const battle = battleWith(
            participant("human", new ParticipantScore(3, 2, 1)),
            participant("bot-1", new ParticipantScore(0, 4, 0)),
            participant("out", new ParticipantScore(9, 9, 9), ParticipantStateEnum.Eliminated),
            participant("gone", new ParticipantScore(9, 9, 9), ParticipantStateEnum.Left),
        );

        const rating = BattleProtoMapper.toProperties(battle).rating;

        expect(rating).toEqual([
            {profileId: "human", hitsDealt: 3, hitsTaken: 2, eliminations: 1},
            {profileId: "bot-1", hitsDealt: 0, hitsTaken: 4, eliminations: 0},
        ]);
    });
});

describe("BattleCacheMapper и снимок: способности, бонусы, лутбоксы (DODGEPOINT-37)", () => {
    const NOW = new Date("2026-01-01T00:00:00.000Z");
    const LATER = new Date("2026-01-01T00:00:10.000Z");

    const battle = () => {
        const entity = BattleEntity.create({
            id: new BattleId("battle-1"),
            playerIds: new BattlePlayerIds([new ProfileId("human")]),
        });

        entity.participants.push(ParticipantEntity.create({
            id: new ProfileId("human"),
            position: new Vec2(10, 10),
            radius: new Radius(18),
            lives: new Lives(5),
            weapon: Weapon.of(WeaponKindEnum.Basic, domainBattleConfig.weapons),
            abilities: [
                Ability.create(AbilitySlotEnum.Up, AbilityKindEnum.Shot, 0.7),
                Ability.create(AbilitySlotEnum.Down, AbilityKindEnum.Volley, 0.3),
            ],
            effects: [
                ActiveEffect.create({kind: BonusKindEnum.Shield, rarity: RarityEnum.Epic, strength: 3, until: LATER, charges: 2}),
            ],
        }));
        entity.addPickup(PickupEntity.create({
            id: new PickupId("b1"),
            rarity: RarityEnum.Rare,
            position: new Vec2(50, 50),
            velocity: new Vec2(-10, 0),
            radius: new Radius(14),
        }));

        return entity;
    };

    it("шкалы, бонусы и лутбоксы переживают сохранение в Redis и восстановление", () => {
        const restored = BattleCacheMapper.toDomain(BattleCacheMapper.toPersistence(battle()));
        const participant = restored.participants[0];

        expect(participant.abilities.map(a => [a.slot, a.kind, a.charge])).toEqual([
            [AbilitySlotEnum.Up, AbilityKindEnum.Shot, 0.7],
            [AbilitySlotEnum.Down, AbilityKindEnum.Volley, 0.3],
        ]);
        expect(participant.effect(BonusKindEnum.Shield, NOW)).toMatchObject({rarity: RarityEnum.Epic, strength: 3, charges: 2, until: LATER});
        expect(restored.pickups[0]).toMatchObject({rarity: RarityEnum.Rare, velocity: new Vec2(-10, 0)});
    });

    it("снимок старого формата: способности по раскладке с пустыми шкалами, бонус +1 жизнь — обычный лутбокс", () => {
        const cached = BattleCacheMapper.toPersistence(battle());
        const {abilities, effects, ...participant} = cached.participants[0];
        const old = {...cached, participants: [participant], pickups: [{id: "b1", kind: "ExtraLife", position: {x: 1, y: 1}, radius: 14}]};

        const restored = BattleCacheMapper.toDomain(old);

        expect(restored.participants[0].abilities.map(a => [a.slot, a.charge])).toEqual([
            [AbilitySlotEnum.Up, 0],
            [AbilitySlotEnum.Down, 0],
        ]);
        expect(restored.participants[0].effects).toEqual([]);
        expect(restored.pickups[0]).toMatchObject({kind: PickupKindEnum.Lootbox, rarity: RarityEnum.Common});
    });

    it("снимок для клиента: шкалы, действующие бонусы и лутбокс с редкостью", () => {
        const proto = BattleProtoMapper.toProto(battle(), NOW);
        const participant = proto.participants[0];

        expect(participant.abilities).toEqual([
            {slot: battleProto.AbilitySlot.ABILITY_SLOT_UP, kind: battleProto.AbilityKind.ABILITY_SHOT, charge: 0.7},
            {slot: battleProto.AbilitySlot.ABILITY_SLOT_DOWN, kind: battleProto.AbilityKind.ABILITY_VOLLEY, charge: 0.3},
        ]);
        expect(participant.effects).toEqual([
            {kind: battleProto.BonusKind.BONUS_SHIELD, rarity: battleProto.Rarity.RARITY_EPIC, until: LATER, charges: 2},
        ]);
        expect(proto.pickups[0]).toMatchObject({
            kind: battleProto.PickupKind.PICKUP_LOOTBOX,
            rarity: battleProto.Rarity.RARITY_RARE,
            velocity: {x: -10, y: 0},
        });

        expect(BattleProtoMapper.toProto(battle(), LATER).participants[0].effects).toEqual([]);
    });
});
