import BattleEntity from "../../../domain/battle/battle.entity";
import BattleDomain from "../../../domain/battle/battle.domain";
import BattleStatusEnum from "../../../domain/battle/enums/battle-status.enum";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";
import logger from "@shared/logger";
import BattleResult from "./battle-result";

/**
 * Шаг симуляции для всех идущих битв. Завершившиеся на этом шаге битвы
 * удаляются из состояния. Остальные меняются в памяти на каждом шаге,
 * а в Redis сохраняются не чаще раза в persistInterval секунд.
 */
export class BattleTickUseCase {
    private readonly lastPersistedAt = new Map<string, number>();

    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
        private readonly persistInterval: number,
    ) {
    }

    async execute(now: Date, dt: number): Promise<BattleResult[]> {
        const results: BattleResult[] = [];

        for (const battle of this.battleStateStore.all()) {
            if (!battle.is(BattleStatusEnum.Started)) {
                continue;
            }

            try {
                const events = BattleDomain.of(battle).tick(now, dt);

                if (battle.isTerminal()) {
                    this.lastPersistedAt.delete(battle.id.value);
                    await this.battleStateStore.delete(battle.id);
                } else if (now.getTime() - (this.lastPersistedAt.get(battle.id.value) ?? 0) >= this.persistInterval * 1000) {
                    this.lastPersistedAt.set(battle.id.value, now.getTime());
                    await this.battleStateStore.set(battle);
                }

                results.push({battle, events});
            } catch (err) {
                logger.error({err, battleId: battle.id.value}, "battle tick failed");
            }
        }

        return results;
    }
}

export default BattleTickUseCase;
