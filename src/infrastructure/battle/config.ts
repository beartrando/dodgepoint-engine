/** Транспортные параметры битв engine. */
export const battleServiceConfig = {
    /**
     * Как часто, с, идущая битва публикуется в engine.battle_updated, даже без
     * событий жизненного цикла. Сервис battle помечает битву TimeOut, если её
     * статус не обновлялся BATTLE_STATUS_TIMEOUT_SECONDS (180 с), поэтому
     * значение должно быть заметно меньше.
     */
    updatedHeartbeat: Number(process.env.BATTLE_UPDATED_HEARTBEAT ?? 30),
    /**
     * Как часто, с, идущая битва сохраняется в Redis. Состояние в памяти
     * обновляется на каждом шаге; в Redis оно нужно для восстановления,
     * поэтому писать его 20 раз в секунду незачем.
     */
    persistInterval: Number(process.env.BATTLE_PERSIST_INTERVAL ?? 1),
    /**
     * Как часто, с, свойства идущей битвы (BattleProperties) публикуются
     * в engine.battle_properties. По ним сервис battle отдаёт свойства клиентам.
     */
    propertiesInterval: Number(process.env.BATTLE_PROPERTIES_INTERVAL ?? 1),
    /**
     * Сколько секунд помнить завершённую битву (TASK-35): запоздалое
     * matchmaking.matched для неё не создаёт битву заново. Отметка в Redis.
     */
    closedTtl: Number(process.env.BATTLE_CLOSED_TTL ?? 86400),
};

export default battleServiceConfig;
