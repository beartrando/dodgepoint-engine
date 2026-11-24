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
    /** Срок действия управляющего намерения, с. */
    intentDuration: env("BATTLE_INTENT_DURATION", 0.1),

    arena: {
        width: env("BATTLE_ARENA_WIDTH", 2000),
        height: env("BATTLE_ARENA_HEIGHT", 2000),
    },

    participant: {
        /** Максимальная скорость, ед/с. */
        maxSpeed: env("BATTLE_PARTICIPANT_MAX_SPEED", 260),
        /** Хитбокс участника. */
        radius: env("BATTLE_PARTICIPANT_RADIUS", 18),
        /** Жизни на старте. */
        startLives: env("BATTLE_PARTICIPANT_START_LIVES", 5),
        /** Неуязвимость после попадания, с. */
        invulnerability: env("BATTLE_PARTICIPANT_INVULNERABILITY", 1),
        /** Неуязвимость участника, добавленного в идущую битву, с. */
        spawnInvulnerability: env("BATTLE_PARTICIPANT_SPAWN_INVULNERABILITY", 2),
        /** Минимальная дистанция между участниками при появлении. */
        spawnMinDistance: env("BATTLE_PARTICIPANT_SPAWN_MIN_DISTANCE", 400),
        /** Оружие, которое участник получает при создании битвы. */
        defaultWeapon: WeaponKindEnum.Basic,
    },

    weapons: {
        [WeaponKindEnum.Basic]: {
            autoFireInterval: env("BATTLE_WEAPON_BASIC_AUTO_FIRE_INTERVAL", 0.6),
            fireCooldown: env("BATTLE_WEAPON_BASIC_FIRE_COOLDOWN", 0.2),
            projectileSpeed: env("BATTLE_WEAPON_BASIC_PROJECTILE_SPEED", 620),
            projectileLifetime: env("BATTLE_WEAPON_BASIC_PROJECTILE_LIFETIME", 2.5),
            projectileRadius: env("BATTLE_WEAPON_BASIC_PROJECTILE_RADIUS", 5),
            maxAimOffset: env("BATTLE_WEAPON_BASIC_MAX_AIM_OFFSET", 160),
            maxAcceleration: env("BATTLE_WEAPON_BASIC_MAX_ACCELERATION", 0),
        },
    } as Record<WeaponKindEnum, WeaponConfig>,

    pickup: {
        /** Интервал появления бонуса, с. 0 — бонусы не появляются. */
        spawnInterval: env("BATTLE_PICKUP_SPAWN_INTERVAL", 15),
        /** Сколько бонусов может одновременно лежать на карте. 0 — бонусы не появляются. */
        maxCount: env("BATTLE_PICKUP_MAX_COUNT", 1),
        /** Хитбокс бонуса. */
        radius: env("BATTLE_PICKUP_RADIUS", 14),
        /** Минимальная дистанция от участников при появлении. */
        spawnMinDistance: env("BATTLE_PICKUP_SPAWN_MIN_DISTANCE", 250),
    },
};

export type DomainBattleConfig = typeof domainBattleConfig;

export default domainBattleConfig;
