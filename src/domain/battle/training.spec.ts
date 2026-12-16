import {isSwordsContent} from "./value-objects/loot-content.vo";
import BattleEntity from "./battle.entity";
import BattleDomain from "./battle.domain";
import BattleMove from "./value-objects/battle-move.vo";
import BattleId from "./value-objects/battle-id.vo";
import BattlePlayerIds from "./value-objects/battle-player-ids.vo";
import BattleStatus from "./value-objects/battle-status.vo";
import BattleStatusEnum from "./enums/battle-status.enum";
import MoveVector from "./value-objects/move-vector.vo";
import AimVector from "./value-objects/aim-vector.vo";
import ProfileId from "../profile/value-objects/profile-id.vo";
import Vec2 from "../common/value-objects/vec2.vo";
import BattleCacheMapper from "../../infrastructure/cache/mappers/battle.cache.mapper";

const HUMAN = new ProfileId("human");
const BOT = new ProfileId("bot");
const T0 = new Date("2026-01-01T00:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

/** 10 с боя: оба едут и заряжают способность. Кто за это время стрелял. */
const shootersIn = (training: boolean) => {
    const created = BattleEntity.create({
        id: new BattleId("b1"),
        playerIds: new BattlePlayerIds([HUMAN, BOT]),
        botIds: [BOT],
        status: new BattleStatus(BattleStatusEnum.Matched),
        training,
    });
    const init = BattleDomain.of(created);

    init.init([HUMAN, BOT], T0);
    init.join(HUMAN, T0);
    init.join(BOT, T0);

    // Битва переживает сохранение в Redis вместе с признаком тренировки.
    const battle = BattleCacheMapper.toDomain(JSON.parse(JSON.stringify(BattleCacheMapper.toPersistence(created))));
    const domain = BattleDomain.of(battle);
    const start = battle.participant(BOT)!.position;
    const livesAtStart = battle.participant(HUMAN)!.lives.value;
    const shooters = new Set<string>();
    let moved = false;

    for (let ms = 50; ms <= 10_000; ms += 50) {
        for (const profileId of [HUMAN, BOT]) {
            domain.move(BattleMove.create({
                battleId: battle.id,
                profileId,
                move: new MoveVector(new Vec2(1, 0)),
                aim: new AimVector(0, 1),
                seq: ms,
            }), at(ms));
        }
        // Мечи (TASK-56) не подбираются: мечник не стреляет — тест про стрельбу.
        battle.pickups = battle.pickups.filter(p => !isSwordsContent(p.content));
        domain.tick(at(ms), 0.05);
        battle.projectiles.forEach(p => shooters.add(p.ownerId.value));
        battle.beams.forEach(b => shooters.add(b.ownerId.value));
        moved = moved || battle.participant(BOT)!.position.sub(start).length() > 1;
    }

    return {shooters: [...shooters].sort(), moved, livesLost: livesAtStart - battle.participant(HUMAN)!.lives.value};
};

describe("тренировочная битва (TASK-2)", () => {
    it("бот двигается, но не стреляет; игрок стреляет и урона не получает", () => {
        const {shooters, moved, livesLost} = shootersIn(true);

        expect(shooters).toEqual(["human"]);
        expect(moved).toBe(true);
        expect(livesLost).toBeLessThanOrEqual(0); // сердце может прибавить жизнь, урона нет
    });

    it("в обычной битве стреляют оба", () => {
        expect(shootersIn(false).shooters).toEqual(["bot", "human"]);
    });
});
