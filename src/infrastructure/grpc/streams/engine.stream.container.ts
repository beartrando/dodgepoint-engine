import EngineStream from "../types/engine.stream";
import * as engineProto from "../../../contracts/proto/engine";
import logger from "@shared/logger";
import {injectTraceparent} from "@shared/otel";
import type {MessageLogger} from "@shared/persistent-logger";
import {BATTLE_CHANNEL_PATH} from "../../persistent-logger/stream-constant";
import EngineMetrics from "../../telemetry/engine.metrics";

/** Размер снимка меряется на каждом N-м снимке: кодирование для замера — лишняя работа. */
const SNAPSHOT_SIZE_SAMPLE_EVERY = 20;

export class EngineStreamContainer {

    private readonly streams = new Set<EngineStream>();

    /** Переполненные stream'ы и с какого момента (performance.now()) они ждут drain. */
    private readonly draining = new Map<EngineStream, number>();

    private snapshots = 0;

    constructor(
        private readonly messageLogger?: MessageLogger,
        private readonly metrics?: EngineMetrics,
    ) {
    }

    add(stream: EngineStream): void {
        logger.log('ENGINE STREAM CONNECT');

        if (!this.streams.has(stream)) {
            this.streams.add(stream);
            this.metrics?.streamOpened();
        }
    }

    remove(stream: EngineStream): void {
        logger.log('ENGINE STREAM DISCONNECT');

        if (this.streams.delete(stream)) {
            this.metrics?.streamClosed();
        }

        this.draining.delete(stream);
    }

    /**
     * Разослать ответ во все подключённые stream'ы.
     * log: false — не писать в persistent-logger (снимки шагов симуляции идут слишком часто).
     */
    broadcast(resp: engineProto.BattleResponse, options: { log?: boolean } = {}): void {
        if (!this.size) {
            throw new Error("Engine stream is not connected");
        }

        if (resp.battle && options.log !== false) {
            void this.messageLogger?.logOut(
                BATTLE_CHANNEL_PATH,
                resp.battle,
            );
        }

        resp.traceparent = injectTraceparent();

        if (this.metrics && resp.battle && ++this.snapshots % SNAPSHOT_SIZE_SAMPLE_EVERY === 0) {
            try {
                this.metrics.snapshotSize(engineProto.BattleResponse.encode(resp).finish().length);
            } catch (err) {
                logger.warn({err}, "snapshot size metric failed");
            }
        }

        let backpressured = 0;

        for (const stream of this.streams) {
            if (!stream.write(resp)) {
                backpressured++;
                this.watchDrain(stream);
            }
        }

        this.metrics?.snapshotWritten(this.streams.size, backpressured);
    }


    /**
     * Stream переполнен (write() = false): сколько в буфере сейчас и сколько он
     * будет переполнен — до события drain (DODGEPOINT-31).
     */
    private watchDrain(stream: EngineStream): void {
        if (!this.metrics || this.draining.has(stream)) {
            return;
        }

        this.draining.set(stream, performance.now());
        this.metrics.streamBackpressured(stream.writableLength);

        stream.once("drain", () => {
            const since = this.draining.get(stream);

            this.draining.delete(stream);

            if (since !== undefined) {
                this.metrics?.streamDrained(performance.now() - since);
            }
        });
    }

    get size(): number {
        return this.streams.size;
    }
}

export default EngineStreamContainer;
