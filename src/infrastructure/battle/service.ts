import logger from "@shared/logger";
import {MessageLogger} from "@shared/persistent-logger";
import JobService from "../job/service";
import EngineStreamContainer from "../grpc/streams/engine.stream.container";
import * as engineProto from "../../contracts/proto/engine";
import BattleProtoMapper from "../grpc/mappers/battle.proto.mapper";
import BattleLeaveProtoMapper from "../grpc/mappers/battle-leave.proto.mapper";
import BattleDisconnectProtoMapper from "../grpc/mappers/battle-disconnect.proto.mapper";

import BattleMatchedUseCase, {BattleMatched} from "../../application/use-cases/engine/battle-init";
import BattleJoinUseCase from "../../application/use-cases/engine/battle-join";
import BattleMoveUseCase from "../../application/use-cases/engine/battle-move";
import BattleLeaveUseCase from "../../application/use-cases/engine/battle-leave";
import BattleDisconnectUseCase from "../../application/use-cases/engine/battle-disconnect";
import BattleTickUseCase from "../../application/use-cases/engine/battle-tick";
import BattleResult from "../../application/use-cases/engine/battle-result";

import BattleId from "../../domain/battle/value-objects/battle-id.vo";
import ProfileId from "../../domain/profile/value-objects/profile-id.vo";
import BattleMove from "../../domain/battle/value-objects/battle-move.vo";
import BattleLeave from "../../domain/battle/value-objects/battle-leave.vo";
import BattleDisconnect from "../../domain/battle/value-objects/battle-disconnect.vo";
import BattleEventTypeEnum from "../../domain/battle/enums/battle-event-type.enum";
import {
    BATTLE_ADMIT_PATH,
    BATTLE_CREATE_PATH,
    BATTLE_DISCONNECT_PATH,
    BATTLE_JOIN_PATH,
    BATTLE_LEAVE_PATH,
} from "../persistent-logger/stream-constant";

/** События, при которых битва публикуется в engine.battle_updated. */
const LIFECYCLE_EVENTS = new Set<BattleEventTypeEnum>([
    BattleEventTypeEnum.BattleStarted,
    BattleEventTypeEnum.BattleFinished,
    BattleEventTypeEnum.BattleCancelled,
    BattleEventTypeEnum.ParticipantJoined,
    BattleEventTypeEnum.ParticipantEliminated,
    BattleEventTypeEnum.ParticipantLeft,
]);

type PublishOptions = {
    /** Публиковать в engine.battle_updated. */
    updated: boolean;
    /** Писать исходящее сообщение в persistent-logger. */
    log: boolean;
    /** Номер шага симуляции для BattleObject.tick (только для снимков шага). */
    tick?: number;
    /** Время мира битвы для BattleObject.world_time_ms (только для снимков шага). */
    worldTimeMs?: number;
    /** Публиковать свойства в engine.battle_properties, даже если интервал не прошёл. */
    properties?: boolean;
};

/**
 * Связка use-cases engine с транспортом: рассылка состояния в BattleChannel,
 * публикации в Kafka (через pg-boss), persistent-logger.
 *
 * Политика публикаций:
 *  - состояние арены рассылается в BattleChannel на каждом шаге симуляции;
 *  - engine.battle_updated — на события жизненного цикла и раз в updatedHeartbeat
 *    секунд для идущей битвы (чтобы сервис battle не счёл её зависшей);
 *  - engine.battle_terminated — при завершении или отмене битвы;
 *  - engine.battle_properties — свойства битвы (BattleProperties) раз в
 *    propertiesInterval секунд, при создании и при завершении битвы.
 * Выход и выбывание участника публикуются в engine.battle_updated — по ним
 * matchmaking видит освободившееся место и добирает игрока.
 */
export class BattleService {
    constructor(
        private readonly battleMatchedUseCase: BattleMatchedUseCase,
        private readonly battleJoinUseCase: BattleJoinUseCase,
        private readonly battleMoveUseCase: BattleMoveUseCase,
        private readonly battleLeaveUseCase: BattleLeaveUseCase,
        private readonly battleDisconnectUseCase: BattleDisconnectUseCase,
        private readonly battleTickUseCase: BattleTickUseCase,
        private readonly jobService: JobService,
        private readonly engineStreamContainer: EngineStreamContainer,
        private readonly messageLogger: MessageLogger,
        private readonly topicBattleStarted: string,
        private readonly topicBattleUpdated: string,
        private readonly topicBattleTerminated: string,
        private readonly topicBattleProperties: string,
        private readonly updatedHeartbeat: number,
        private readonly propertiesInterval: number,
    ) {
    }

    /** Когда свойства битвы последний раз публиковались в engine.battle_properties, мс. */
    private readonly lastPropertiesAt = new Map<string, number>();

    /** Когда битва последний раз публиковалась в engine.battle_updated, мс. */
    private readonly lastUpdatedAt = new Map<string, number>();

    /** Номер последнего шага симуляции битвы (BattleObject.tick). */
    private readonly ticks = new Map<string, number>();

    /** Время мира битвы — сумма dt её шагов, мс (BattleObject.world_time_ms). */
    private readonly worldTimes = new Map<string, number>();

