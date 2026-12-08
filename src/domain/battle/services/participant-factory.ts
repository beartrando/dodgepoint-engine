import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import Radius from "../value-objects/radius.vo";
import Lives from "../value-objects/lives.vo";
import Weapon from "../value-objects/weapon.vo";
import Ability from "../value-objects/ability.vo";
import AbilitySlotEnum from "../enums/ability-slot.enum";
import AbilityKindEnum from "../enums/ability-kind.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import WeaponLoadout from "../value-objects/weapon-loadout.vo";
import SpawnPointResolver from "./spawn-point-resolver";
import {DomainBattleConfig} from "../config/config";

/**
 * Создание участника: оружие по умолчанию, начальные жизни, стартовое основное
 * оружие и слоты способностей с оружием по раскладке (config.loadout, DODGEPOINT-38)
 * и пустыми шкалами, точка появления на минимальной дистанции от активных участников.
 */
export class ParticipantFactory {
    constructor(
        private readonly spawnPointResolver: SpawnPointResolver,
        private readonly config: DomainBattleConfig,
    ) {
    }

    create(battle: BattleEntity, profileId: ProfileId, invulnerableUntil: Date | null = null): ParticipantEntity {
        const {participant, weapons} = this.config;

        return ParticipantEntity.create({
            id: profileId,
            position: this.spawnPointResolver.resolve(
                battle.map,
                battle.activeParticipants().map(p => p.position),
                participant.spawnMinDistance,
                participant.radius,
            ),
            radius: new Radius(participant.radius),
            lives: new Lives(participant.startLives),
            weapon: Weapon.of(participant.defaultWeapon, weapons),
            primary: WeaponLoadout.create(this.config.loadout.primary),
            abilities: ParticipantFactory.abilities(this.config),
            invulnerableUntil,
        });
    }

    /** Слоты способностей с оружием по раскладке (config.loadout.slots), шкалы пустые. */
    static abilities(config: DomainBattleConfig): Ability[] {
        return (Object.entries(config.loadout.slots) as Array<[AbilitySlotEnum, WeaponPatternEnum]>)
            .map(([slot, pattern]) => Ability.create(slot, AbilityKindEnum.Weapon, 0, WeaponLoadout.create(pattern)));
    }
}

export default ParticipantFactory;
