/** Смена цели в управляющем намерении. */
export enum TargetSwitchEnum {
    None = "None",
    /** Следующая, более дальняя цель. */
    Next = "Next",
    /** Предыдущая, более близкая цель (устарело: шлют только старые версии фронта). */
    Prev = "Prev",
    /** Ближайшая цель. */
    Nearest = "Nearest",
}

export default TargetSwitchEnum;
