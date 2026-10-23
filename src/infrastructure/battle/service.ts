import {randomUUID} from "crypto";
import {TimerServiceInterface} from "@shared/timer";
import JobService from "../job/service";
import BattleLeaveUseCase from "../../application/use-cases/engine/battle-leave";
import BattleMoveUseCase from "../../application/use-cases/engine/battle-move";
import BattleCreateUseCase from "../../application/use-cases/engine/battle-init";
import BattleLeave from "../../domain/battle/value-objects/battle-leave.vo";
import BattleEntity from "../../domain/battle/battle.entity";
import EngineStreamContainer from "../grpc/streams/engine.stream.container";
import * as engineProto from "../../contracts/proto/engine";
import * as battleProto from "../../contracts/proto/battle";
import BattleProtoMapper from "../grpc/mappers/battle.proto.mapper";
import BattleMoveProtoMapper from "../grpc/mappers/battle-move.proto.mapper";
import BattleStartProtoMapper from "../grpc/mappers/battle-start-proto.mapper";
import BattleLeaveProtoMapper from "../grpc/mappers/battle-leave.proto.mapper";
import BattleMove from "../../domain/battle/value-objects/battle-move.vo";
import BattleStatusEnum from "../../domain/battle/enums/battle-status.enum";
import BattleStatus from "../../domain/battle/value-objects/battle-status.vo";
import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import BattleStart from "../../domain/battle/value-objects/battle-start.vo";
import BattleTimeoutUseCase from "../../application/use-cases/engine/battle-timeout";
import BattleStartUseCase from "../../application/use-cases/engine/battle-start";
import logger from "@shared/logger";
import {MessageLogger} from "@shared/persistent-logger";
import {
    BATTLE_CREATE_PATH,
    BATTLE_LEAVE_PATH,
    BATTLE_MOVE_PATH,
    BATTLE_START_PATH,
    BATTLE_TIMEOUT_PATH
} from "../persistent-logger/stream-constant";

export class BattleService {
    constructor(
        private readonly battleTimeoutUseCase: BattleTimeoutUseCase,
        private readonly battleCreateUseCase: BattleCreateUseCase,
        private readonly battleMoveUseCase: BattleMoveUseCase,
        private readonly battleStartUseCase: BattleStartUseCase,
        private readonly battleLeaveUseCase: BattleLeaveUseCase,
        private readonly timerService: TimerServiceInterface<string, BattleId>,
        private readonly jobService: JobService,
        private readonly engineStreamContainer: EngineStreamContainer,
        private readonly messageLogger: MessageLogger,
        private readonly topicBattleStarted: string,
        private readonly topicBattleUpdated: string,
        private readonly topicBattleTerminated: string,
        private readonly battleTurnTimeLimit: number,
        private readonly battleStartTimeLimit: number,
    ) {
    }

    async timeout(battleId: BattleId): Promise<void> {
        const trackId = randomUUID();

        const battleEntity = await this.battleTimeoutUseCase.execute(battleId);
        if (battleEntity) {
            const battleObject = BattleProtoMapper.toProto(battleEntity);

            this.jobService.enqueue(this.topicBattleUpdated, this.tracedBattle(trackId, battleObject));

            const resp = engineProto.BattleResponse.create({battle: battleObject, trackId})
            // logger.log(resp);

            try {
                this.engineStreamContainer.broadcast(resp);
            } catch (err) {
                logger.warn({err});
            }
        } else {
            this.jobService.enqueue(this.topicBattleTerminated, this.tracedBattleId(trackId, battleId));
        }

        void this.messageLogger.logOut(
            BATTLE_TIMEOUT_PATH,
            {battleId: battleId.value},
            trackId,
        );
        this.timerService.stop(battleId.value);
    }

    async create(battleEntity: BattleEntity, trackId?: string): Promise<void> {

        void this.messageLogger.logIn(
            BATTLE_CREATE_PATH,
            BattleProtoMapper.toProto(battleEntity),
            trackId,
        );

        const initedBattle = await this.battleCreateUseCase.execute(battleEntity);

        this.timerService.restart(
            initedBattle.id.value,
            initedBattle.id,
            this.battleStartTimeLimit
        );

        const battleObject = BattleProtoMapper.toProto(initedBattle);


        void this.messageLogger.logOut(
            BATTLE_CREATE_PATH,
            battleObject,
            trackId,
        );

        this.jobService.enqueue(this.topicBattleStarted, this.tracedBattle(trackId, battleObject));
        this.jobService.enqueue(this.topicBattleUpdated, this.tracedBattle(trackId, battleObject));

        const resp = engineProto.BattleResponse.create({battle: battleObject, trackId})
        // logger.log(resp);

        this.engineStreamContainer.broadcast(resp);
    }

