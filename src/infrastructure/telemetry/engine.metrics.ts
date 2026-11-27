import {getMeter, type Meter} from "@shared/otel";
import PacketSequenceTracker from "./packet-sequence.tracker";

/** Границы гистограмм интервалов прихода пакетов, мс (намерения — раз в 100 мс). */
const INTERVAL_BUCKETS_MS = [5, 10, 25, 50, 75, 100, 125, 150, 200, 300, 500, 750, 1000];
/** Границы гистограммы длительности шага, мс (бюджет шага при 20 Гц — 50 мс). */
const TICK_DURATION_BUCKETS_MS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 35, 50, 75, 100, 250];
/** Границы гистограммы фактического интервала между шагами, мс. */
const TICK_INTERVAL_BUCKETS_MS = [25, 40, 45, 48, 50, 52, 55, 60, 75, 100, 150, 250, 500];

export type MoveResult = "accepted" | "rejected" | "no_battle";

/**
 * Сетевая телеметрия engine: что приходит из streaming (управляющие пакеты)
 * и как идёт симуляция и рассылка снимков. Только агрегаты по сервису —
 * без разбивки по битвам и участникам.
 */
export class EngineMetrics {
    private readonly moves = new PacketSequenceTracker();

    private readonly moveReceived;
    private readonly moveMissed;
    private readonly moveSeqReset;
    private readonly moveInterval;
    private readonly tickDuration;
    private readonly tickInterval;
    private readonly tickSkipped;
    private readonly snapshotSent;
    private readonly streamWriteBackpressure;
    private readonly streamConnections;

    private activeBattles = 0;

    constructor(meter: Meter = getMeter()) {
        this.moveReceived = meter.createCounter("engine.move.received", {
            description: "Управляющие пакеты, принятые из BattleChannel, по результату обработки",
        });
        this.moveMissed = meter.createCounter("engine.move.missed", {
            description: "Пропущенные управляющие пакеты (разрывы в seq)",
        });
        this.moveSeqReset = meter.createCounter("engine.move.seq_reset", {
            description: "seq не больше предыдущего: клиент переподключился или пакеты переставлены",
        });
        this.moveInterval = meter.createHistogram("engine.move.interval", {
            description: "Интервал между управляющими пакетами одного участника",
            unit: "ms",
            advice: {explicitBucketBoundaries: INTERVAL_BUCKETS_MS},
        });
        this.tickDuration = meter.createHistogram("engine.tick.duration", {
            description: "Длительность шага симуляции всех битв",
            unit: "ms",
            advice: {explicitBucketBoundaries: TICK_DURATION_BUCKETS_MS},
        });
        this.tickInterval = meter.createHistogram("engine.tick.interval", {
            description: "Фактический интервал между шагами симуляции",
            unit: "ms",
            advice: {explicitBucketBoundaries: TICK_INTERVAL_BUCKETS_MS},
        });
        this.tickSkipped = meter.createCounter("engine.tick.skipped", {
            description: "Шаги, пропущенные из-за того, что предыдущий ещё выполнялся",
        });
        this.snapshotSent = meter.createCounter("engine.snapshot.sent", {
            description: "Снимки битв, отправленные в BattleChannel (на каждый stream)",
        });
        this.streamWriteBackpressure = meter.createCounter("engine.stream.backpressure", {
            description: "Записи в BattleChannel, после которых буфер stream переполнен (write() = false)",
        });
        this.streamConnections = meter.createUpDownCounter("engine.stream.connections", {
            description: "Открытые BattleChannel-стримы",
        });

        // Счётчики редких событий создаются сразу: без потерь ряд должен быть 0, а не отсутствовать.
        for (const counter of [this.moveMissed, this.moveSeqReset, this.tickSkipped, this.streamWriteBackpressure]) {
            counter.add(0);
        }

        meter.createObservableGauge("engine.battles.active", {
            description: "Идущие битвы на последнем шаге",
        }).addCallback(result => result.observe(this.activeBattles));
    }

    move(battleId: string, profileId: string, seq: number, result: MoveResult, nowMs = Date.now()): void {
        this.moveReceived.add(1, {result});

        const observation = this.moves.observe(`${battleId}:${profileId}`, seq, nowMs);

        if (observation.missed) {
            this.moveMissed.add(observation.missed);
        }

        if (observation.reset) {
            this.moveSeqReset.add(1);
        }

        if (observation.intervalMs !== null) {
            this.moveInterval.record(observation.intervalMs);
        }
    }

    tick(durationMs: number, intervalMs: number | null, battles: number): void {
        this.tickDuration.record(durationMs);

        if (intervalMs !== null) {
            this.tickInterval.record(intervalMs);
        }

        this.activeBattles = battles;
    }

    tickSkippedOnce(): void {
        this.tickSkipped.add(1);
    }

    snapshotWritten(streams: number, backpressured: number): void {
        this.snapshotSent.add(streams);

        if (backpressured) {
            this.streamWriteBackpressure.add(backpressured);
        }
    }

    streamOpened(): void {
        this.streamConnections.add(1);
    }

    streamClosed(): void {
        this.streamConnections.add(-1);
    }
}

export default EngineMetrics;
