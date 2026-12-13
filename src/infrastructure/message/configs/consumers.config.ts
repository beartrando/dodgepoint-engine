export const messageConsumersConfig: Record<string, string> = {
    matchmakingMatched: process.env.MESSAGE_CONSUMER_TOPIC_MATCHMAKING_MATCHED ?? 'matchmaking.matched',
    /** Завершить битву без людей (TASK-32). */
    battleClose: process.env.MESSAGE_CONSUMER_TOPIC_BATTLE_CLOSE ?? 'matchmaking.battle-close',
};

export default messageConsumersConfig;
