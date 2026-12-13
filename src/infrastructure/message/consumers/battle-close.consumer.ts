import logger from "@shared/logger";
import UseCaseInterface from "../interfaces/use-case.interface";
import BattleService from "../../battle/service";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";

/** Сообщение matchmaking.battle-close. */
export type BattleCloseMessage = { battleId: string };

/** matchmaking.battle-close: завершить битву без людей (TASK-32). */
export class BattleCloseConsumer implements UseCaseInterface<BattleCloseMessage> {
    constructor(
        private readonly battleService: BattleService,
    ) {
    }

    async execute(topic: string, partition: number, messages: BattleCloseMessage[]): Promise<void> {
        // по порядку: ошибка одного сообщения логируется и не мешает остальным
        for (const message of messages) {
            try {
                if (!message?.battleId) {
                    continue;
                }

                await this.battleService.close(new BattleId(message.battleId));
            } catch (error) {
                logger.error(`[Kafka] Failed to close battle`, {rawValue: message?.battleId, error});
            }
        }
    }
}

export default BattleCloseConsumer;
