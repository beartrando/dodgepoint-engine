import * as matchmakingProto from "../../../contracts/proto/matchmaking";
import * as battleProto from "../../../contracts/proto/battle";
import logger from "@shared/logger";
import UseCaseInterface from "../interfaces/use-case.interface";
import BattleService from "../../battle/service";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import BattleLeave from "../../../domain/battle/value-objects/battle-leave.vo";
import GameEnum from "../../../domain/battle/enums/game.enum";

/**
 * matchmaking.matched: старт битвы, добор игроков в идущую или явный выход
 * (left_player_ids, TASK-19). Выход идёт тем же топиком, что и приём, поэтому
 * не обгоняет его: вышедший выводится и из подключившихся, и из принятых.
 */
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
            if (!battle?.id) {
                return;
            }

            const battleId = new BattleId(battle.id);

            for (const profileId of message.leftPlayerIds ?? []) {
                await this.battleService.leave(BattleLeave.create({battleId, profileId: new ProfileId(profileId)}));
            }

            if (!message.joinedPlayerIds?.length) {
                return;
            }

            await this.battleService.matched({
                battleId,
                playerIds: (battle.playerIds ?? []).map(id => new ProfileId(id)),
                botIds: (battle.botIds ?? []).map(id => new ProfileId(id)),
                createdAt: battle.createdAt ? new Date(battle.createdAt) : new Date(),
                joined: message.joinedPlayerIds.map(id => new ProfileId(id)),
                training: message.training === true,
                game: message.game === battleProto.Game.GAME_SPIN_SWORD ? GameEnum.SpinSword : GameEnum.Dodgepoint,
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
