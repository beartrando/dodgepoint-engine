import Vec2 from "../../common/value-objects/vec2.vo";

/**
 * Меч мечника (TASK-56): вращается на орбите вокруг владельца. Здоровье тратится
 * о чужое оружие (снаряд, луч, меч) и восстанавливается со временем; 0 — сломан.
 * touching — кого меч касается сейчас: id врага → когда следующий удар (мс, TASK-66).
 * Касание прервалось — запись уходит, новое касание ранит сразу.
 */
export class SwordEntity {
    constructor(
        public angle: number,
        public health: number,
        public touching: Map<string, number> = new Map(),
    ) {
    }

    /** Центр меча при владельце в owner и орбите radius. */
    position(owner: Vec2, orbit: number): Vec2 {
        return owner.add(new Vec2(Math.cos(this.angle), Math.sin(this.angle)).scale(orbit));
    }

    /** Принять урон; вернуть, сколько урона поглощено (не больше здоровья). */
    absorb(damage: number): number {
        const taken = Math.min(this.health, damage);

        this.health -= taken;

        return taken;
    }

    isBroken(): boolean {
        return this.health <= 1e-9;
    }
}

export default SwordEntity;
