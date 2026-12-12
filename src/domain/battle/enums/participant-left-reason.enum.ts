/** Почему участник вышел из битвы (ParticipantLeft). */
export enum ParticipantLeftReasonEnum {
    /** Сам вышел (BattleLeave). */
    Left = "left",
    /** Связь не вернулась за disconnectTimeout. */
    DisconnectTimeout = "disconnect_timeout",
    /** Не управлял дольше idleTimeout. */
    IdleTimeout = "idle_timeout",
    /** Принят, но не подключился за startTimeout. */
    StartTimeout = "start_timeout",
}

export default ParticipantLeftReasonEnum;
