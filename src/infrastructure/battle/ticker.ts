import logger from "@shared/logger";
import BattleService from "./service";
import EngineMetrics from "../telemetry/engine.metrics";

/** Верхняя граница шага, с: после паузы процесса мир не «прыгает» на большое расстояние. */
const MAX_DT = 0.25;

/**
 * Цикл симуляции: с частотой tickRate вызывает шаг всех идущих битв.
 * dt — фактически прошедшее с прошлого шага время (не больше MAX_DT),
 * чтобы движение соответствовало серверному времени, от которого считаются сроки.
 * Шаги не перекрываются: если предыдущий ещё идёт, очередной пропускается.
 */
export class BattleTicker {
    private timer: NodeJS.Timeout | null = null;
    private running = false;
    private lastTickAt = 0;
    /** Когда таймер сработал прошлый раз (в том числе если шаг был пропущен). */
    private lastFiredAt = 0;

    constructor(
        private readonly battleService: BattleService,
        private readonly tickRate: number,
        private readonly metrics?: EngineMetrics,
    ) {
        if (!(tickRate > 0)) {
            throw new Error("Battle tick rate must be positive");
        }
    }

    start(): void {
        if (this.timer) {
            return;
        }

        this.lastTickAt = 0;
        this.lastFiredAt = 0;
        this.timer = setInterval(() => void this.step(), 1000 / this.tickRate);

        logger.info(`⏱ Battle ticker started at ${this.tickRate} Hz`);
    }

    stop(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    private async step(): Promise<void> {
        const firedAt = Date.now();

        // Опоздание срабатывания таймера против периода (DODGEPOINT-31): setInterval
        // планирует следующее срабатывание от фактического, так что это и есть отставание
        // от расписания — задержка event loop, которую не видно в tick.duration.
        if (this.lastFiredAt) {
            this.metrics?.tickLate(firedAt - this.lastFiredAt - 1000 / this.tickRate);
        }

        this.lastFiredAt = firedAt;

        if (this.running) {
            this.metrics?.tickSkippedOnce();
            return;
        }

        this.running = true;

        const nowMs = Date.now();
        const intervalMs = this.lastTickAt ? nowMs - this.lastTickAt : null;
        const dt = Math.min((intervalMs ?? 1000 / this.tickRate) / 1000, MAX_DT);

        this.lastTickAt = nowMs;

        try {
            const startedAt = performance.now();
            const battles = await this.battleService.tick(new Date(nowMs), dt);

            this.metrics?.tick(performance.now() - startedAt, intervalMs, battles);
        } catch (err) {
            logger.error({err}, "battle tick failed");
        } finally {
            this.running = false;
        }
    }
}

export default BattleTicker;
