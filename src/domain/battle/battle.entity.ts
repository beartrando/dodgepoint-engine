import BattlePlayerIds from "./value-objects/battle-player-ids.vo";
import BattleStatus from "./value-objects/battle-status.vo";
import BattleStatusEnum from "./enums/battle-status.enum";
import BattleId from "./value-objects/battle-id.vo";
import BattleMap from "./value-objects/battle-map.vo";
import ProfileId from "../profile/value-objects/profile-id.vo";
import ParticipantEntity from "./entities/participant.entity";
import ProjectileEntity from "./entities/projectile.entity";
import BeamEntity from "./entities/beam.entity";
import BeamId from "./value-objects/beam-id.vo";
import PickupEntity from "./entities/pickup.entity";
import ProjectileId from "./value-objects/projectile-id.vo";
import PickupId from "./value-objects/pickup-id.vo";
import domainBattleConfig from "./config/config";
import GameEnum from "./enums/game.enum";

/**
 * Игрок, принятый из matchmaking, но ещё не подключившийся (BattleStart):
 * на поле его нет, место в битве за ним.
 */
export type PendingParticipant = {
    id: ProfileId;
    /** Когда принят; не подключился за startTimeout — выходит из битвы. */
    admittedAt: Date;
};

export type BattleEntityProps = {
    id: BattleId;
    playerIds: BattlePlayerIds;
    botIds?: ProfileId[];
    status?: BattleStatus;
    map?: BattleMap;
    participants?: ParticipantEntity[];
    pending?: PendingParticipant[];
    projectiles?: ProjectileEntity[];
    pickups?: PickupEntity[];
    /** Лучи лазеров (DODGEPOINT-38); нет в снимках старого формата. */
    beams?: BeamEntity[];
    createdAt?: Date;
    finishedAt?: Date | null;
    sequence?: number;
    nextPickupAt?: Date | null;
    pickupTarget?: number;
    lastEliminationAt?: Date | null;
    /** Сдвиг стены лутбоксами арены (DODGEPOINT-39), ед; нет в снимках старого формата. */
    arenaOffset?: number;
    /** Ещё не применённый сдвиг стены от подобранных лутбоксов, ед. */
    arenaPending?: number;
    arenaShownOffset?: number;
    /** Тренировка (TASK-2); нет в снимках старого формата. */
    training?: boolean;
    /** Игра (TASK-60); нет в снимках старого формата — Dodgepoint. */
    game?: GameEnum;
};

const TERMINAL_STATUSES = [
    BattleStatusEnum.Finished,
    BattleStatusEnum.Cancelled,
];

/**
 * Битва — корень агрегата. Все изменения мира проходят через неё
 * (через BattleDomain → операции).
 *
 * Инварианты:
 *  - участник с данным ProfileId в битве один;
 *  - ожидающий подключения (pending) не бывает активным участником;
 *  - все объекты находятся в пределах карты;
 *  - шаг симуляции и намерения обрабатываются только в STARTED;
 *  - finishedAt задан тогда и только тогда, когда статус терминальный.
 */
export class BattleEntity {
    constructor(
        readonly id: BattleId,
        public playerIds: BattlePlayerIds,
        /** Боты, когда-либо входившие в битву (по данным matchmaking). */
        public botIds: ProfileId[],
        public status: BattleStatus,
        public map: BattleMap,
        public participants: ParticipantEntity[],
        /** Приняты из matchmaking, ждут своего BattleStart. */
        public pending: PendingParticipant[],
        public projectiles: ProjectileEntity[],
        public pickups: PickupEntity[],
        public createdAt: Date,
        public finishedAt: Date | null,
        /** Счётчик для идентификаторов снарядов и бонусов внутри битвы. */
        public sequence: number,
        /** Когда появится следующий бонус; пусто — не запланирован. */
        public nextPickupAt: Date | null,
        /** Целевое число бонусов на карте (адаптируется к темпу выбываний). */
        public pickupTarget: number,
        /** Последнее окончательное выбывание; пусто — с начала битвы не было. */
        public lastEliminationAt: Date | null,
        /** Лучи лазеров (DODGEPOINT-38). */
        public beams: BeamEntity[] = [],
        /**
         * Сдвиг стены лутбоксами «арена шире / уже» (DODGEPOINT-39) относительно
         * радиуса по времени, ед: + шире, − уже. Применяет ArenaShrinker.
         */
        public arenaOffset: number = 0,
        /** Подобрано, но ещё не применено (ArenaShrinker ограничит пределами арены). */
        public arenaPending: number = 0,
        /** Сколько из arenaOffset уже дошло до стены (стена едет плавно). */
        public arenaShownOffset: number = 0,
        /** Тренировка (TASK-2): боты двигаются, но не стреляют. */
        readonly training: boolean = false,
        /** Игра (TASK-60): в Spin Sword Arena только мечи. */
        readonly game: GameEnum = GameEnum.Dodgepoint,
    ) {
    }

    static create(props: BattleEntityProps): BattleEntity {
        return new BattleEntity(
            props.id,
            props.playerIds,
            props.botIds ?? [],
            props.status ?? new BattleStatus(BattleStatusEnum.Created),
            props.map ?? BattleMap.create(domainBattleConfig.arena.width, domainBattleConfig.arena.height),
            props.participants ?? [],
            props.pending ?? [],
            props.projectiles ?? [],
            props.pickups ?? [],
            props.createdAt ?? new Date(),
            props.finishedAt ?? null,
            props.sequence ?? 0,
            props.nextPickupAt ?? null,
            props.pickupTarget ?? domainBattleConfig.pickup.targetStart,
            props.lastEliminationAt ?? null,
            props.beams ?? [],
            props.arenaOffset ?? 0,
            props.arenaPending ?? 0,
            props.arenaShownOffset ?? 0,
            props.training ?? false,
            props.game ?? GameEnum.Dodgepoint,
        );
    }

