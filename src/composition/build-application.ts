import Application from "../application/application";

import {ElasticService, MessageLogger, OperationLogger} from "@shared/persistent-logger";
import elasticConfig from "../infrastructure/persistent-logger/elastic.config";
import messagesConfig from "../infrastructure/persistent-logger/persistent-logger-messages.config";
import BattleOperationLogger from "../infrastructure/persistent-logger/battle-operation-logger";

import HealthUseCase from "../application/use-cases/health/health";
import LivezUseCase from "../application/use-cases/health/livez";
import ReadyzUseCase from "../application/use-cases/health/readyz";
import StatusUseCase from "../application/use-cases/health/status";

import BattleMatchedUseCase from "../application/use-cases/engine/battle-init";
import BattleMoveUseCase from "../application/use-cases/engine/battle-move";
import BattleLeaveUseCase from "../application/use-cases/engine/battle-leave";
import BattleDisconnectUseCase from "../application/use-cases/engine/battle-disconnect";
import BattleTickUseCase from "../application/use-cases/engine/battle-tick";
import BattleRestoreUseCase from "../application/use-cases/engine/battle-restore";

import GrpcService from "../infrastructure/grpc/service";
import grpcConfig from "../infrastructure/grpc/grpc.config";
import EngineHandler from "../infrastructure/grpc/handlers/engine.handler";
import HealthHandler from "../infrastructure/grpc/handlers/health.handler";

import AuthService from "../infrastructure/auth/service";
import authConfig from "../infrastructure/auth/config";

import CacheService from "../infrastructure/cache/service";
import CacheStore from "../infrastructure/cache/cache-store";
import redisConfig from "../infrastructure/cache/config/redis.config";
import BattleCacheMapper from "../infrastructure/cache/mappers/battle.cache.mapper";

import CachedIdStateStore from "../infrastructure/state-store/state-stores/cached-id-state-store";
import StateStoreService from "../infrastructure/state-store/service";

import JobService from "../infrastructure/job/service";
import jobConfig from "../infrastructure/job/job.config";

import MessageService from "../infrastructure/message/service";
import messageConfig from "../infrastructure/message/configs/message.config";
import messageConsumersConfig from "../infrastructure/message/configs/consumers.config";
import MatchmakingMatchedConsumer from "../infrastructure/message/consumers/matchmaking-matched.consumer";
import BattleCloseConsumer from "../infrastructure/message/consumers/battle-close.consumer";
import BattleCloseUseCase from "../application/use-cases/engine/battle-close";
import messageProducersConfig from "../infrastructure/message/configs/producers.config";

import domainBattleConfig from "../domain/battle/config/config";
import BattleEntity from "../domain/battle/battle.entity";
import BattleService from "../infrastructure/battle/service";
import EngineStreamContainer from "../infrastructure/grpc/streams/engine.stream.container";
import BattleId from "../domain/battle/value-objects/battle-id.vo";
import BattleJoinUseCase from "../application/use-cases/engine/battle-join";
import BattleTicker from "../infrastructure/battle/ticker";
import EngineMetrics from "../infrastructure/telemetry/engine.metrics";
import battleServiceConfig from "../infrastructure/battle/config";

function buildApplication() {
    // Infrastructure
    const authService = new AuthService(authConfig);

    // Elasticsearch: операции битв — в индекс по умолчанию (ELASTIC_INDEX, battle-operations),
    // транспортные сообщения in/out — в ELASTIC_MESSAGES_INDEX (service-messages).
    const elasticService = new ElasticService(elasticConfig);

    const messageLogger = new MessageLogger(elasticService, messagesConfig);

    const battleOperationLogger = new BattleOperationLogger(
        new OperationLogger(elasticService, {service: messagesConfig.service}),
    );


    const cacheService = new CacheService(redisConfig);

    const jobService = new JobService(
        jobConfig,
        messageConfig,
        messageProducersConfig,
    );

    // Cache stores
    const battleCacheStore = new CacheStore(
        "engine:",
        "engine:index",
        BattleCacheMapper,
    );

    cacheService.register(
        "battle",
        battleCacheStore,
    );

    // State stores
    const stateStoreService = new StateStoreService();

    const battleStateStore = new CachedIdStateStore<BattleEntity>(
        battleCacheStore,
        battleServiceConfig.closedTtl,
    );

    stateStoreService.register(
        "battle",
        battleStateStore,
    );

    // Battle use cases

    const battleMatchedUseCase = new BattleMatchedUseCase(battleStateStore);

    const battleMoveUseCase = new BattleMoveUseCase(battleStateStore);

    const battleJoinUseCase = new BattleJoinUseCase(battleStateStore);

    const battleLeaveUseCase = new BattleLeaveUseCase(battleStateStore);

    const battleDisconnectUseCase = new BattleDisconnectUseCase(battleStateStore);

    const battleTickUseCase = new BattleTickUseCase(battleStateStore, battleServiceConfig.persistInterval);

    const battleRestoreUseCase = new BattleRestoreUseCase(battleStateStore);

    const engineMetrics = new EngineMetrics();

    const engineStreamContainer = new EngineStreamContainer(messageLogger, engineMetrics);

    const battleService = new BattleService(
        battleMatchedUseCase,
        battleJoinUseCase,
        battleMoveUseCase,
        battleLeaveUseCase,
        battleDisconnectUseCase,
        battleTickUseCase,
        new BattleCloseUseCase(battleStateStore),
        jobService,
        engineStreamContainer,
        messageLogger,
        messageProducersConfig.battleStarted,
        messageProducersConfig.battleUpdated,
        messageProducersConfig.battleTerminated,
        messageProducersConfig.battleProperties,
        battleServiceConfig.updatedHeartbeat,
        battleServiceConfig.propertiesInterval,
        engineMetrics,
        battleOperationLogger,
    );

    // Цикл симуляции
    const battleTicker = new BattleTicker(
        battleService,
        domainBattleConfig.tickRate,
        engineMetrics,
    );


    const statusUseCase = new StatusUseCase();
    const livezUseCase = new LivezUseCase();

    // Handlers
    const engineHandler = new EngineHandler(
        battleService,
        engineStreamContainer,
        messageLogger,
        engineMetrics,
    );

    // Message consumers
    const matchmakingMatchedConsumer = new MatchmakingMatchedConsumer(
        battleService
    );

    const messageService = new MessageService(
        messageConfig,
    );

    messageService.addConsumer(
        messageConsumersConfig.matchmakingMatched,
        matchmakingMatchedConsumer.execute.bind(matchmakingMatchedConsumer),
    );

    const battleCloseConsumer = new BattleCloseConsumer(battleService);

    messageService.addConsumer(
        messageConsumersConfig.battleClose,
        battleCloseConsumer.execute.bind(battleCloseConsumer),
    );

    // Health
    const healthUseCase = new HealthUseCase(
        messageService,
        jobService,
        cacheService,
    );

    const readyzUseCase = new ReadyzUseCase(messageService);

    const healthHandler = new HealthHandler(
        healthUseCase,
        statusUseCase,
        livezUseCase,
        readyzUseCase,
    );

    // Transport
    const grpcService = new GrpcService(
        grpcConfig.port,
        engineHandler,
        healthHandler,
    );

    return new Application(
        grpcService,
        battleTicker,
        stateStoreService,
        jobService,
        messageService,
        cacheService,
        elasticService,
        battleRestoreUseCase,
    );
}

export default buildApplication;
