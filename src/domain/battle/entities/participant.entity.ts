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
        );
    }

    isActive(): boolean {
        return this.state === ParticipantStateEnum.Active;
    }

    /** Принять новое намерение, заменив текущее. */
    acceptIntent(intent: Intent): void {
        this.intent = intent;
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

    canAutoFire(now: Date): boolean {
        return now.getTime() >= this.autoFireReadyAt.getTime();
    }

    canFire(now: Date): boolean {
        return now.getTime() >= this.fireReadyAt.getTime();
    }

    markAutoFired(now: Date): void {
        this.autoFireReadyAt = new Date(now.getTime() + this.weapon.autoFireInterval * 1000);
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

    disconnect(): void {
        this.connected = false;
        this.clearIntent();
    }

    private clearIntent(): void {
        this.intent = null;
        this.velocity = Vec2.zero;
        this.aim = AimVector.zero;
    }
}

export default ParticipantEntity;
