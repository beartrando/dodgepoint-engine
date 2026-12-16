import ProfileId from "../../profile/value-objects/profile-id.vo";
import Vec2 from "../../common/value-objects/vec2.vo";
import ParticipantStateEnum from "../enums/participant-state.enum";
import BonusKindEnum from "../enums/bonus-kind.enum";
import Radius from "../value-objects/radius.vo";
import Lives from "../value-objects/lives.vo";
import Weapon from "../value-objects/weapon.vo";
import AimVector from "../value-objects/aim-vector.vo";
import Intent from "../value-objects/intent.vo";
import BattleMap from "../value-objects/battle-map.vo";
import ParticipantScore from "../value-objects/participant-score.vo";
import ActiveEffect from "../value-objects/active-effect.vo";
import WeaponLoadout from "../value-objects/weapon-loadout.vo";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";
import ParticipantLeftReasonEnum from "../enums/participant-left-reason.enum";
import SwordEntity from "./sword.entity";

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
    /** Действующие бонусы. */
    effects?: ActiveEffect[];
    /** Основное оружие — автоогонь (DODGEPOINT-38); нет — Single. */
    primary?: WeaponLoadout;
    /** До какого момента действует тап «взять оружие»; null — тапа не было. */
    pickRequestedUntil?: Date | null;
    /** Почему вышел (state Left); null — не выходил (TASK-58). */
    leftReason?: ParticipantLeftReasonEnum | null;
    /** Сила оружия — число собранных усилений (TASK-56). */
    power?: number;
    /** Мечи мечника (TASK-56). */
    swords?: SwordEntity[];
    intent?: Intent | null;
    /** С какого момента участник без связи; null — на связи. */
    disconnectedAt?: Date | null;
    /** Когда от участника последний раз был сигнал (вход, управляющий пакет); null — неизвестно. */
    lastSeenAt?: Date | null;
    /** Номер последнего принятого управляющего пакета (BattleMove.seq); 0 — не было. */
    lastIntentSeq?: number;
    /** Счётчики за сессию в битве (рейтинг). */
    score?: ParticipantScore;
};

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
        /** Действующие временные бонусы, не больше одного каждого вида. */
        public effects: ActiveEffect[],
        public intent: Intent | null,
        public disconnectedAt: Date | null,
        public lastSeenAt: Date | null,
        /**
         * Номер последнего принятого управляющего пакета (BattleMove.seq), уходит в снимок
         * (BattleParticipant.last_intent_seq). Последний, а не максимальный: после
         * переподключения клиента номер может уменьшиться. 0 — пакетов не было.
         */
        public lastIntentSeq: number,
        /** Счётчики за сессию в битве — строка рейтинга (DODGEPOINT-19). */
        public score: ParticipantScore,
        /** Основное оружие — автоогонь (DODGEPOINT-38). */
        public primary: WeaponLoadout = WeaponLoadout.create(WeaponPatternEnum.Single),
        /** До какого момента действует тап «взять оружие» (DODGEPOINT-38). */
        public pickRequestedUntil: Date | null = null,
        /** Почему вышел (state Left); null — в бою или выбыл (TASK-58). */
        public leftReason: ParticipantLeftReasonEnum | null = null,
        /**
         * Сила оружия (TASK-56): стрелок — урон снаряда 1 + power, мечник — мечей
         * 1 + power. Смена типа оружия силу сохраняет.
         */
        public power: number = 0,
        /** Мечи мечника (TASK-56); у стрелка пусто. */
        public swords: SwordEntity[] = [],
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
            props.effects ?? [],
            props.intent ?? null,
            props.connected === false ? props.disconnectedAt ?? null : null,
            props.lastSeenAt ?? null,
            props.lastIntentSeq ?? 0,
            props.score ?? ParticipantScore.zero,
            props.primary ?? WeaponLoadout.create(WeaponPatternEnum.Single),
            props.pickRequestedUntil ?? null,
            props.leftReason ?? null,
            props.power ?? 0,
            props.swords ?? [],
        );
    }

    isActive(): boolean {
        return this.state === ParticipantStateEnum.Active;
    }

    /** Принять новое намерение, заменив текущее. */
    acceptIntent(intent: Intent, seq: number = 0): void {
        this.intent = intent;

        if (seq > 0) {
            this.lastIntentSeq = seq;
        }
    }

    /**
     * Снять намерение, если его срок истёк: участник бездействует и плавно
     * останавливается (applyIntent). Выбывание, выход и потеря связи останавливают сразу.
     */
    expireIntent(now: Date): void {
        if (this.intent && this.intent.isExpired(now)) {
            this.intent = null;
        }
    }

    /**
     * Применить активное намерение: скорость и правый стик.
     * Целевая скорость — move × maxSpeed × бонус скорости.
     * Разгон и смена направления — плавно (TASK-54): скорость движется к целевой не
     * быстрее acceleration ед/с за секунду; acceleration ≤ 0 — мгновенно. Быстрее
     * предела (бонус скорости кончился) не бывает: лишнее срезается сразу.
     * Остановка — плавно (DODGEPOINT-15): если двигаться не нужно (намерения нет,
     * истекло или пустое — сигнал остановки), скорость гасится на deceleration ед/с
     * за секунду, пока не станет 0. deceleration ≤ 0 — мгновенная остановка.
     */
    applyIntent(maxSpeed: number, dt: number = 0, deceleration: number = 0, now: Date = EPOCH, acceleration: number = 0): void {
        // Бонус скорости поднимает и предел, и ускорение: с нуля до предела и обратно —
        // за то же время, с бонусом или без (TASK-54).
        const boost = this.effectStrength(BonusKindEnum.Speed, now, 1);
        const speed = maxSpeed * boost;
        const target = this.intent ? this.intent.move.value.scale(speed) : Vec2.zero;

        this.velocity = target.isZero()
            ? this.slowDown(dt, deceleration * boost)
            : this.speedUp(target, speed, dt, acceleration * boost);
        this.aim = this.intent ? this.intent.aim : AimVector.zero;
    }

    /** Тап «взять оружие» (DODGEPOINT-38) действует до until. */
    requestPick(until: Date): void {
        this.pickRequestedUntil = until;
    }

    hasPickRequest(now: Date): boolean {
        return this.pickRequestedUntil !== null && now.getTime() < this.pickRequestedUntil.getTime();
    }

    /**
     * Новое основное оружие; тап израсходован. Тип определяется последним подобранным
     * оружием (TASK-56):
     *  - мечи стрелку — мечник с 1 + power мечами;
     *  - мечи мечнику — +1 меч (+1 сила);
     *  - стрельба мечнику — стрелок, мечи исчезают, сила сохраняется.
     * swordHealth — здоровье нового меча.
     */
    equipPrimary(weapon: WeaponLoadout, swordHealth: number = 2): void {
        this.pickRequestedUntil = null;

        if (weapon.isSwords()) {
            if (this.isSwordsman()) {
                this.boost(swordHealth);
                return;
            }

            this.primary = weapon;
            this.swords = [];

            for (let i = 0; i <= this.power; i++) {
                this.addSword(swordHealth);
            }
            return;
        }

        this.primary = weapon;
        this.swords = [];
    }

    isSwordsman(): boolean {
        return this.primary.isSwords();
    }

    /** Усиление оружия (TASK-56): +1 сила; мечнику — ещё и +1 меч. */
    boost(swordHealth: number = 2): void {
        this.power++;

        if (this.isSwordsman()) {
            this.addSword(swordHealth);
        }
    }

    /** Урон снаряда и луча — всегда 1 (TASK-65): сила стрелка — частота выстрелов. */
    projectileDamage(): number {
        return 1;
    }

    /** Выстрелов автоогня за цикл (TASK-65): 1 + сила оружия, равномерно. */
    shotsPerCycle(): number {
        return 1 + this.power;
    }

    /** Меч сломан: убрать, сила — по оставшимся мечам (мечей = 1 + сила). */
    breakSword(sword: SwordEntity): void {
        this.swords = this.swords.filter(s => s !== sword);
        this.power = Math.max(0, this.swords.length - 1);
    }

    /** Новый меч — посередине самого большого промежутка между мечами на орбите. */
    private addSword(health: number): void {
        const angles = this.swords.map(s => s.angle).sort((a, b) => a - b);
        let angle = 0;

        if (angles.length === 1) {
            angle = angles[0] + Math.PI;
        } else if (angles.length > 1) {
            let best = -1;

            for (let i = 0; i < angles.length; i++) {
                const from = angles[i];
                const to = i + 1 < angles.length ? angles[i + 1] : angles[0] + 2 * Math.PI;

                if (to - from > best) {
                    best = to - from;
                    angle = from + (to - from) / 2;
                }
            }
        }

        this.swords = [...this.swords, new SwordEntity(angle, health)];
    }


    /** Действующий бонус вида kind или null. */
    effect(kind: BonusKindEnum, now: Date): ActiveEffect | null {
        return this.effects.find(e => e.kind === kind && e.isActive(now)) ?? null;
    }

    /** Сила действующего бонуса вида kind; нет бонуса — fallback. */
    effectStrength(kind: BonusKindEnum, now: Date, fallback: number): number {
        return this.effect(kind, now)?.strength ?? fallback;
    }

    /** Новый временный бонус: тот же вид сливается с действующим (ActiveEffect.mergedWith). */
    addEffect(effect: ActiveEffect, now: Date): void {
        const current = this.effect(effect.kind, now);

        this.effects = [
            ...this.effects.filter(e => e.kind !== effect.kind),
            current ? current.mergedWith(effect) : effect,
        ];
    }

    /** Убрать закончившиеся бонусы. */
    expireEffects(now: Date): void {
        if (this.effects.some(e => !e.isActive(now))) {
            this.effects = this.effects.filter(e => e.isActive(now));
        }
    }

    /** Скорость после торможения за dt; ≤ 0 — стоим. */
    private speedUp(target: Vec2, limit: number, dt: number, acceleration: number): Vec2 {
        if (acceleration <= 0) {
            return target;
        }

        const delta = target.sub(this.velocity);
        const step = acceleration * dt;
        const next = delta.length() <= step ? target : this.velocity.add(delta.normalize().scale(step));

        return next.length() > limit ? next.normalize().scale(limit) : next;
    }

    private slowDown(dt: number, deceleration: number): Vec2 {
        const speed = this.velocity.length();
        const next = deceleration > 0 ? speed - deceleration * dt : 0;

        return next > 1e-6 ? this.velocity.scale(next / speed) : Vec2.zero;
    }

    /**
     * Сместиться на velocity × dt с ограничением границами карты. Упёрся в границу —
     * составляющая скорости в стену гасится сразу (вдоль стены остаётся): в снимке
     * нет скорости в стену, клиент не дорисовывает участника за неё.
     */
    moveBy(dt: number, map: BattleMap): void {
        if (this.velocity.isZero()) {
            return;
        }

        const wanted = this.position.add(this.velocity.scale(dt));

        this.position = map.clamp(wanted, this.radius.value);

        if (this.position.distanceTo(wanted) > 1e-9) {
            const normal = this.position.sub(map.center).normalize();
            const outward = this.velocity.x * normal.x + this.velocity.y * normal.y;

            if (outward > 0) {
                this.velocity = this.velocity.sub(normal.scale(outward));
            }
        }
    }

    /**
     * Стена сдвинулась (арена сужается, DODGEPOINT-34): участник, оказавшийся за ней,
     * переносится к стене внутрь. Стоящих moveBy не трогает, поэтому отдельно.
     */
    keepInside(map: BattleMap): void {
        this.position = map.clamp(this.position, this.radius.value);
    }

    selectTarget(targetId: ProfileId | null): void {
        this.targetId = targetId;
    }

    isInvulnerable(now: Date): boolean {
        return this.invulnerableUntil !== null
            && now.getTime() < this.invulnerableUntil.getTime();
    }

    /**
     * Попадание: −damage жизней, неуязвимость; при 0 жизней — выбывание.
     * Щит поглощает попадание целиком (заряд щита −1, жизни целы): возвращает false.
     */
    hit(now: Date, invulnerability: number, damage: number = 1): boolean {
        const shield = this.effect(BonusKindEnum.Shield, now);

        if (shield) {
            this.addEffectReplacing(shield.absorbed());
            this.expireEffects(now);

            return false;
        }

        this.lives = this.lives.minus(damage);
        this.invulnerableUntil = new Date(now.getTime() + invulnerability * 1000);

        if (this.lives.isZero()) {
            this.eliminate();
        }

        return true;
    }

    /** Сердце: + count жизней, не выше max. */
    restoreLives(count: number, max: number): void {
        this.lives = this.lives.restored(count, max);
    }

    private addEffectReplacing(effect: ActiveEffect): void {
        this.effects = this.effects.map(e => (e.kind === effect.kind ? effect : e));
    }

    /**
     * Сколько выстрелов автоогня накопилось за шаг длительностью dt, закончившийся в now
     * (intervalMultiplier — паттерн основного оружия).
     * Готовность копится: следующий выстрел отсчитывается от момента предыдущего,
     * а не от времени шага, поэтому темп стрельбы не привязан к частоте тиков и
     * за один шаг может быть несколько выстрелов. Готовность из прошлого (простой
     * без цели) не копится дальше начала шага — залпа после паузы нет.
     */
    takeAutoFireShots(now: Date, dt: number, intervalMultiplier: number = 1): number {
        const nowMs = now.getTime();
        // Бонус «пуля» (DODGEPOINT-37) делит интервал; паттерн основного оружия (DODGEPOINT-38) — умножает;
        // сила оружия (TASK-65) — ещё делит на 1 + power: выстрелы цикла идут равномерно.
        const intervalMs = this.weapon.autoFireInterval * intervalMultiplier * 1000
            / this.effectStrength(BonusKindEnum.FireRate, now, 1)
            / this.shotsPerCycle();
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

    eliminate(): void {
        this.state = ParticipantStateEnum.Eliminated;
        this.swords = [];
        this.targetId = null;
        this.clearIntent();
    }

    leave(reason: ParticipantLeftReasonEnum = ParticipantLeftReasonEnum.Left): void {
        this.state = ParticipantStateEnum.Left;
        this.swords = [];
        this.leftReason = reason;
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
