import BattleEntity from "../battle.entity";
import ParticipantEntity from "../entities/participant.entity";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import Radius from "../value-objects/radius.vo";
import Lives from "../value-objects/lives.vo";
import Weapon from "../value-objects/weapon.vo";
import WeaponLoadout from "../value-objects/weapon-loadout.vo";
import SpawnPointResolver from "./spawn-point-resolver";
import {DomainBattleConfig} from "../config/config";

/**
 * Создание участника: оружие по умолчанию, начальные жизни, стартовое основное
 * оружие (config.loadout, DODGEPOINT-38; второстепенного нет — TASK-61), точка
 * появления на минимальной дистанции от активных участников.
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
            invulnerableUntil,
        });
    }

}

export default ParticipantFactory;
