import WeaponKindEnum from "../enums/weapon-kind.enum";

/** Темп боя по умолчанию (DODGEPOINT-27): без переменных окружения. */
describe("domainBattleConfig — темп боя", () => {
    const names = [
        "BATTLE_PARTICIPANT_MAX_SPEED",
        "BATTLE_WEAPON_BASIC_PROJECTILE_SPEED",
        "BATTLE_WEAPON_BASIC_PROJECTILE_LIFETIME",
        "BATTLE_WEAPON_BASIC_AUTO_FIRE_INTERVAL",
    ];
    const saved: Record<string, string | undefined> = {};

    let config: typeof import("./config").default;

    beforeAll(() => {
        for (const name of names) {
            saved[name] = process.env[name];
            delete process.env[name];
        }
        jest.isolateModules(() => {
            config = require("./config").default;
        });
    });

    afterAll(() => {
        for (const name of names) {
            if (saved[name] === undefined) delete process.env[name];
            else process.env[name] = saved[name];
        }
    });

    it("скорость движения 195, разгон и торможение 0.5 с, пуля 260 (TASK-73); автоогонь 0.96 с", () => {
        const basic = config.weapons[WeaponKindEnum.Basic];

        expect(config.participant.maxSpeed).toBe(195);
        expect(config.participant.startTime).toBe(0.5);
        expect(config.participant.stopTime).toBe(0.5);
        expect(basic.projectileSpeed).toBe(260);
        expect(basic.autoFireInterval).toBe(0.96);
    });

    it("дальность пули сохранена: 650 ед", () => {
        const basic = config.weapons[WeaponKindEnum.Basic];

        expect(basic.projectileSpeed * basic.projectileLifetime).toBe(650);
    });
});
