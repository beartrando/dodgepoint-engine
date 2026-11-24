/** Типы доменных событий битвы. */
export enum BattleEventTypeEnum {
    BattleStarted = "BattleStarted",
    BattleFinished = "BattleFinished",
    BattleCancelled = "BattleCancelled",
    ParticipantJoined = "ParticipantJoined",
    ParticipantHit = "ParticipantHit",
    ParticipantEliminated = "ParticipantEliminated",
    ParticipantLeft = "ParticipantLeft",
    PickupCollected = "PickupCollected",
}

export default BattleEventTypeEnum;
