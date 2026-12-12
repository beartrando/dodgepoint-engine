import MessageService from "./service";
import HealthUseCase from "../../application/use-cases/health/health";
import ReadyzUseCase from "../../application/use-cases/health/readyz";
import * as healthProto from "../../contracts/proto/common/health";

const consumers: Array<{ topic: string; running: boolean }> = [];

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));
jest.mock("../telemetry/kafka-consumer.metrics", () => ({__esModule: true, default: jest.fn()}));
jest.mock("@shared/kafka-manager", () => ({
    createProducer: jest.fn(async () => ({send: jest.fn(), disconnect: jest.fn()})),
    ManagedConsumer: class {
        private readonly state;

        constructor(config: unknown, {topic}: { topic: string }) {
            this.state = {topic, running: false};
            consumers.push(this.state);
        }

        get topic() { return this.state.topic; }
        isRunning() { return this.state.running; }
        async start() { this.state.running = true; }
        async stop() { this.state.running = false; }
    },
}));

describe("MessageService: остановленный consumer виден в health и readiness (TASK-18)", () => {
    const ok = {check: async () => true};

    it("consumer упал — FAIL и ready=false; поднялся — снова OK", async () => {
        const service = new MessageService({clientId: "c", brokers: ["b"], groupId: "g"});
        service.addConsumer("matchmaking.matched", jest.fn());
        const health = new HealthUseCase(service, ok as any, ok as any);
        const readyz = new ReadyzUseCase(service);

        expect((await readyz.execute()).ready).toBe(false); // ещё не запущен

        await service.start();
        expect((await readyz.execute()).ready).toBe(true);
        expect((await health.execute()).status).toBe(healthProto.HealthStatus.HEALTH_STATUS_OK);

        consumers[0].running = false;
        const report = await health.execute();
        expect(report.status).toBe(healthProto.HealthStatus.HEALTH_STATUS_FAIL);
        expect(report.components.message).toBe(healthProto.HealthStatus.HEALTH_STATUS_FAIL);
        expect((await readyz.execute()).ready).toBe(false);

        consumers[0].running = true;
        expect((await readyz.execute()).ready).toBe(true);
    });
});