    async move(battleMove: BattleMove, trackId?: string): Promise<void> {

        void this.messageLogger.logIn(
            BATTLE_MOVE_PATH,
            BattleMoveProtoMapper.toProto(battleMove),
            trackId,
        );

        const battleEntity = await this.battleMoveUseCase.execute(battleMove);

        if (!battleEntity) {

            this.jobService.enqueue(this.topicBattleTerminated, this.tracedBattleId(trackId, battleMove.battleId));

            return;
        }

        this.timerService.restart(
            battleEntity.id.value,
            battleEntity.id,
            this.battleTurnTimeLimit
        );

        const battleObject = BattleProtoMapper.toProto(battleEntity);

        this.jobService.enqueue(this.topicBattleUpdated, this.tracedBattle(trackId, battleObject));

        const resp = engineProto.BattleResponse.create({battle: battleObject, trackId})

        this.engineStreamContainer.broadcast(resp);

        if (battleEntity.status.equals(BattleStatus.create(BattleStatusEnum.Finished))) {

            this.jobService.enqueue(this.topicBattleTerminated, this.tracedBattleId(trackId, battleEntity.id));

            this.timerService.stop(battleEntity.id.value);
        }

        void this.messageLogger.logOut(
            BATTLE_MOVE_PATH,
            battleObject,
            trackId,
        );
    }

    async start(battleStart: BattleStart, trackId?: string): Promise<void> {
        void this.messageLogger.logIn(
            BATTLE_START_PATH,
            BattleStartProtoMapper.toProto(battleStart),
            trackId,
        );

        const battleEntity = await this.battleStartUseCase.execute(battleStart);

        if (!battleEntity) {

            this.jobService.enqueue(this.topicBattleTerminated, this.tracedBattleId(trackId, battleStart.battleId));
            return;
        }

        if (!battleEntity.status.equals(BattleStatus.create(BattleStatusEnum.Started))) {
            return;
        }

        this.timerService.restart(
            battleEntity.id.value,
            battleEntity.id,
            this.battleTurnTimeLimit,
        );

        const battleObject = BattleProtoMapper.toProto(battleEntity);

        this.jobService.enqueue(this.topicBattleUpdated, this.tracedBattle(trackId, battleObject));

        const resp = engineProto.BattleResponse.create({battle: battleObject, trackId})

        this.engineStreamContainer.broadcast(resp);

        void this.messageLogger.logOut(
            BATTLE_START_PATH,
            battleObject,
            trackId,
        );
    }

    async leave(battleLeave: BattleLeave, trackId?: string): Promise<void> {

        void this.messageLogger.logIn(
            BATTLE_LEAVE_PATH,
            BattleLeaveProtoMapper.toProto(battleLeave),
            trackId,
        );

        const battleEntity = await this.battleLeaveUseCase.execute(battleLeave);
        logger.log(battleEntity);

        if (battleEntity) {

            const battleObject = BattleProtoMapper.toProto(battleEntity);

            this.jobService.enqueue(this.topicBattleUpdated, this.tracedBattle(trackId, battleObject));

            const resp = engineProto.BattleResponse.create({battle: battleObject, trackId})

            this.engineStreamContainer.broadcast(resp);

            void this.messageLogger.logOut(
                BATTLE_LEAVE_PATH,
                battleObject,
                trackId,
            );
        } else {
            this.jobService.enqueue(this.topicBattleTerminated, this.tracedBattleId(trackId, battleLeave.battleId));
        }

        this.timerService.stop(battleLeave.battleId.value);
    }

    private tracedBattle(trackId: string | undefined, battle: battleProto.BattleObject): battleProto.TracedBattle {
        return battleProto.TracedBattle.create({trackId, battle});
    }

    private tracedBattleId(trackId: string | undefined, battleId: BattleId): battleProto.TracedBattleId {
        return battleProto.TracedBattleId.create({trackId, battleId: battleId.value});
    }

}

export default BattleService;
