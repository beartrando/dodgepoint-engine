import BattleEntity from "../battle.entity";
import BattleDisconnect from "../value-objects/battle-disconnect.vo";

/**
 * Потеря связи с участником: он остаётся в мире, но больше не получает
 * намерений и бездействует. Автоогонь и урон продолжают действовать.
 * Если связь не вернётся за disconnectTimeout, шаг симуляции выведет его из битвы.
 */
export class BattleDisconnectOperation {
    execute(entity: BattleEntity, disconnect: BattleDisconnect, now: Date): BattleEntity {
        entity.participant(disconnect.profileId)?.disconnect(now);

        return entity;
    }
}

export default BattleDisconnectOperation;
