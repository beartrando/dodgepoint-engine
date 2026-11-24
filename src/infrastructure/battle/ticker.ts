import logger from "@shared/logger";
import BattleService from "./service";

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

    constructor(
        private readonly battleService: BattleService,
        private readonly tickRate: number,
    ) {
        if (!(tickRate > 0)) {
            throw new Error("Battle tick rate must be positive");
        }
    }

    start(): void {
        if (this.timer) {
            return;
        }

        this.lastTickAt = Date.now();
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
        if (this.running) {
            return;
        }

        this.running = true;

        const nowMs = Date.now();
        const dt = Math.min((nowMs - this.lastTickAt) / 1000, MAX_DT);

        this.lastTickAt = nowMs;

        try {
            await this.battleService.tick(new Date(nowMs), dt);
        } catch (err) {
            logger.error({err}, "battle tick failed");
        } finally {
            this.running = false;
        }
    }
}

export default BattleTicker;
