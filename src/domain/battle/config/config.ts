import WeaponKindEnum from "../enums/weapon-kind.enum";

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
    /** Кулдаун дополнительного выстрела по fire. */
    fireCooldown: number;
    /** Начальная скорость снаряда, ед/с. */
    projectileSpeed: number;
    /** Время жизни снаряда. */
    projectileLifetime: number;
    /** Хитбокс снаряда. */
    projectileRadius: number;
    /** Боковой сдвиг точки прицеливания при aim.x = ±1. */
    maxAimOffset: number;
    /** Ускорение снаряда при aim.y = ±1, ед/с². */
    maxAcceleration: number;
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
    },

    participant: {
        /** Максимальная скорость, ед/с. */
        maxSpeed: env("BATTLE_PARTICIPANT_MAX_SPEED", 65),
        /**
         * Время остановки с полной скорости без ввода, с (DODGEPOINT-15): скорость
         * гасится равномерно. 0 — мгновенная остановка. Разгон и смена направления —
         * мгновенно; выбывание, выход и потеря связи — остановка сразу.
         */
        stopTime: env("BATTLE_PARTICIPANT_STOP_TIME", 0.2),
        /** Хитбокс участника. */
        radius: env("BATTLE_PARTICIPANT_RADIUS", 18),
        /** Жизни на старте. */
        startLives: env("BATTLE_PARTICIPANT_START_LIVES", 5),
        /** Неуязвимость после попадания, с. */
        invulnerability: env("BATTLE_PARTICIPANT_INVULNERABILITY", 0),
        /** Неуязвимость участника при входе в битву (старт битвы или добор в идущую), с. */
        spawnInvulnerability: env("BATTLE_PARTICIPANT_SPAWN_INVULNERABILITY", 5),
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
            fireCooldown: env("BATTLE_WEAPON_BASIC_FIRE_COOLDOWN", 0.32),
            projectileSpeed: env("BATTLE_WEAPON_BASIC_PROJECTILE_SPEED", 130),
            projectileLifetime: env("BATTLE_WEAPON_BASIC_PROJECTILE_LIFETIME", 5),
            projectileRadius: env("BATTLE_WEAPON_BASIC_PROJECTILE_RADIUS", 5),
            maxAimOffset: env("BATTLE_WEAPON_BASIC_MAX_AIM_OFFSET", 160),
            maxAcceleration: env("BATTLE_WEAPON_BASIC_MAX_ACCELERATION", 0),
        },
    } as Record<WeaponKindEnum, WeaponConfig>,

    pickup: {
        /** Интервал появления бонуса, с. 0 — бонусы не появляются. */
        spawnInterval: env("BATTLE_PICKUP_SPAWN_INTERVAL", 0.3),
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
