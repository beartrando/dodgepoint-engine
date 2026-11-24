/** Состояние участника битвы. ELIMINATED и LEFT — терминальные. */
export enum ParticipantStateEnum {
    /** В бою. */
    Active = "Active",
    /** Выбыл, потеряв все жизни. */
    Eliminated = "Eliminated",
    /** Вышел из боя сам. */
    Left = "Left",
}

export default ParticipantStateEnum;
