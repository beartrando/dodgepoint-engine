import BattleEntity from "../battle.entity";
import {aimDirection} from "./weapon-firer";

/**
 * Лучи лазеров за шаг (DODGEPOINT-38): закончившиеся и лучи выбывших стрелков
 * гаснут; остальные идут от стрелка по направлению правого стика (TASK-57) или в
 * сторону его цели с поворотом прицела (ни того ни другого — в прежнем направлении).
 */
export class BeamTracker {
    apply(battle: BattleEntity, now: Date): void {
        for (const beam of [...battle.beams]) {
            const owner = battle.participant(beam.ownerId);

            if (beam.isExpired(now) || !owner || !owner.isActive()) {
                battle.removeBeam(beam.id);
                continue;
            }

            const target = owner.targetId ? battle.participant(owner.targetId) : null;
            const direction = aimDirection(owner, target?.isActive() ? target.position : null, beam.offset) ?? beam.direction;

            beam.aim(owner.position, direction);
        }
    }
}

export default BeamTracker;
