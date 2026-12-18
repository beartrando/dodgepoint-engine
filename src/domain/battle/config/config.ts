import WeaponKindEnum from "../enums/weapon-kind.enum";
import BonusKindEnum from "../enums/bonus-kind.enum";
import RarityEnum from "../enums/rarity.enum";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";

const env = (name: string, fallback: number): number => {
    const raw = process.env[name];

    if (raw === undefined || raw === "") {
        return fallback;
    }

    const value = Number(raw);

    if (!Number.isFinite(value)) {
        throw new Error(`Env ${name} must be a number, got "${raw}"`);
    }

    return value;
};

/** Параметры оружия одного вида. Длительности — в секундах, расстояния — в игровых единицах. */
export type WeaponConfig = {
    /** Пауза между выстрелами автоогня. */
    autoFireInterval: number;
    /** Начальная скорость снаряда, ед/с. */
    projectileSpeed: number;
    /** Время жизни снаряда. */
    projectileLifetime: number;
    /** Хитбокс снаряда. */
    projectileRadius: number;
    /** Поворот выстрела относительно направления на цель при aim.x = ±1, градусы. */
    maxAimAngle: number;
};

/** Паттерн стрельбы (DODGEPOINT-38). */
export type PatternConfig = {
    /** Относительный вес выпадения оружия этого паттерна в лутбоксах; 0 — не выпадает. */
    weight: number;
    /** Основное оружие: интервал автоогня = интервал оружия × primaryInterval. */
    primaryInterval: number;
    /** Снарядов (лучей) за выстрел. */
    count: number;
    /** Угол между соседними снарядами, градусы; Double — расстояние между параллельными, ед. */
    spread: number;
    /** Множитель скорости снаряда. */
    speed: number;
};

const pattern = (name: string, defaults: PatternConfig): PatternConfig => ({
    weight: env(`BATTLE_PATTERN_${name}_WEIGHT`, defaults.weight),
    primaryInterval: env(`BATTLE_PATTERN_${name}_PRIMARY_INTERVAL`, defaults.primaryInterval),
    count: env(`BATTLE_PATTERN_${name}_COUNT`, defaults.count),
    spread: env(`BATTLE_PATTERN_${name}_SPREAD`, defaults.spread),
    speed: env(`BATTLE_PATTERN_${name}_SPEED`, defaults.speed),
});

/** Бонус из лутбокса: вес выпадения, длительность и сила по редкости. */
export type BonusConfig = {
    /** Относительный вес выпадения среди бонусов; 0 — не выпадает. */
    weight: number;
    /** Длительность эффекта, с; 0 — действует сразу (сердце). */
    duration: number;
    /** Сила по редкости: смысл — у вида бонуса (BonusKindEnum). */
    strength: Record<RarityEnum, number>;
};

/**
 * Конфигурация домена битвы. Стартовые значения взяты из клиентского прототипа,
 * все параметры переопределяются переменными окружения.
 */
