import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import Radius from "../value-objects/radius.vo";
import Lives from "../value-objects/lives.vo";
import Weapon from "../value-objects/weapon.vo";
import Ability from "../value-objects/ability.vo";
import AbilitySlotEnum from "../enums/ability-slot.enum";
import SpawnPointResolver from "./spawn-point-resolver";
import {DomainBattleConfig} from "../config/config";

/**
 * Создание участника: оружие по умолчанию, начальные жизни, способности по
 * раскладке слотов с пустыми шкалами, точка появления на минимальной дистанции
 * от активных участников.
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
            abilities: ParticipantFactory.abilities(this.config),
            invulnerableUntil,
        });
    }

    /** Способности по раскладке слотов (config.ability.slots), шкалы пустые. */
    static abilities(config: DomainBattleConfig): Ability[] {
        return (Object.entries(config.ability.slots) as Array<[AbilitySlotEnum, typeof config.ability.slots[AbilitySlotEnum]]>)
            .map(([slot, kind]) => Ability.create(slot, kind));
    }
}

export default ParticipantFactory;
