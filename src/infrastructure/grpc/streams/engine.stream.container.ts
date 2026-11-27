import EngineStream from "../types/engine.stream";
import * as engineProto from "../../../contracts/proto/engine";
import logger from "@shared/logger";
import {injectTraceparent} from "@shared/otel";
import type {MessageLogger} from "@shared/persistent-logger";
import {BATTLE_CHANNEL_PATH} from "../../persistent-logger/stream-constant";
import EngineMetrics from "../../telemetry/engine.metrics";

export class EngineStreamContainer {

    private readonly streams = new Set<EngineStream>();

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

        let backpressured = 0;

        for (const stream of this.streams) {
            if (!stream.write(resp)) {
                backpressured++;
            }
        }

        this.metrics?.snapshotWritten(this.streams.size, backpressured);
    }


    get size(): number {
        return this.streams.size;
    }
}

export default EngineStreamContainer;