export const domainBattleConfig = {
    /** Частота шага симуляции, Гц. */
    tickRate: env("BATTLE_TICK_RATE", 20),
    /**
     * Срок действия управляющего намерения, с (DODGEPOINT-17). Клиент шлёт намерения
     * раз в 100 мс, пока есть ввод, а при отпускании — сигнал остановки (пустое
     * намерение). Срок 1 с переживает задержку пакетов до ~0.9 с; истечение —
     * страховка, если сигнал остановки не дошёл.
     */
    intentDuration: env("BATTLE_INTENT_DURATION", 1),

    arena: {
        width: env("BATTLE_ARENA_WIDTH", 2000),
        height: env("BATTLE_ARENA_HEIGHT", 2000),
        /**
         * Сужение арены (DODGEPOINT-34): спустя shrinkDelay с от начала боя стена
         * равномерно движется к центру со скоростью shrinkSpeed ед/с, пока радиус
         * не дойдёт до minRadius. Стена толкает участников внутрь, снаряды и бонусы
         * за ней исчезают. shrinkSpeed = 0 — арена не сужается.
         * По умолчанию: 1000 → 300 за ~6 мин после первых 30 с.
         */
        shrinkDelay: env("BATTLE_ARENA_SHRINK_DELAY", 30),
        shrinkSpeed: env("BATTLE_ARENA_SHRINK_SPEED", 2),
        minRadius: env("BATTLE_ARENA_MIN_RADIUS", 300),
        /**
         * Лутбоксы «арена шире / уже» (DODGEPOINT-39): с какой скоростью, ед/с, стена
         * едет к новому радиусу (обычное сужение продолжается своим ходом).
         */
        bonusSpeed: env("BATTLE_ARENA_BONUS_SPEED", 120),
    },

    participant: {
        /** Максимальная скорость, ед/с. */
        maxSpeed: env("BATTLE_PARTICIPANT_MAX_SPEED", 195),
        /**
         * Время остановки с полной скорости без ввода, с (DODGEPOINT-15): скорость
         * гасится равномерно. 0 — мгновенная остановка. Выбывание, выход и потеря
         * связи — остановка сразу.
         */
        stopTime: env("BATTLE_PARTICIPANT_STOP_TIME", 0.25),
        /**
         * Разгон с места до полной скорости, секунды (TASK-54): скорость меняется к
         * целевой равномерно, смена направления — тоже плавно. 0 — мгновенно.
         */
        startTime: env("BATTLE_PARTICIPANT_START_TIME", 0.25),
        /**
         * Вход в бой мечником с одним мечом (TASK-64), во всех играх и у ботов; стрельба —
         * после подбора оружия-стрельбы. 0 — входит стрелком (в Spin Sword Arena мечи всегда).
         */
        startWithSwords: env("BATTLE_PARTICIPANT_START_WITH_SWORDS", 1),
        /** Хитбокс участника. */
        radius: env("BATTLE_PARTICIPANT_RADIUS", 18),
        /** Жизни на старте. */
        startLives: env("BATTLE_PARTICIPANT_START_LIVES", 5),
        /** Больше жизней сердца не дают (DODGEPOINT-37). */
        maxLives: env("BATTLE_PARTICIPANT_MAX_LIVES", 10),
        /** Неуязвимость после попадания, с. */
        invulnerability: env("BATTLE_PARTICIPANT_INVULNERABILITY", 0),
        /** Неуязвимость участника при входе в битву (старт битвы или добор в идущую), с. */
        spawnInvulnerability: env("BATTLE_PARTICIPANT_SPAWN_INVULNERABILITY", 1),
        /** Минимальная дистанция между участниками при появлении. */
        spawnMinDistance: env("BATTLE_PARTICIPANT_SPAWN_MIN_DISTANCE", 400),
        /** Сколько секунд участник может быть без связи, прежде чем выйдет из битвы. */
        disconnectTimeout: env("BATTLE_PARTICIPANT_DISCONNECT_TIMEOUT", 30),
        /** Сколько секунд участник может не присылать управляющих пакетов, прежде чем выйдет из битвы. */
        idleTimeout: env("BATTLE_PARTICIPANT_IDLE_TIMEOUT", 120),
        /**
         * Сколько секунд игрок, принятый из matchmaking, может не подключаться
         * (BattleStart), прежде чем выйдет из битвы и освободит место.
         */
        startTimeout: env("BATTLE_PARTICIPANT_START_TIMEOUT", 30),
        /** Оружие, которое участник получает при создании битвы. */
        defaultWeapon: WeaponKindEnum.Basic,
    },

    weapons: {
        [WeaponKindEnum.Basic]: {
            autoFireInterval: env("BATTLE_WEAPON_BASIC_AUTO_FIRE_INTERVAL", 0.96),
            projectileSpeed: env("BATTLE_WEAPON_BASIC_PROJECTILE_SPEED", 260),
            projectileLifetime: env("BATTLE_WEAPON_BASIC_PROJECTILE_LIFETIME", 2.5),
            projectileRadius: env("BATTLE_WEAPON_BASIC_PROJECTILE_RADIUS", 5),
            maxAimAngle: env("BATTLE_WEAPON_BASIC_MAX_AIM_ANGLE", 45),
        },
    } as Record<WeaponKindEnum, WeaponConfig>,

    /**
     * Выбор цели (DODGEPOINT-37): цель — ближайший противник. Чтобы цель (и камера,
     * которая за ней следует) не дёргалась между двумя почти равноудалёнными, новая
     * ближайшая становится целью, только если она ближе текущей на долю switchMargin.
     * Цель выбыла или вышла — сразу ближайшая.
     */
    /** Тренировка (TASK-55): оружейная — всё оружие рядами перед игроком при входе. */
    training: {
        /** От игрока до первого ряда, ед. */
        armoryDistance: env("BATTLE_TRAINING_ARMORY_DISTANCE", 120),
        /** Между лутбоксами в ряду и между рядами, ед. */
        armorySpacing: env("BATTLE_TRAINING_ARMORY_SPACING", 70),
        /** Лутбоксов в ряду. */
        armoryPerRow: env("BATTLE_TRAINING_ARMORY_PER_ROW", 5),
    },

    targeting: {
        /** 0 — цель сразу переходит на новую ближайшую (DODGEPOINT-38), камера догоняет плавно. */
        switchMargin: env("BATTLE_TARGET_SWITCH_MARGIN", 0),
    },

    /**
     * Стартовое оружие (DODGEPOINT-38): основное — автоогонь. Второстепенного оружия
     * (слоты UP/DOWN) нет (TASK-61).
     */
    loadout: {
        primary: WeaponPatternEnum.Single,
    },

    /**
     * Паттерны стрельбы (DODGEPOINT-38). Радиус поражения снаряда и ширина луча
     * умножаются на силу редкости оружия (rarity).
     */
    patterns: {
        rarity: {
            [RarityEnum.Common]: env("BATTLE_WEAPON_RARITY_COMMON", 1),
            [RarityEnum.Rare]: env("BATTLE_WEAPON_RARITY_RARE", 1.3),
            [RarityEnum.Epic]: env("BATTLE_WEAPON_RARITY_EPIC", 1.6),
        } as Record<RarityEnum, number>,
        kinds: {
            [WeaponPatternEnum.Single]: pattern("SINGLE", {weight: 10, primaryInterval: 1, count: 1, spread: 0, speed: 1}),
            [WeaponPatternEnum.Spread]: pattern("SPREAD", {weight: 8, primaryInterval: 2, count: 5, spread: 12, speed: 1}),
            [WeaponPatternEnum.Triple]: pattern("TRIPLE", {weight: 10, primaryInterval: 1.5, count: 3, spread: 8, speed: 1}),
            [WeaponPatternEnum.Laser]: pattern("LASER", {weight: 5, primaryInterval: 2.5, count: 1, spread: 0, speed: 1}),
            [WeaponPatternEnum.RocketSalvo]: pattern("ROCKET_SALVO", {weight: 6, primaryInterval: 2.5, count: 4, spread: 15, speed: 0.8}),
            [WeaponPatternEnum.Double]: pattern("DOUBLE", {weight: 10, primaryInterval: 1.3, count: 2, spread: 16, speed: 1}),
            [WeaponPatternEnum.Cross]: pattern("CROSS", {weight: 8, primaryInterval: 1.8, count: 4, spread: 0, speed: 1}),
            [WeaponPatternEnum.Spiral]: pattern("SPIRAL", {weight: 6, primaryInterval: 2.5, count: 6, spread: 0, speed: 0.8}),
            [WeaponPatternEnum.Wave]: pattern("WAVE", {weight: 8, primaryInterval: 1.4, count: 2, spread: 0, speed: 1}),
        } as Record<WeaponPatternEnum, PatternConfig>,
        /** Rocket Salvo: поворот к цели, градусы в секунду. */
        rocketTurnRate: env("BATTLE_PATTERN_ROCKET_SALVO_TURN_RATE", 120),
        /** Wave: размах поперёк пути и длина волны вдоль пути, ед. */
        waveAmplitude: env("BATTLE_PATTERN_WAVE_AMPLITUDE", 30),
        waveLength: env("BATTLE_PATTERN_WAVE_LENGTH", 160),
        /** Spiral: скорость закручивания, градусы в секунду. */
        spiralAngularSpeed: env("BATTLE_PATTERN_SPIRAL_ANGULAR_SPEED", 180),
        /** Laser: длина, ширина луча (ед) и сколько он горит (с). */
        laserLength: env("BATTLE_PATTERN_LASER_LENGTH", 450),
        laserWidth: env("BATTLE_PATTERN_LASER_WIDTH", 6),
        laserDuration: env("BATTLE_PATTERN_LASER_DURATION", 0.5),
    },

    /**
     * Подбор оружия (DODGEPOINT-38): тап по правому стику действует pickWindow секунд —
     * оружие берётся, если в это время участник касается лутбокса с оружием.
     */
    pickWindow: env("BATTLE_PICK_WINDOW", 0.3),

    /** Лутбоксы и бонусы (DODGEPOINT-37). Появление — pickup. */
    loot: {
        /**
         * Содержимое лутбокса (DODGEPOINT-38), веса: бонус, основное оружие.
         * Второстепенного оружия нет (TASK-61). Паттерн оружия — по весам config.patterns.
         */
        content: {
            bonus: env("BATTLE_LOOT_BONUS", 70),
            primary: env("BATTLE_LOOT_PRIMARY_WEAPON", 10),
            /** Оружие-мечи (TASK-56). */
            swords: env("BATTLE_LOOT_SWORDS", 4),
        },
        /** Веса редкостей. */
        rarity: {
            [RarityEnum.Common]: env("BATTLE_LOOT_RARITY_COMMON", 70),
            [RarityEnum.Rare]: env("BATTLE_LOOT_RARITY_RARE", 25),
            [RarityEnum.Epic]: env("BATTLE_LOOT_RARITY_EPIC", 5),
        } as Record<RarityEnum, number>,
        /** Угол между снарядами мультивыстрела, градусы. */
        multishotSpread: env("BATTLE_BONUS_MULTISHOT_SPREAD", 10),
        /** Скорость, с которой магнит тянет лутбокс, ед/с. */
        magnetSpeed: env("BATTLE_BONUS_MAGNET_SPEED", 220),
        bonuses: {
            [BonusKindEnum.Heart]: {
                // TASK-56: жизней на арене в 5 раз больше (было 40).
                weight: env("BATTLE_BONUS_HEART_WEIGHT", 200),
                duration: 0,
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_HEART_COMMON", 1),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_HEART_RARE", 1),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_HEART_EPIC", 2),
                },
            },
            [BonusKindEnum.Speed]: {
                weight: env("BATTLE_BONUS_SPEED_WEIGHT", 9),
                duration: env("BATTLE_BONUS_SPEED_DURATION", 10),
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_SPEED_COMMON", 1.3),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_SPEED_RARE", 1.5),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_SPEED_EPIC", 1.8),
                },
            },
            [BonusKindEnum.FireRate]: {
                weight: env("BATTLE_BONUS_FIRE_RATE_WEIGHT", 9),
                duration: env("BATTLE_BONUS_FIRE_RATE_DURATION", 10),
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_FIRE_RATE_COMMON", 1.5),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_FIRE_RATE_RARE", 2),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_FIRE_RATE_EPIC", 3),
                },
            },
            [BonusKindEnum.Shield]: {
                weight: env("BATTLE_BONUS_SHIELD_WEIGHT", 9),
                duration: env("BATTLE_BONUS_SHIELD_DURATION", 20),
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_SHIELD_COMMON", 1),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_SHIELD_RARE", 2),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_SHIELD_EPIC", 3),
                },
            },
            [BonusKindEnum.Multishot]: {
                weight: env("BATTLE_BONUS_MULTISHOT_WEIGHT", 8),
                duration: env("BATTLE_BONUS_MULTISHOT_DURATION", 10),
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_MULTISHOT_COMMON", 2),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_MULTISHOT_RARE", 3),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_MULTISHOT_EPIC", 3),
                },
            },
            [BonusKindEnum.Blast]: {
                weight: env("BATTLE_BONUS_BLAST_WEIGHT", 8),
                duration: env("BATTLE_BONUS_BLAST_DURATION", 10),
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_BLAST_COMMON", 1.5),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_BLAST_RARE", 2),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_BLAST_EPIC", 2.5),
                },
            },
            [BonusKindEnum.Magnet]: {
                weight: env("BATTLE_BONUS_MAGNET_WEIGHT", 8),
                duration: env("BATTLE_BONUS_MAGNET_DURATION", 12),
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_MAGNET_COMMON", 150),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_MAGNET_RARE", 250),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_MAGNET_EPIC", 350),
                },
            },
            // DODGEPOINT-39: действуют на арену сразу (duration 0), strength — ед сдвига стены.
            [BonusKindEnum.ArenaGrow]: {
                weight: env("BATTLE_BONUS_ARENA_GROW_WEIGHT", 5),
                duration: 0,
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_ARENA_GROW_COMMON", 100),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_ARENA_GROW_RARE", 150),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_ARENA_GROW_EPIC", 250),
                },
            },
            [BonusKindEnum.ArenaShrink]: {
                weight: env("BATTLE_BONUS_ARENA_SHRINK_WEIGHT", 5),
                duration: 0,
                strength: {
                    [RarityEnum.Common]: env("BATTLE_BONUS_ARENA_SHRINK_COMMON", 100),
                    [RarityEnum.Rare]: env("BATTLE_BONUS_ARENA_SHRINK_RARE", 150),
                    [RarityEnum.Epic]: env("BATTLE_BONUS_ARENA_SHRINK_EPIC", 250),
                },
            },
            // TASK-56: +1 сила навсегда; падает и со сломанного меча.
            [BonusKindEnum.WeaponBoost]: {
                weight: env("BATTLE_BONUS_WEAPON_BOOST_WEIGHT", 8),
                duration: 0,
                strength: {
                    [RarityEnum.Common]: 1,
                    [RarityEnum.Rare]: 1,
                    [RarityEnum.Epic]: 1,
                },
            },
        } as Record<BonusKindEnum, BonusConfig>,
    },

    /**
     * Вращающиеся мечи (TASK-56). Мечи вращаются вокруг владельца в одну сторону;
     * в направлении правого стика — медленнее (залипание, щит).
     */
    swords: {
        /** Радиус орбиты, ед от центра владельца. */
        orbit: env("BATTLE_SWORD_ORBIT", 45),
        /** Хитбокс меча. */
        radius: env("BATTLE_SWORD_RADIUS", 18),
        /** Здоровье меча. */
        health: env("BATTLE_SWORD_HEALTH", 2),
        /** За сколько секунд здоровье восстанавливается с нуля до полного. */
        regenTime: env("BATTLE_SWORD_REGEN_TIME", 5),
        /** Урон игроку за удар. */
        damage: env("BATTLE_SWORD_DAMAGE", 2),
        /** Удар раз в столько секунд, пока меч касается врага (TASK-66); первое касание — сразу. */
        hitInterval: env("BATTLE_SWORD_HIT_INTERVAL", 0.2),
        /** Скорость вращения без стика, оборотов в секунду. */
        speed: env("BATTLE_SWORD_SPEED", 1),
        /**
         * Залипание: при полном отклонении стика скорость в его направлении
         * × (1 − sticky), напротив — × (1 + sticky).
         */
        sticky: env("BATTLE_SWORD_STICKY", 0.75),
        /** При отпущенном стике мечи расходятся на равные углы за столько секунд (TASK-80). */
        spreadTime: env("BATTLE_SWORD_SPREAD_TIME", 0.5),
        /** Бонус сломанного меча вылетает на столько ед. (TASK-78). */
        dropDistance: env("BATTLE_SWORD_DROP_DISTANCE", 100),
        /** …и падает через столько секунд. */
        dropTime: env("BATTLE_SWORD_DROP_TIME", 0.4),
        /** Разброс направления вылета, ± градусов. */
        dropSpread: env("BATTLE_SWORD_DROP_SPREAD", 30),
    },

    pickup: {
        /** Интервал появления лутбокса, с. 0 — лутбоксы не появляются. */
        spawnInterval: env("BATTLE_PICKUP_SPAWN_INTERVAL", 0.3),
        /** Вероятность, что в очередной интервал лутбокс появится (0..1). */
        spawnChance: env("BATTLE_PICKUP_SPAWN_CHANCE", 1),
        /**
         * Целевое число бонусов на карте адаптируется к темпу боя: каждое окончательное
         * выбывание повышает его на eliminationStep, а если никто не выбывает дольше
         * decayDelay секунд — оно убывает на decay в секунду. Границы — targetMin..targetMax.
         * Лишние бонусы не убираются: пока их больше цели, новые не появляются.
         */
        targetStart: env("BATTLE_PICKUP_TARGET_START", 50),
        targetMin: env("BATTLE_PICKUP_TARGET_MIN", 10),
        /** 0 — бонусы не появляются. */
        targetMax: env("BATTLE_PICKUP_TARGET_MAX", 150),
        eliminationStep: env("BATTLE_PICKUP_TARGET_ELIMINATION_STEP", 10),
        decayDelay: env("BATTLE_PICKUP_TARGET_DECAY_DELAY", 15),
        decay: env("BATTLE_PICKUP_TARGET_DECAY", 1),
        /** Хитбокс бонуса. */
        radius: env("BATTLE_PICKUP_RADIUS", 14),
        /** Минимальная дистанция от участников при появлении. */
        spawnMinDistance: env("BATTLE_PICKUP_SPAWN_MIN_DISTANCE", 250),
    },
};

export type DomainBattleConfig = typeof domainBattleConfig;

export default domainBattleConfig;
