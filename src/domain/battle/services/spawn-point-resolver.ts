import Vec2 from "../../common/value-objects/vec2.vo";
import BattleMap from "../value-objects/battle-map.vo";
import RandomSource from "./random-source";

const ATTEMPTS = 30;

/**
 * Подбор случайной точки появления на карте на минимальной дистанции
 * от занятых точек. Если за ATTEMPTS попыток подходящей точки нет,
 * берётся самая удалённая из найденных.
 */
export class SpawnPointResolver {
    constructor(
        private readonly random: RandomSource,
    ) {
    }

    resolve(map: BattleMap, occupied: readonly Vec2[], minDistance: number, radius: number): Vec2 {
        let best: Vec2 | null = null;
        let bestDistance = -1;

        for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
            const candidate = new Vec2(
                radius + this.random.next() * Math.max(0, map.width - 2 * radius),
                radius + this.random.next() * Math.max(0, map.height - 2 * radius),
            );

            const distance = occupied.length
                ? Math.min(...occupied.map(point => point.distanceTo(candidate)))
                : Infinity;

            if (distance >= minDistance) {
                return candidate;
            }

            if (distance > bestDistance) {
                best = candidate;
                bestDistance = distance;
            }
        }

        return best as Vec2;
    }
}

export default SpawnPointResolver;
