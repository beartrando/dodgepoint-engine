import BattleService from "./service";
import BattleEntity from "../../domain/battle/battle.entity";
import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../domain/battle/value-objects/battle-player-ids.vo";
import BattleStatus from "../../domain/battle/value-objects/battle-status.vo";
import BattleStatusEnum from "../../domain/battle/enums/battle-status.enum";
import ProfileId from "../../domain/profile/value-objects/profile-id.vo";
import {BATTLE_ADMIT_PATH, BATTLE_CREATE_PATH} from "../persistent-logger/stream-constant";

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));

describe("BattleService: создание битвы и добор участника в логе (DODGEPOINT-35)", () => {
    const battle = BattleEntity.create({
        id: new BattleId("battle-1"),
        playerIds: new BattlePlayerIds([new ProfileId("a")]),
        status: new BattleStatus(BattleStatusEnum.Started),
    });

    const setup = (created: boolean) => {
        const logger = {logIn: jest.fn(), logOut: jest.fn()};
        const enqueue = jest.fn();
        const service = new BattleService(
            {execute: jest.fn().mockResolvedValue({battle, events: [], created})} as any,
            {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
            {enqueue} as any,
            {broadcast: jest.fn()} as any,
            logger as any,
            "started", "updated", "terminated", "properties",
            1000, 1000,
        );
        const matched = {battleId: new BattleId("battle-1"), joined: [new ProfileId("b")]} as any;

        return {service, logger, enqueue, matched};
    };

    it("новая битва — BattleCreate и engine.battle_started", async () => {
        const {service, logger, enqueue, matched} = setup(true);

        await service.matched(matched);

        expect(logger.logIn).toHaveBeenCalledWith(BATTLE_CREATE_PATH, {battleId: "battle-1", joinedPlayerIds: ["b"]});
        expect(enqueue).toHaveBeenCalledWith("started", expect.anything());
    });

    it("добор в существующую битву — BattleAdmit, без battle_started", async () => {
        const {service, logger, enqueue, matched} = setup(false);

        await service.matched(matched);

        expect(logger.logIn).toHaveBeenCalledWith(BATTLE_ADMIT_PATH, {battleId: "battle-1", joinedPlayerIds: ["b"]});
        expect(logger.logIn).not.toHaveBeenCalledWith(BATTLE_CREATE_PATH, expect.anything());
        expect(enqueue).not.toHaveBeenCalledWith("started", expect.anything());
    });
});
