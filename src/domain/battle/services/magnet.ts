import BattleEntity from "../battle.entity";
import BonusKindEnum from "../enums/bonus-kind.enum";

/**
 * Магнит (DODGEPOINT-37): лутбокс в радиусе действующего магнита участника
 * (сила бонуса — радиус) летит к нему со скоростью speed. Несколько магнитов —
 * тянет ближайший. Остальные лутбоксы стоят. Оружие (и мечи) магнит не тянет (TASK-71),
 * летящий бонус сломанного меча — тоже, пока не упадёт (TASK-78).
 */
export class Magnet {
    constructor(private readonly speed: number) {
    }

    apply(battle: BattleEntity, now: Date, dt: number): void {
        const magnets = battle.activeParticipants()
            .map(p => ({position: p.position, radius: p.effectStrength(BonusKindEnum.Magnet, now, 0)}))
            .filter(m => m.radius > 0);

        for (const pickup of battle.pickups) {
            if (pickup.isAirborne()) {
                continue;
            }

            if (pickup.isWeapon()) {
                pickup.stop();
                continue;
            }

            let nearest: {position: typeof pickup.position; distance: number} | null = null;

            for (const magnet of magnets) {
                const distance = magnet.position.distanceTo(pickup.position);

                if (distance <= magnet.radius && (!nearest || distance < nearest.distance)) {
                    nearest = {position: magnet.position, distance};
                }
            }

            if (nearest) {
                pickup.pullTowards(nearest.position, this.speed, dt);
            } else {
                pickup.stop();
            }
        }
    }
}

export default Magnet;