    /** Spin Sword Arena (TASK-60): все мечники, оружие только мечи. */
    swordsOnly(): boolean {
        return this.game === GameEnum.SpinSword;
    }

    /** Лутбокс арены подобран (DODGEPOINT-39): стена сдвинется на delta ед. */
    changeArena(delta: number): void {
        this.arenaPending += delta;
    }

    is(status: BattleStatusEnum): boolean {
        return this.status.value === status;
    }

    isTerminal(): boolean {
        return TERMINAL_STATUSES.includes(this.status.value);
    }

    start(): BattleEntity {
        this.status = BattleStatus.create(BattleStatusEnum.Started);

        return this;
    }

    finish(now: Date): BattleEntity {
        this.status = BattleStatus.create(BattleStatusEnum.Finished);
        this.finishedAt = now;
        this.pending = [];
        this.projectiles = [];
        this.beams = [];
        this.nextPickupAt = null;

        return this;
    }

    cancel(now: Date): BattleEntity {
        this.status = BattleStatus.create(BattleStatusEnum.Cancelled);
        this.finishedAt = now;
        this.pending = [];
        this.projectiles = [];
        this.beams = [];
        this.nextPickupAt = null;

        return this;
    }

    participant(profileId: ProfileId): ParticipantEntity | null {
        return this.participants.find(p => p.id.equals(profileId)) ?? null;
    }

    activeParticipants(): ParticipantEntity[] {
        return this.participants.filter(p => p.isActive());
    }

    /**
     * Кто сейчас в битве: активные участники и принятые, но ещё не подключившиеся.
     * Вышедшие и выбывшие (если не приняты заново) не входят.
     */
    activePlayerIds(): ProfileId[] {
        const ids = this.activeParticipants().map(p => p.id);

        for (const pending of this.pending) {
            if (!ids.some(id => id.equals(pending.id))) {
                ids.push(pending.id);
            }
        }

        return ids;
    }

    /** Дописать ботов (matchmaking.matched): список только растёт. */
    addBots(botIds: ProfileId[]): void {
        for (const botId of botIds) {
            if (!this.botIds.some(id => id.equals(botId))) {
                this.botIds.push(botId);
            }
        }
    }

    /** Участник не стреляет: бот в тренировочной битве (TASK-2). */
    holdsFire(profileId: ProfileId): boolean {
        return this.training && this.botIds.some(id => id.equals(profileId));
    }

    isPending(profileId: ProfileId): boolean {
        return this.pending.some(p => p.id.equals(profileId));
    }

    /** Принять игрока: место за ним, на поле он появится после BattleStart. */
    admit(profileId: ProfileId, now: Date): void {
        const pending = this.pending.find(p => p.id.equals(profileId));

        if (pending) {
            pending.admittedAt = now;
            return;
        }

        this.pending.push({id: profileId, admittedAt: now});
        this.playerIds = this.playerIds.with(profileId);
    }

    removePending(profileId: ProfileId): void {
        this.pending = this.pending.filter(p => !p.id.equals(profileId));
    }

    /**
     * Участники рейтинга (DODGEPOINT-19): в бою сейчас — подключились (не ожидают
     * подключения), не вышли и не выбыли.
     */
    ratedParticipants(): ParticipantEntity[] {
        return this.visibleParticipants().filter(p => p.isActive());
    }

    /** Участники, видимые в снимке: ожидающие подключения не показываются. */
    visibleParticipants(): ParticipantEntity[] {
        return this.participants.filter(p => !this.isPending(p.id));
    }

    addParticipant(participant: ParticipantEntity): void {
        if (this.participant(participant.id)) {
            throw new Error(`Participant ${participant.id.value} already in battle`);
        }

        this.participants.push(participant);
        this.playerIds = this.playerIds.with(participant.id);
    }

    /**
     * Возврат выбывшего или ушедшего участника: прежняя запись заменяется новой
     * (свежие жизни, точка появления, оружие). Активного участника заменить нельзя.
     */
    replaceInactiveParticipant(participant: ParticipantEntity): void {
        const index = this.participants.findIndex(p => p.id.equals(participant.id));

        if (index === -1) {
            throw new Error(`Participant ${participant.id.value} is not in battle`);
        }

        if (this.participants[index].isActive()) {
            throw new Error(`Participant ${participant.id.value} is still active`);
        }

        this.participants[index] = participant;
    }

    addProjectile(projectile: ProjectileEntity): void {
        this.projectiles.push(projectile);
    }

    removeProjectile(id: ProjectileId): void {
        this.projectiles = this.projectiles.filter(p => !p.id.equals(id));
    }

    addPickup(pickup: PickupEntity): void {
        this.pickups.push(pickup);
    }

    removePickup(id: PickupId): void {
        this.pickups = this.pickups.filter(p => !p.id.equals(id));
    }

    nextProjectileId(): ProjectileId {
        this.sequence += 1;

        return new ProjectileId(`p${this.sequence}`);
    }

    addBeam(beam: BeamEntity): void {
        this.beams.push(beam);
    }

    removeBeam(id: BeamId): void {
        this.beams = this.beams.filter(b => !b.id.equals(id));
    }

    nextBeamId(): BeamId {
        this.sequence += 1;

        return new BeamId(`l${this.sequence}`);
    }

    nextPickupId(): PickupId {
        this.sequence += 1;

        return new PickupId(`b${this.sequence}`);
    }
}

export default BattleEntity;
