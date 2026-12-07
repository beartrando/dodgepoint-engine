import {getMeter, type Meter} from "@shared/otel";
import PacketSequenceTracker from "./packet-sequence.tracker";

/** Границы гистограмм интервалов прихода пакетов, мс (намерения — раз в 100 мс). */
const INTERVAL_BUCKETS_MS = [5, 10, 25, 50, 75, 100, 125, 150, 200, 300, 500, 750, 1000];
/** Границы гистограммы длительности шага, мс (бюджет шага при 20 Гц — 50 мс). */
const TICK_DURATION_BUCKETS_MS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 35, 50, 75, 100, 250];
/** Границы гистограммы фактического интервала между шагами, мс. */
const TICK_INTERVAL_BUCKETS_MS = [25, 40, 45, 48, 50, 52, 55, 60, 75, 100, 150, 250, 500];

/** Границы гистограммы отставания шага от расписания, мс. */
const TICK_LATENESS_BUCKETS_MS = [1, 2, 5, 10, 20, 35, 50, 75, 100, 250, 500, 1000];
/** Границы гистограмм размера боя (участники, снаряды, бонусы на шаге). */
const BATTLE_SIZE_BUCKETS = [0, 1, 2, 3, 5, 8, 10, 15, 20, 30, 50, 75, 100, 150, 200];
/** Границы гистограммы размера снимка, байты. */
const SNAPSHOT_BYTES_BUCKETS = [256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072];
/** Границы гистограммы ожидания drain у stream, мс. */
const DRAIN_WAIT_BUCKETS_MS = [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];
/** Границы гистограммы заполненности буфера stream при backpressure, байты. */
const BUFFERED_BYTES_BUCKETS = [16384, 32768, 65536, 131072, 262144, 524288, 1048576, 4194304];

export type MoveResult = "accepted" | "rejected" | "no_battle";

/** Кто прислал управляющий пакет: бот, человек или неизвестно (битвы нет в engine). */
export type ParticipantKind = "bot" | "human" | "unknown";

/** Фаза шага симуляции (DODGEPOINT-31). */
export type TickPhase = "simulate" | "persist" | "serialize" | "publish" | "write";

/** Размер одной битвы на шаге. */
export type BattleSize = { humans: number; bots: number; projectiles: number; pickups: number };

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
    private readonly tickLateness;
    private readonly tickPhase;
    private readonly battleParticipants;
    private readonly battleProjectiles;
    private readonly battlePickups;
    private readonly snapshotBytes;
    private readonly streamDrainWait;
    private readonly streamBufferedBytes;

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

        this.tickLateness = meter.createHistogram("engine.tick.lateness", {
            description: "Отставание фактического старта шага от расписания (tickRate)",
            unit: "ms",
            advice: {explicitBucketBoundaries: TICK_LATENESS_BUCKETS_MS},
        });
        this.tickPhase = meter.createHistogram("engine.tick.phase", {
            description: "Длительность фазы шага всех битв: simulate, persist (Redis), serialize (снимок), publish (Kafka), write (BattleChannel)",
            unit: "ms",
            advice: {explicitBucketBoundaries: TICK_DURATION_BUCKETS_MS},
        });
        this.battleParticipants = meter.createHistogram("engine.battle.participants", {
            description: "Активные участники битвы на шаге, по типу (kind = human | bot)",
            advice: {explicitBucketBoundaries: BATTLE_SIZE_BUCKETS},
        });
        this.battleProjectiles = meter.createHistogram("engine.battle.projectiles", {
            description: "Снаряды битвы на шаге",
            advice: {explicitBucketBoundaries: BATTLE_SIZE_BUCKETS},
        });
        this.battlePickups = meter.createHistogram("engine.battle.pickups", {
            description: "Бонусы битвы на шаге",
            advice: {explicitBucketBoundaries: BATTLE_SIZE_BUCKETS},
        });
        this.snapshotBytes = meter.createHistogram("engine.snapshot.bytes", {
            description: "Размер сообщения со снимком битвы в BattleChannel (выборочно)",
            unit: "By",
            advice: {explicitBucketBoundaries: SNAPSHOT_BYTES_BUCKETS},
        });
        this.streamDrainWait = meter.createHistogram("engine.stream.drain_wait", {
            description: "Сколько stream BattleChannel был переполнен: от write() = false до drain",
            unit: "ms",
            advice: {explicitBucketBoundaries: DRAIN_WAIT_BUCKETS_MS},
        });
        this.streamBufferedBytes = meter.createHistogram("engine.stream.buffered_bytes", {
            description: "Заполненность буфера stream BattleChannel в момент backpressure",
            unit: "By",
            advice: {explicitBucketBoundaries: BUFFERED_BYTES_BUCKETS},
        });

        // Счётчики редких событий создаются сразу: без потерь ряд должен быть 0, а не отсутствовать.
        for (const counter of [this.tickSkipped, this.streamWriteBackpressure]) {
            counter.add(0);
        }

        for (const counter of [this.moveMissed, this.moveSeqReset]) {
            for (const kind of ["bot", "human"] satisfies ParticipantKind[]) {
                counter.add(0, {kind});
            }
        }

        meter.createObservableGauge("engine.battles.active", {
            description: "Идущие битвы на последнем шаге",
        }).addCallback(result => result.observe(this.activeBattles));
    }

    move(
        battleId: string,
        profileId: string,
        seq: number,
        result: MoveResult,
        kind: ParticipantKind = "unknown",
        nowMs = Date.now(),
    ): void {
        this.moveReceived.add(1, {result, kind});

        const observation = this.moves.observe(`${battleId}:${profileId}`, seq, nowMs);

        if (observation.missed) {
            this.moveMissed.add(observation.missed, {kind});
        }

        if (observation.reset) {
            this.moveSeqReset.add(1, {kind});
        }

        if (observation.intervalMs !== null) {
            this.moveInterval.record(observation.intervalMs, {kind});
        }
    }

    tick(durationMs: number, intervalMs: number | null, battles: number): void {
        this.tickDuration.record(durationMs);

        if (intervalMs !== null) {
            this.tickInterval.record(intervalMs);
        }

        this.activeBattles = battles;
    }

    /** Отставание старта шага от расписания, мс. */
    tickLate(latenessMs: number): void {
        this.tickLateness.record(Math.max(0, latenessMs));
    }

    tickPhases(phases: Partial<Record<TickPhase, number>>): void {
        for (const [phase, ms] of Object.entries(phases)) {
            this.tickPhase.record(ms, {phase});
        }
    }

    battleSize(size: BattleSize): void {
        this.battleParticipants.record(size.humans, {kind: "human"});
        this.battleParticipants.record(size.bots, {kind: "bot"});
        this.battleProjectiles.record(size.projectiles);
        this.battlePickups.record(size.pickups);
    }

    snapshotSize(bytes: number): void {
        this.snapshotBytes.record(bytes);
    }

    streamBackpressured(bufferedBytes: number): void {
        this.streamBufferedBytes.record(bufferedBytes);
    }

    streamDrained(waitMs: number): void {
        this.streamDrainWait.record(waitMs);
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
