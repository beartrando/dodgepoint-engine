/**
 * Бонус из лутбокса (DODGEPOINT-37). Сердце действует сразу, остальные —
 * временные эффекты участника (ActiveEffect).
 */
export enum BonusKindEnum {
    /** + жизни, не выше максимума. */
    Heart = "Heart",
    /** Молния: скорость движения × strength. */
    Speed = "Speed",
    /** Пуля: интервал автоогня ÷ strength. */
    FireRate = "FireRate",
    /** Щит: поглощает strength попаданий. */
    Shield = "Shield",
    /** Мультивыстрел: автоогонь выпускает strength снарядов веером. */
    Multishot = "Multishot",
    /** Взрыв: радиус поражения снарядов × strength. */
    Blast = "Blast",
    /** Магнит: тянет лутбоксы в радиусе strength. */
    Magnet = "Magnet",
    /** Арена шире (DODGEPOINT-39): стена отодвигается на strength ед, сразу для всех. */
    ArenaGrow = "ArenaGrow",
    /** Арена уже (DODGEPOINT-39): стена придвигается на strength ед, сразу для всех. */
    ArenaShrink = "ArenaShrink",
    /** Усиление оружия (TASK-56): +1 сила навсегда — стрелку +1 урон снаряда, мечнику +1 меч. */
    WeaponBoost = "WeaponBoost",
}

export default BonusKindEnum;
