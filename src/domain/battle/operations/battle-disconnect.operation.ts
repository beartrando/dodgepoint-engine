import BattleEntity from "../battle.entity";
import BattleDisconnect from "../value-objects/battle-disconnect.vo";

/**
 * Потеря связи с участником: он остаётся в мире, но больше не получает
 * намерений и бездействует. Автоогонь и урон продолжают действовать.
 */
export class BattleDisconnectOperation {
    execute(entity: BattleEntity, disconnect: BattleDisconnect): BattleEntity {
        entity.participant(disconnect.profileId)?.disconnect();

        return entity;
    }
}

export default BattleDisconnectOperation;
