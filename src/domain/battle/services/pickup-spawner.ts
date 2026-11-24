import BattleEntity from "../battle.entity";
import PickupEntity from "../entities/pickup.entity";
import PickupKindEnum from "../enums/pickup-kind.enum";
import Radius from "../value-objects/radius.vo";
import SpawnPointResolver from "./spawn-point-resolver";

export type PickupSpawnConfig = {
    /** Интервал появления, с. 0 — бонусы не появляются. */
    spawnInterval: number;
    /** Максимум бонусов на карте одновременно. 0 — бонусы не появляются. */
    maxCount: number;
    radius: number;
    spawnMinDistance: number;
};

/**
 * Появление бонусов по конфигу: раз в spawnInterval секунд, пока на карте
 * меньше maxCount бонусов. Нулевой интервал или нулевой максимум отключают появление.
 */
export class PickupSpawner {
    constructor(
        private readonly spawnPointResolver: SpawnPointResolver,
        private readonly config: PickupSpawnConfig,
    ) {
    }

    isEnabled(): boolean {
        return this.config.spawnInterval > 0 && this.config.maxCount > 0;
    }

    /** Запланировать следующее появление от момента now. */
    schedule(battle: BattleEntity, now: Date): void {
        battle.nextPickupAt = this.isEnabled()
            ? new Date(now.getTime() + this.config.spawnInterval * 1000)
            : null;
    }

    spawnDue(battle: BattleEntity, now: Date): void {
        if (!battle.nextPickupAt || now.getTime() < battle.nextPickupAt.getTime()) {
            return;
        }

        if (battle.pickups.length < this.config.maxCount) {
            const occupied = battle.activeParticipants().map(p => p.position);

            battle.addPickup(PickupEntity.create({
                id: battle.nextPickupId(),
                kind: PickupKindEnum.ExtraLife,
                position: this.spawnPointResolver.resolve(
                    battle.map,
                    occupied,
                    this.config.spawnMinDistance,
                    this.config.radius,
                ),
                radius: new Radius(this.config.radius),
            }));
        }

        this.schedule(battle, now);
    }
}

export default PickupSpawner;
