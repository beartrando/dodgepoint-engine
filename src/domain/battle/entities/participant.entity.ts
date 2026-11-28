import ProfileId from "../../profile/value-objects/profile-id.vo";
import Vec2 from "../../common/value-objects/vec2.vo";
import ParticipantStateEnum from "../enums/participant-state.enum";
import TargetSwitchEnum from "../enums/target-switch.enum";
import Radius from "../value-objects/radius.vo";
import Lives from "../value-objects/lives.vo";
import Weapon from "../value-objects/weapon.vo";
import AimVector from "../value-objects/aim-vector.vo";
import Intent from "../value-objects/intent.vo";
import BattleMap from "../value-objects/battle-map.vo";

export type ParticipantEntityProps = {
    id: ProfileId;
    state?: ParticipantStateEnum;
    connected?: boolean;
    position: Vec2;
    velocity?: Vec2;
    radius: Radius;
    lives: Lives;
    invulnerableUntil?: Date | null;
    weapon: Weapon;
    targetId?: ProfileId | null;
    aim?: AimVector;
    autoFireReadyAt?: Date;
    fireReadyAt?: Date;
    intent?: Intent | null;
    /** С какого момента участник без связи; null — на связи. */
    disconnectedAt?: Date | null;
    /** Когда от участника последний раз был сигнал (вход, управляющий пакет); null — неизвестно. */
    lastSeenAt?: Date | null;
};

/** Дискретные действия намерения, которые нужно исполнить на текущем шаге. */
export type ParticipantActions = {
    switchTarget: TargetSwitchEnum;
    fire: boolean;
};

const NO_ACTIONS: ParticipantActions = {switchTarget: TargetSwitchEnum.None, fire: false};

const EPOCH = new Date(0);

/**
 * Участник битвы — боец на арене. Движку всё равно, управляет им человек или бот.
 * Управляется только намерениями; живёт только внутри агрегата Battle.
 */
export class ParticipantEntity {
    constructor(
        readonly id: ProfileId,
        public state: ParticipantStateEnum,
        public connected: boolean,
        public position: Vec2,
        public velocity: Vec2,
        readonly radius: Radius,
        public lives: Lives,
        public invulnerableUntil: Date | null,
        public weapon: Weapon,
        public targetId: ProfileId | null,
        public aim: AimVector,
        public autoFireReadyAt: Date,
        public fireReadyAt: Date,
        public intent: Intent | null,
        public disconnectedAt: Date | null,
        public lastSeenAt: Date | null,
    ) {
    }

    static create(props: ParticipantEntityProps): ParticipantEntity {
        return new ParticipantEntity(
            props.id,
            props.state ?? ParticipantStateEnum.Active,
            props.connected ?? true,
            props.position,
            props.velocity ?? Vec2.zero,
            props.radius,
            props.lives,
            props.invulnerableUntil ?? null,
            props.weapon,
            props.targetId ?? null,
            props.aim ?? AimVector.zero,
            props.autoFireReadyAt ?? EPOCH,
            props.fireReadyAt ?? EPOCH,
            props.intent ?? null,
            props.connected === false ? props.disconnectedAt ?? null : null,
            props.lastSeenAt ?? null,
        );
    }

    isActive(): boolean {
        return this.state === ParticipantStateEnum.Active;
    }

    /**
     * Принять новое намерение, заменив текущее. Неисполненные разовые действия
     * текущего (fire, смена цели) переносятся в новое — иначе пакет без действий,
     * пришедший до шага симуляции, затёр бы выстрел из предыдущего пакета.
     */
    acceptIntent(intent: Intent): void {
        this.intent = intent.withPendingActionsOf(this.intent);
    }

    /** Снять намерение, если его срок истёк: участник бездействует. */
    expireIntent(now: Date): void {
        if (this.intent && this.intent.isExpired(now)) {
            this.clearIntent();
        }
    }

