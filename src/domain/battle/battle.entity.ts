import BattlePlayerIds from "./value-objects/battle-player-ids.vo";
import BattleStatus from "./value-objects/battle-status.vo";
import BattleStatusEnum from "./enums/battle-status.enum";
import BattleId from "./value-objects/battle-id.vo";
import BattleMap from "./value-objects/battle-map.vo";
import ProfileId from "../profile/value-objects/profile-id.vo";
import ParticipantEntity from "./entities/participant.entity";
import ProjectileEntity from "./entities/projectile.entity";
import PickupEntity from "./entities/pickup.entity";
import ProjectileId from "./value-objects/projectile-id.vo";
import PickupId from "./value-objects/pickup-id.vo";
import domainBattleConfig from "./config/config";

export type BattleEntityProps = {
    id: BattleId;
    playerIds: BattlePlayerIds;
    status?: BattleStatus;
    map?: BattleMap;
    participants?: ParticipantEntity[];
    projectiles?: ProjectileEntity[];
    pickups?: PickupEntity[];
    winnerId?: ProfileId | null;
    createdAt?: Date;
    finishedAt?: Date | null;
    sequence?: number;
    nextPickupAt?: Date | null;
    pickupTarget?: number;
    lastEliminationAt?: Date | null;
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
 *  - все объекты находятся в пределах карты;
 *  - шаг симуляции и намерения обрабатываются только в STARTED;
 *  - finishedAt задан тогда и только тогда, когда статус терминальный;
 *  - winnerId задан только в FINISHED (на бесконечной арене победителя нет — пусто).
 */
export class BattleEntity {
    constructor(
        readonly id: BattleId,
        public playerIds: BattlePlayerIds,
        public status: BattleStatus,
        public map: BattleMap,
        public participants: ParticipantEntity[],
        public projectiles: ProjectileEntity[],
        public pickups: PickupEntity[],
        public winnerId: ProfileId | null,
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
    ) {
    }

    static create(props: BattleEntityProps): BattleEntity {
        return new BattleEntity(
            props.id,
            props.playerIds,
            props.status ?? new BattleStatus(BattleStatusEnum.Created),
            props.map ?? BattleMap.create(domainBattleConfig.arena.width, domainBattleConfig.arena.height),
            props.participants ?? [],
            props.projectiles ?? [],
            props.pickups ?? [],
            props.winnerId ?? null,
            props.createdAt ?? new Date(),
            props.finishedAt ?? null,
            props.sequence ?? 0,
            props.nextPickupAt ?? null,
            props.pickupTarget ?? domainBattleConfig.pickup.targetStart,
            props.lastEliminationAt ?? null,
        );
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

    finish(now: Date, winnerId: ProfileId | null = null): BattleEntity {
        this.status = BattleStatus.create(BattleStatusEnum.Finished);
        this.winnerId = winnerId;
        this.finishedAt = now;
        this.projectiles = [];
        this.nextPickupAt = null;

        return this;
    }

    cancel(now: Date): BattleEntity {
        this.status = BattleStatus.create(BattleStatusEnum.Cancelled);
        this.winnerId = null;
        this.finishedAt = now;
        this.projectiles = [];
        this.nextPickupAt = null;

        return this;
    }

    participant(profileId: ProfileId): ParticipantEntity | null {
        return this.participants.find(p => p.id.equals(profileId)) ?? null;
    }

    activeParticipants(): ParticipantEntity[] {
        return this.participants.filter(p => p.isActive());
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

    nextPickupId(): PickupId {
        this.sequence += 1;

        return new PickupId(`b${this.sequence}`);
    }
}

export default BattleEntity;
