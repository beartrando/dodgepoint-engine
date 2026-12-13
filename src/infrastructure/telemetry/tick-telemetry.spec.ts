import {EventEmitter} from "events";
import BattleService from "../battle/service";
import EngineStreamContainer from "../grpc/streams/engine.stream.container";
import BattleEntity from "../../domain/battle/battle.entity";
import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../domain/battle/value-objects/battle-player-ids.vo";
import BattleStatus from "../../domain/battle/value-objects/battle-status.vo";
import BattleStatusEnum from "../../domain/battle/enums/battle-status.enum";
import ProfileId from "../../domain/profile/value-objects/profile-id.vo";
import * as engineProto from "../../contracts/proto/engine";

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));

const metricsMock = () => ({
    tickPhases: jest.fn(),
    battleSize: jest.fn(),
    snapshotSize: jest.fn(),
    snapshotWritten: jest.fn(),
    streamBackpressured: jest.fn(),
    streamDrained: jest.fn(),
    streamOpened: jest.fn(),
    streamClosed: jest.fn(),
});

describe("Телеметрия шага engine (DODGEPOINT-31)", () => {
    const battle = BattleEntity.create({
        id: new BattleId("battle-1"),
        playerIds: new BattlePlayerIds([new ProfileId("human"), new ProfileId("bot")]),
        botIds: [new ProfileId("bot")],
        status: new BattleStatus(BattleStatusEnum.Started),
    });

    const service = (metrics: ReturnType<typeof metricsMock>) => new BattleService(
        {} as any, {} as any, {} as any, {} as any, {} as any,
        {
            execute: jest.fn(async (_now, _dt, phases) => {
                if (phases) {
                    phases.simulate += 3;
                    phases.persist += 1;
                }
                return [{battle, events: []}];
            }),
        } as any,
        {} as any,
        {enqueue: jest.fn()} as any,
        {broadcast: jest.fn()} as any,
        {logIn: jest.fn(), logOut: jest.fn()} as any,
        "started", "updated", "terminated", "properties",
        1000, 1000,
        metrics as any,
    );

    it("шаг отдаёт длительности всех фаз и размер каждой битвы", async () => {
        const metrics = metricsMock();

        await service(metrics).tick(new Date(1000), 0.05);

        const [phases] = metrics.tickPhases.mock.calls[0];

        expect(Object.keys(phases).sort()).toEqual(["persist", "publish", "serialize", "simulate", "write"]);
        expect(phases.simulate).toBe(3);
        expect(phases.persist).toBe(1);
        expect(metrics.battleSize).toHaveBeenCalledWith({
            humans: battle.activeParticipants().length - battle.activeParticipants().filter(p => p.id.value === "bot").length,
            bots: battle.activeParticipants().filter(p => p.id.value === "bot").length,
            projectiles: 0,
            pickups: 0,
        });
    });

    it("тип участника для метрик пакетов: бот, человек, неизвестная битва", async () => {
        const subject = service(metricsMock());

        expect(subject.participantKind("battle-1", "bot")).toBe("unknown");

        await subject.tick(new Date(1000), 0.05);

        expect(subject.participantKind("battle-1", "bot")).toBe("bot");
        expect(subject.participantKind("battle-1", "human")).toBe("human");
        expect(subject.participantKind("other", "bot")).toBe("unknown");
    });

    describe("EngineStreamContainer", () => {
        const stream = (writable: boolean) => Object.assign(new EventEmitter(), {
            write: jest.fn(() => writable),
            writableLength: 70_000,
        });

        it("переполненный stream: буфер в момент backpressure и ожидание до drain — один раз до drain", () => {
            const metrics = metricsMock();
            const container = new EngineStreamContainer(undefined, metrics as any);
            const full = stream(false);

            container.add(full as any);
            container.broadcast({battle: {id: "b"}} as any, {log: false});
            container.broadcast({battle: {id: "b"}} as any, {log: false});

            expect(metrics.streamBackpressured).toHaveBeenCalledTimes(1);
            expect(metrics.streamBackpressured).toHaveBeenCalledWith(70_000);
            expect(metrics.streamDrained).not.toHaveBeenCalled();

            full.emit("drain");

            expect(metrics.streamDrained).toHaveBeenCalledTimes(1);
            expect(metrics.streamDrained.mock.calls[0][0]).toBeGreaterThanOrEqual(0);
        });

        it("размер снимка — выборочно, раз в 20 снимков", () => {
            const metrics = metricsMock();
            const container = new EngineStreamContainer(undefined, metrics as any);

            container.add(stream(true) as any);

            for (let i = 0; i < 40; i++) {
                container.broadcast(engineProto.BattleResponse.fromPartial({battle: {id: "b"}}), {log: false});
            }

            expect(metrics.snapshotSize).toHaveBeenCalledTimes(2);
            expect(metrics.snapshotSize.mock.calls[0][0]).toBeGreaterThan(0);
        });
    });
});