    /**
     * matchmaking.matched: создание битвы (старт) или приём добранных игроков.
     * На поле игроки появятся после своего BattleStart.
     */
    async matched(matched: BattleMatched): Promise<void> {
        const now = new Date();
        const request = {
            battleId: matched.battleId.value,
            joinedPlayerIds: matched.joined.map(id => id.value),
        };

        const result = await this.battleMatchedUseCase.execute(matched, now);

        // Создание битвы и добор участника в логе различаются (DODGEPOINT-35).
        void this.messageLogger.logIn(result.created ? BATTLE_CREATE_PATH : BATTLE_ADMIT_PATH, request);

        if (result.created) {
            const battleObject = BattleProtoMapper.toProto(result.battle, now);

            void this.messageLogger.logOut(BATTLE_CREATE_PATH, battleObject);
            this.jobService.enqueue(this.topicBattleStarted, battleObject);
        }

        this.publish(result, {updated: true, log: false, properties: true});
    }

    /**
     * Игрок подключился к битве (BattleStart).
     * @returns false — engine игрока не принимал или битвы нет: клиент повторит позже.
     */
    async join(battleId: BattleId, profileId: ProfileId): Promise<boolean> {
        void this.messageLogger.logIn(BATTLE_JOIN_PATH, {battleId: battleId.value, profileId: profileId.value});

        const result = await this.battleJoinUseCase.execute(battleId, profileId, new Date());

        if (!result) {
            void this.messageLogger.logOut(BATTLE_JOIN_PATH, {battleId: battleId.value, accepted: false});
            return false;
        }

        if (result.events.length) {
            const battleObject = this.publish(result, {updated: true, log: true});

            void this.messageLogger.logOut(BATTLE_JOIN_PATH, battleObject);
        }

        return result.accepted;
    }

    /**
     * Управляющий пакет. Отклонённые пакеты и пакеты для неизвестных битв
     * не логируются: они идут непрерывно, логировать каждый нельзя.
     *
     * @returns null — битвы нет; false — пакет отклонён; true — принят.
     */
    async move(battleMove: BattleMove): Promise<boolean | null> {
        return this.battleMoveUseCase.execute(battleMove, new Date());
    }

    async leave(battleLeave: BattleLeave): Promise<void> {
        void this.messageLogger.logIn(BATTLE_LEAVE_PATH, BattleLeaveProtoMapper.toProto(battleLeave));

        const result = await this.battleLeaveUseCase.execute(battleLeave, new Date());

        if (!result) {
            this.terminated(battleLeave.battleId);
            return;
        }

        const battleObject = this.publish(result, {updated: result.events.length > 0, log: true});

        void this.messageLogger.logOut(BATTLE_LEAVE_PATH, battleObject);
    }

    async disconnect(battleDisconnect: BattleDisconnect): Promise<void> {
        void this.messageLogger.logIn(BATTLE_DISCONNECT_PATH, BattleDisconnectProtoMapper.toProto(battleDisconnect));

        await this.battleDisconnectUseCase.execute(battleDisconnect, new Date());
    }

    /**
     * Шаг симуляции всех идущих битв. Вызывается BattleTicker.
     * @returns сколько битв прошло шаг.
     */
    async tick(now: Date, dt: number): Promise<number> {
        const results = await this.battleTickUseCase.execute(now, dt);

        for (const result of results) {
            const battleId = result.battle.id.value;
            const lastUpdatedAt = this.lastUpdatedAt.get(battleId) ?? 0;
            const heartbeatDue = now.getTime() - lastUpdatedAt >= this.updatedHeartbeat * 1000;
            const tick = (this.ticks.get(battleId) ?? 0) + 1;
            const worldTimeMs = (this.worldTimes.get(battleId) ?? 0) + dt * 1000;

            this.ticks.set(battleId, tick);
            this.worldTimes.set(battleId, worldTimeMs);

            this.publish(result, {
                updated: heartbeatDue || result.events.some(event => LIFECYCLE_EVENTS.has(event.type)),
                log: false,
                tick,
                worldTimeMs,
            });
        }

        return results.length;
    }

    private publish(result: BattleResult, options: PublishOptions): engineProto.BattleResponse["battle"] {
        const battleObject = BattleProtoMapper.toProto(result.battle);

        if (battleObject && options.tick !== undefined) {
            battleObject.tick = options.tick;
        }

        if (battleObject && options.worldTimeMs !== undefined) {
            battleObject.worldTimeMs = Math.round(options.worldTimeMs);
        }

        const battleId = result.battle.id.value;
        const nowMs = Date.now();

        if (options.updated) {
            this.jobService.enqueue(this.topicBattleUpdated, battleObject);
            this.lastUpdatedAt.set(battleId, nowMs);
        }

        const propertiesDue = nowMs - (this.lastPropertiesAt.get(battleId) ?? 0) >= this.propertiesInterval * 1000;

        if (options.properties || propertiesDue || result.battle.isTerminal()) {
            this.jobService.enqueue(this.topicBattleProperties, BattleProtoMapper.toProperties(result.battle));
            this.lastPropertiesAt.set(battleId, nowMs);
        }

        this.broadcast(battleObject, options.log);

        if (result.battle.isTerminal()) {
            this.lastUpdatedAt.delete(battleId);
            this.lastPropertiesAt.delete(battleId);
            this.ticks.delete(battleId);
            this.worldTimes.delete(battleId);
            this.terminated(result.battle.id);
        }

        return battleObject;
    }

    private broadcast(battleObject: engineProto.BattleResponse["battle"], log: boolean): void {
        try {
            this.engineStreamContainer.broadcast(
                engineProto.BattleResponse.create({battle: battleObject}),
                {log},
            );
        } catch (err) {
            logger.warn({err}, "battle broadcast failed");
        }
    }

    private terminated(battleId: BattleId): void {
        this.jobService.enqueue(this.topicBattleTerminated, {battleId: battleId.value});
    }
}

export default BattleService;
