import BattleEntity from "../../../domain/battle/battle.entity";
import BattleDomain from "../../../domain/battle/battle.domain";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../../domain/battle/value-objects/battle-player-ids.vo";
import BattleStatus from "../../../domain/battle/value-objects/battle-status.vo";
import BattleStatusEnum from "../../../domain/battle/enums/battle-status.enum";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import CachedIdStateStoreInterface
    from "../../../infrastructure/state-store/interfaces/cached-id-state-store.interface";
import BattleResult from "./battle-result";
import GameEnum from "../../../domain/battle/enums/game.enum";

export type BattleMatched = {
    battleId: BattleId;
    /** Все, кто входил в битву, по данным matchmaking. */
    playerIds: ProfileId[];
    /** Боты битвы по данным matchmaking (все, кто когда-либо входил). */
    botIds: ProfileId[];
    createdAt: Date;
    /** Кого принять: при старте — всех, кто в битве, при доборе — нового игрока. */
    joined: ProfileId[];
    /** Тренировочная битва (TASK-2): боты не стреляют. */
    training?: boolean;
    /** Игра (TASK-60): в Spin Sword Arena только мечи. */
    game?: GameEnum;
};

export type BattleMatchedResult = BattleResult & {
    /** Битва создана этим сообщением. */
    created: boolean;
};

/**
 * Сообщение matchmaking.matched. Битвы ещё нет — она создаётся и сразу стартует
 * (порядок сообщений старта и добора не гарантирован, поэтому так же поступает
 * и сообщение добора); есть — игроки принимаются в неё. На поле игрок
 * появляется после своего BattleStart.
 *
 * Битва уже завершена и удалена (TASK-35): запоздалое сообщение (добор, поставленный
 * в очередь до закрытия) её не воскрешает — null.
 */
export class BattleMatchedUseCase {
    constructor(
        private readonly battleStateStore: CachedIdStateStoreInterface<BattleEntity>,
    ) {
    }

    async execute(matched: BattleMatched, now: Date): Promise<BattleMatchedResult | null> {
        const existing = await this.battleStateStore.get(matched.battleId);

        if (!existing && await this.battleStateStore.isDeleted(matched.battleId)) {
            return null;
        }

        if (existing) {
            if (!existing.isTerminal()) {
                // Порядок сообщений старта и добора не гарантирован: боты объединяются.
                existing.addBots(matched.botIds);
                BattleDomain.of(existing).admit(matched.joined, now);
                await this.battleStateStore.set(existing);
            }

            return {battle: existing, events: [], created: false};
        }

        const battle = BattleEntity.create({
            id: matched.battleId,
            playerIds: new BattlePlayerIds(matched.playerIds.length ? matched.playerIds : matched.joined),
            botIds: [...matched.botIds],
            status: new BattleStatus(BattleStatusEnum.Matched),
            createdAt: matched.createdAt,
            training: matched.training ?? false,
            game: matched.game ?? GameEnum.Dodgepoint,
        });

        const events = BattleDomain.of(battle).init(matched.joined, now);

        await this.battleStateStore.set(battle);

        return {battle, events, created: true};
    }
}

export default BattleMatchedUseCase;
