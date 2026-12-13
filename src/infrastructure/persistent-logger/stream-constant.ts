export const BATTLE_CHANNEL_PATH = '/engine.Engine/BattleChannel';
export const BATTLE_CREATE_PATH = '/engine.Engine/BattleCreate';
/** Добор игроков в уже существующую битву (matchmaking.matched без создания). */
export const BATTLE_ADMIT_PATH = '/engine.Engine/BattleAdmit';
export const BATTLE_JOIN_PATH = '/engine.Engine/BattleStart';
export const BATTLE_LEAVE_PATH = '/engine.Engine/BattleLeave';
export const BATTLE_DISCONNECT_PATH = '/engine.Engine/BattleDisconnect';
/** Завершение битвы без людей по команде matchmaking (matchmaking.battle-close, TASK-32). */
export const BATTLE_CLOSE_PATH = '/engine.Engine/BattleClose';
