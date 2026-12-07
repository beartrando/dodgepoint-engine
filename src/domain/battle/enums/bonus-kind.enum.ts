/**
 * Бонус из лутбокса (DODGEPOINT-37). Сердце действует сразу, остальные —
 * временные эффекты участника (ActiveEffect).
 */
export enum BonusKindEnum {
    /** + жизни, не выше максимума. */
    Heart = "Heart",
    /** Молния: скорость движения × strength. */
    Speed = "Speed",
    /** Энергия: заряд обеих способностей × strength. */
    Charge = "Charge",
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
}

export default BonusKindEnum;
