import * as matchmakingProto from "../../../contracts/proto/matchmaking";
import logger from "@shared/logger";
import UseCaseInterface from "../interfaces/use-case.interface";
import BattleService from "../../battle/service";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";

/** matchmaking.matched: старт битвы или добор игроков в идущую. */
export class MatchmakingMatchedConsumer implements UseCaseInterface<matchmakingProto.BattleMatched> {
    constructor(
        private readonly battleService: BattleService,
    ) {
    }

    async execute(topic: string, partition: number, messages: matchmakingProto.BattleMatched[]): Promise<void> {
        // по порядку: ошибка одного сообщения логируется и не мешает остальным
        for (const message of messages) {
            await this.handle(message);
        }
    }

    private async handle(message: matchmakingProto.BattleMatched): Promise<void> {
        const battle = message.battle;

        try {
            if (!battle?.id || !message.joinedPlayerIds?.length) {
                return;
            }

            await this.battleService.matched({
                battleId: new BattleId(battle.id),
                playerIds: (battle.playerIds ?? []).map(id => new ProfileId(id)),
                botIds: (battle.botIds ?? []).map(id => new ProfileId(id)),
                createdAt: battle.createdAt ? new Date(battle.createdAt) : new Date(),
                joined: message.joinedPlayerIds.map(id => new ProfileId(id)),
            });
        } catch (error) {
            logger.error(`[Kafka] Failed to process message`, {
                rawValue: battle?.id,
                error,
            });
        }
    }
}

export default MatchmakingMatchedConsumer;
