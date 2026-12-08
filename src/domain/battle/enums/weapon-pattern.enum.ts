/**
 * Паттерн стрельбы оружия (DODGEPOINT-38). «Вперёд» — направление на цель,
 * повёрнутое правым стиком. Параметры каждого — config.patterns.
 */
export enum WeaponPatternEnum {
    /** Один снаряд. */
    Single = "Single",
    /** Веер (по умолчанию из пяти). */
    Spread = "Spread",
    /** Три снаряда с небольшим угловым разносом. */
    Triple = "Triple",
    /** Круговой залп во все стороны. */
    Ring = "Ring",
    /** Узкий непрерывный луч (BeamEntity). */
    Laser = "Laser",
    /** Веер самонаводящихся снарядов. */
    RocketSalvo = "RocketSalvo",
    /** Два параллельных снаряда. */
    Double = "Double",
    /** Вперёд, назад, влево, вправо. */
    Cross = "Cross",
    /** Снаряды разлетаются по спирали. */
    Spiral = "Spiral",
    /** Снаряды летят волной. */
    Wave = "Wave",
}

export default WeaponPatternEnum;