    /**
     * Применить активное намерение: скорость и прицел.
     * Возвращает дискретные действия, которые нужно исполнить на этом шаге;
     * после этого они из намерения убираются.
     */
    applyIntent(maxSpeed: number): ParticipantActions {
        if (!this.intent) {
            this.velocity = Vec2.zero;
            this.aim = AimVector.zero;

            return NO_ACTIONS;
        }

        this.velocity = this.intent.move.value.scale(maxSpeed);
        this.aim = this.intent.aim;

        const actions: ParticipantActions = {
            switchTarget: this.intent.switchTarget,
            fire: this.intent.fire,
        };

        if (this.intent.hasActions()) {
            this.intent = this.intent.withoutActions();
        }

        return actions;
    }

    /** Сместиться на velocity × dt с ограничением границами карты. */
    moveBy(dt: number, map: BattleMap): void {
        if (this.velocity.isZero()) {
            return;
        }

        this.position = map.clamp(
            this.position.add(this.velocity.scale(dt)),
            this.radius.value,
        );
    }

    selectTarget(targetId: ProfileId | null): void {
        this.targetId = targetId;
    }

    isInvulnerable(now: Date): boolean {
        return this.invulnerableUntil !== null
            && now.getTime() < this.invulnerableUntil.getTime();
    }

    /** Попадание снаряда: −1 жизнь, неуязвимость; при 0 жизней — выбывание. */
    hit(now: Date, invulnerability: number): void {
        this.lives = this.lives.decrement();
        this.invulnerableUntil = new Date(now.getTime() + invulnerability * 1000);

        if (this.lives.isZero()) {
            this.eliminate();
        }
    }

    addLife(): void {
        this.lives = this.lives.increment();
    }

    /**
     * Сколько выстрелов автоогня накопилось за шаг длительностью dt, закончившийся в now.
     * Готовность копится: следующий выстрел отсчитывается от момента предыдущего,
     * а не от времени шага, поэтому темп стрельбы не привязан к частоте тиков и
     * за один шаг может быть несколько выстрелов. Готовность из прошлого (простой
     * без цели) не копится дальше начала шага — залпа после паузы нет.
     */
    takeAutoFireShots(now: Date, dt: number): number {
        const nowMs = now.getTime();
        const intervalMs = this.weapon.autoFireInterval * 1000;
        let readyAt = Math.max(this.autoFireReadyAt.getTime(), nowMs - dt * 1000);

        if (readyAt > nowMs) {
            return 0;
        }

        if (intervalMs <= 0) {
            this.autoFireReadyAt = now;

            return 1;
        }

        let shots = 0;

        while (readyAt <= nowMs) {
            shots++;
            readyAt += intervalMs;
        }

        this.autoFireReadyAt = new Date(readyAt);

        return shots;
    }

    canFire(now: Date): boolean {
        return now.getTime() >= this.fireReadyAt.getTime();
    }

    markFired(now: Date): void {
        this.fireReadyAt = new Date(now.getTime() + this.weapon.fireCooldown * 1000);
    }

    eliminate(): void {
        this.state = ParticipantStateEnum.Eliminated;
        this.targetId = null;
        this.clearIntent();
    }

    leave(): void {
        this.state = ParticipantStateEnum.Left;
        this.targetId = null;
        this.clearIntent();
    }

    /** Связь потеряна. Повторная потеря не сдвигает момент первой. */
    disconnect(now: Date): void {
        this.connected = false;
        this.disconnectedAt ??= now;
        this.clearIntent();
    }

    /** От участника пришёл сигнал (вход, управляющий пакет): он на связи и не замер. */
    seen(now: Date): void {
        this.connected = true;
        this.disconnectedAt = null;
        this.lastSeenAt = now;
    }

    /** От участника не было сигнала не меньше timeout секунд. */
    isIdleFor(now: Date, timeout: number): boolean {
        return this.lastSeenAt !== null
            && now.getTime() - this.lastSeenAt.getTime() >= timeout * 1000;
    }

    /** Без связи не меньше timeout секунд. */
    isDisconnectedFor(now: Date, timeout: number): boolean {
        return !this.connected
            && this.disconnectedAt !== null
            && now.getTime() - this.disconnectedAt.getTime() >= timeout * 1000;
    }

    private clearIntent(): void {
        this.intent = null;
        this.velocity = Vec2.zero;
        this.aim = AimVector.zero;
    }
}

export default ParticipantEntity;
