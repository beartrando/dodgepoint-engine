/** Смена цели в управляющем намерении. */
export enum TargetSwitchEnum {
    None = "None",
    /** Следующая, более дальняя цель. */
    Next = "Next",
    /** Предыдущая, более близкая цель. */
    Prev = "Prev",
}

export default TargetSwitchEnum;
