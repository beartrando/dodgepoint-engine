import * as engineProto from '../../../contracts/proto/engine';
import * as emptyProto from '../../../contracts/proto/common/empty';
import logger from "@shared/logger";
import {injectTraceparent, runWithTraceparent} from "@shared/otel";
import type {MessageLogger} from "@shared/persistent-logger";
import BattleEntity from "../../../domain/battle/battle.entity";
import BattleProtoMapper from "../mappers/battle.proto.mapper";
import BattleMoveProtoMapper from "../mappers/battle-move.proto.mapper";
import BattleLeaveProtoMapper from "../mappers/battle-leave.proto.mapper";
import EngineStream from "../types/engine.stream";
import EngineStreamContainer from "../streams/engine.stream.container";
import BattleService from "../../battle/service";
import * as battleProto from '../../../contracts/proto/battle';
import * as grpc from "@grpc/grpc-js";
import callbackError from "./callback.error";
import BattleId from "../../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../../domain/profile/value-objects/profile-id.vo";
import BattleDisconnectProtoMapper from "../mappers/battle-disconnect.proto.mapper";
import {BATTLE_CHANNEL_PATH} from "../../persistent-logger/stream-constant";
import EngineMetrics from "../../telemetry/engine.metrics";

export class EngineHandler {
    constructor(
        private readonly battleService: BattleService,
        private readonly engineStreamContainer: EngineStreamContainer,
        private readonly messageLogger?: MessageLogger,
        private readonly metrics?: EngineMetrics,
    ) {
    }

    /** Добор участника в идущую битву (вызывает orchestration). */
    async join(
        call: grpc.ServerUnaryCall<engineProto.BattleJoinRequest, battleProto.BattleResponse>,
        callback: grpc.sendUnaryData<battleProto.BattleResponse>,
    ) {
        try {
            const battle = await this.battleService.join(
                new BattleId(call.request.battleId),
                new ProfileId(call.request.profileId),
            );

            callback(null, battleProto.BattleResponse.create({battle}));
        } catch (err) {
            logger.error({err}, "engine join failed");
            callbackError(callback, err);
        }
    }

    async battleChannel(call: EngineStream) {

        logger.log('>>> BATTLE CHANNEL RPC RECEIVED');

        this.engineStreamContainer.add(call);

        try {
            // слушаем входящие события от Streaming
            call.on("data", async (event: engineProto.BattleRequest) => {
                await runWithTraceparent(event.traceparent, async () => {
                    try {
                        if (event.create) {
                            void this.messageLogger?.logIn(
                                BATTLE_CHANNEL_PATH,
                                event.create,
                            );
                            const battleEntity: BattleEntity = BattleProtoMapper.toDomain(event.create);
                            await this.battleService.create(battleEntity);
                        } else if (event.start) {
                            // Подтверждение старта больше не требуется: битва стартует при создании.
                        } else if (event.move) {
                            // Управляющие пакеты идут непрерывно — в persistent-logger не пишутся.
                            const battleMove = BattleMoveProtoMapper.toDomain(event.move);
                            const accepted = await this.battleService.move(battleMove);

                            this.metrics?.move(
                                event.move.battleId,
                                event.move.profileId,
                                event.move.seq,
                                accepted === null ? "no_battle" : accepted ? "accepted" : "rejected",
                            );
                        } else if (event.leave) {
                            void this.messageLogger?.logIn(
                                BATTLE_CHANNEL_PATH,
                                event.leave,
                            );
                            const battleLeave = BattleLeaveProtoMapper.toDomain(event.leave);
                            await this.battleService.leave(battleLeave);
                        } else if (event.disconnect) {
                            void this.messageLogger?.logIn(
                                BATTLE_CHANNEL_PATH,
                                event.disconnect,
                            );
                            const battleDisconnect = BattleDisconnectProtoMapper.toDomain(event.disconnect);
                            await this.battleService.disconnect(battleDisconnect);
                        } else if (event.ping) {
                            // logger.info('Streaming-engine stream Ping');
                            const ping = emptyProto.Empty.create({});
                            call.write(engineProto.BattleResponse.create({
                                ping,
                                traceparent: injectTraceparent(),
                            }));
                        }
                    } catch (err: any) {
                        console.error("Event error:", err);
                    }
                });
            });

            call.on("end", () => {
                call.end();
                this.engineStreamContainer.remove(call);
            });

            call.on("error", (err) => {
                this.engineStreamContainer.remove(call);
                console.error("Stream error:", err);
                call.end();
            });

            logger.log('Grpc streaming connection established');
        } catch (err: any) {
            this.engineStreamContainer.remove(call);
            console.error("battleChannel error:", err);
            // callbackError(callback, err);
            call.end();
        }
    }
}

export default EngineHandler;
