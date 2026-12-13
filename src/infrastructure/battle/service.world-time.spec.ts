import BattleService from "./service";
import BattleEntity from "../../domain/battle/battle.entity";
import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../domain/battle/value-objects/battle-player-ids.vo";
import BattleStatus from "../../domain/battle/value-objects/battle-status.vo";
import BattleStatusEnum from "../../domain/battle/enums/battle-status.enum";
import ProfileId from "../../domain/profile/value-objects/profile-id.vo";

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));

describe("BattleService: время мира в снимке (DODGEPOINT-16)", () => {
    const battle = BattleEntity.create({
        id: new BattleId("battle-1"),
        playerIds: new BattlePlayerIds([new ProfileId("a")]),
        status: new BattleStatus(BattleStatusEnum.Started),
    });

    const broadcast = jest.fn();
    const service = new BattleService(
        {} as any, {} as any, {} as any, {} as any, {} as any,
        {execute: jest.fn().mockResolvedValue([{battle, events: []}])} as any,
        {} as any,
        {enqueue: jest.fn()} as any,
        {broadcast} as any,
        {logIn: jest.fn(), logOut: jest.fn()} as any,
        "started", "updated", "terminated", "properties",
        1000, 1000,
    );

    const snapshots = () => broadcast.mock.calls.map(([response]) => response.battle);

    it("tick растёт на 1, world_time_ms — сумма dt шагов (шаг по реальному времени)", async () => {
        await service.tick(new Date(1000), 0.05);
        await service.tick(new Date(1070), 0.07);
        await service.tick(new Date(1115), 0.045);

        expect(snapshots().map(b => b.tick)).toEqual([1, 2, 3]);
        expect(snapshots().map(b => b.worldTimeMs)).toEqual([50, 120, 165]);
    });
});
