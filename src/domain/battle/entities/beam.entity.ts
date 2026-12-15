import BeamId from "../value-objects/beam-id.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import Vec2 from "../../common/value-objects/vec2.vo";

export type BeamEntityProps = {
    id: BeamId;
    ownerId: ProfileId;
    from: Vec2;
    direction: Vec2;
    length: number;
    width: number;
    until: Date;
    /** Смещение направления относительно прицела стрелка, радианы (мультивыстрел). */
    offset?: number;
    hitIds?: ProfileId[];
    /** Урон (TASK-56): 1 + сила стрелка. */
    damage?: number;
};

/**
 * Луч лазера (DODGEPOINT-38): отрезок длиной length и шириной width от стрелка.
 * Пока не закончился (until), идёт от стрелка и поворачивается за его прицелом;
 * каждого участника поражает не больше одного раза.
 */
export class BeamEntity {
    private constructor(
        readonly id: BeamId,
        readonly ownerId: ProfileId,
        public from: Vec2,
        public direction: Vec2,
        readonly length: number,
        readonly width: number,
        readonly until: Date,
        readonly offset: number,
        public hitIds: ProfileId[],
        readonly damage: number = 1,
        /** Мечи, которые луч уже ранил (TASK-56): каждый — один раз за выстрел. */
        readonly swordHits: Set<object> = new Set(),
    ) {
    }

    static create(props: BeamEntityProps): BeamEntity {
        return new BeamEntity(
            props.id,
            props.ownerId,
            props.from,
            props.direction.isZero() ? new Vec2(0, -1) : props.direction.normalize(),
            props.length,
            props.width,
            props.until,
            props.offset ?? 0,
            props.hitIds ?? [],
            props.damage ?? 1,
        );
    }

    get to(): Vec2 {
        return this.from.add(this.direction.scale(this.length));
    }

    /** Луч идёт от from в направлении direction. */
    aim(from: Vec2, direction: Vec2): void {
        this.from = from;

        if (!direction.isZero()) {
            this.direction = direction.normalize();
        }
    }

    isExpired(now: Date): boolean {
        return now.getTime() >= this.until.getTime();
    }

    hasHit(id: ProfileId): boolean {
        return this.hitIds.some(hit => hit.equals(id));
    }

    markHit(id: ProfileId): void {
        this.hitIds = [...this.hitIds, id];
    }

    /** Луч задевает круг center/radius. */
    touches(center: Vec2, radius: number): boolean {
        return center.distanceToSegment(this.from, this.to) <= radius + this.width / 2;
    }
}

export default BeamEntity;
