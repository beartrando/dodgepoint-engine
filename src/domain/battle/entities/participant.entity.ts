import ProfileId from "../../profile/value-objects/profile-id.vo";
import Vec2 from "../../common/value-objects/vec2.vo";
import ParticipantStateEnum from "../enums/participant-state.enum";
import AbilitySlotEnum from "../enums/ability-slot.enum";
import BonusKindEnum from "../enums/bonus-kind.enum";
import Radius from "../value-objects/radius.vo";
import Lives from "../value-objects/lives.vo";
import Weapon from "../value-objects/weapon.vo";
import AimVector from "../value-objects/aim-vector.vo";
import Intent from "../value-objects/intent.vo";
import BattleMap from "../value-objects/battle-map.vo";
import ParticipantScore from "../value-objects/participant-score.vo";
import Ability, {ChargeRates} from "../value-objects/ability.vo";
import ActiveEffect from "../value-objects/active-effect.vo";
import WeaponLoadout from "../value-objects/weapon-loadout.vo";
import WeaponPatternEnum from "../enums/weapon-pattern.enum";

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
    /** Способности по слотам (DODGEPOINT-37). */
    abilities?: Ability[];
    /** Действующие бонусы. */
    effects?: ActiveEffect[];
    /** Основное оружие — автоогонь (DODGEPOINT-38); нет — Single. */
    primary?: WeaponLoadout;
    /** До какого момента действует тап «взять оружие»; null — тапа не было. */
    pickRequestedUntil?: Date | null;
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
        /** Способности по слотам со шкалами заряда (DODGEPOINT-37). */
        public abilities: Ability[],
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
            props.abilities ?? [],
            props.effects ?? [],
            props.intent ?? null,
            props.connected === false ? props.disconnectedAt ?? null : null,
            props.lastSeenAt ?? null,
            props.lastIntentSeq ?? 0,
            props.score ?? ParticipantScore.zero,
            props.primary ?? WeaponLoadout.create(WeaponPatternEnum.Single),
            props.pickRequestedUntil ?? null,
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
     * Разгон и смена направления — мгновенно (скорость = move × maxSpeed × бонус скорости).
     * Остановка — плавно (DODGEPOINT-15): если двигаться не нужно (намерения нет,
     * истекло или пустое — сигнал остановки), скорость гасится на deceleration ед/с
     * за секунду, пока не станет 0. deceleration ≤ 0 — мгновенная остановка.
     */
    applyIntent(maxSpeed: number, dt: number = 0, deceleration: number = 0, now: Date = EPOCH): void {
        const speed = maxSpeed * this.effectStrength(BonusKindEnum.Speed, now, 1);
        const target = this.intent ? this.intent.move.value.scale(speed) : Vec2.zero;

        this.velocity = target.isZero() ? this.slowDown(dt, deceleration) : target;
        this.aim = this.intent ? this.intent.aim : AimVector.zero;
    }

    /**
     * Зарядить шкалы способностей за dt по правому стику (вверх — Up, вниз — Down;
     * бонус энергии ускоряет обе). Возвращает слоты, шкалы которых заполнены.
     */
    chargeAbilities(dt: number, rates: ChargeRates, now: Date): AbilitySlotEnum[] {
        const multiplier = this.effectStrength(BonusKindEnum.Charge, now, 1);

        this.abilities = this.abilities.map(ability => ability.charged(
            dt,
            ability.slot === AbilitySlotEnum.Up ? this.aim.up : this.aim.down,
            rates,
            multiplier,
        ));

        return this.abilities.filter(a => a.isReady()).map(a => a.slot);
    }

    ability(slot: AbilitySlotEnum): Ability | null {
        return this.abilities.find(a => a.slot === slot) ?? null;
    }

    /** Способность слота сработала в now: её шкала — в 0. */
    abilityFired(slot: AbilitySlotEnum, now: Date | null = null): void {
        this.abilities = this.abilities.map(a => (a.slot === slot ? a.fired(now) : a));
    }

    /** Тап «взять оружие» (DODGEPOINT-38) действует до until. */
    requestPick(until: Date): void {
        this.pickRequestedUntil = until;
    }

    hasPickRequest(now: Date): boolean {
        return this.pickRequestedUntil !== null && now.getTime() < this.pickRequestedUntil.getTime();
    }

    /** Новое основное оружие; тап израсходован. */
    equipPrimary(weapon: WeaponLoadout): void {
        this.primary = weapon;
        this.pickRequestedUntil = null;
    }

    /**
     * Новое второстепенное оружие (DODGEPOINT-38) заменяет слот, который использовался
     * (стрелял или получил оружие) раньше другого: последнее использованное остаётся.
     * Оба не использовались — нижний. Заряд слота сохраняется; тап израсходован.
     */
    equipSecondary(weapon: WeaponLoadout, now: Date): AbilitySlotEnum | null {
        const used = (a: Ability) => a.lastUsedAt?.getTime() ?? -Infinity;
        const replaced = [...this.abilities].sort((a, b) =>
            used(a) - used(b) || (a.slot === AbilitySlotEnum.Down ? -1 : 1))[0];

        if (!replaced) {
            return null;
        }

        this.abilities = this.abilities.map(a => (a.slot === replaced.slot ? a.armed(weapon, now) : a));
        this.pickRequestedUntil = null;

        return replaced.slot;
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
     * Попадание снаряда: −1 жизнь, неуязвимость; при 0 жизней — выбывание.
     * Щит поглощает попадание (заряд щита −1, жизни целы): возвращает false.
     */
    hit(now: Date, invulnerability: number): boolean {
        const shield = this.effect(BonusKindEnum.Shield, now);

        if (shield) {
            this.addEffectReplacing(shield.absorbed());
            this.expireEffects(now);

            return false;
        }

        this.lives = this.lives.decrement();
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
        // Бонус «пуля» (DODGEPOINT-37) делит интервал; паттерн основного оружия (DODGEPOINT-38) — умножает.
        const intervalMs = this.weapon.autoFireInterval * intervalMultiplier * 1000
            / this.effectStrength(BonusKindEnum.FireRate, now, 1);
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
