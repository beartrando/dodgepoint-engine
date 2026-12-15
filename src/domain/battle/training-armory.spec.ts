import {isSwordsContent} from "./value-objects/loot-content.vo";
import BattleDomain from "./battle.domain";
import BattleEntity from "./battle.entity";
import BattleId from "./value-objects/battle-id.vo";
import BattlePlayerIds from "./value-objects/battle-player-ids.vo";
import BattleStatus from "./value-objects/battle-status.vo";
import BattleStatusEnum from "./enums/battle-status.enum";
import WeaponPatternEnum from "./enums/weapon-pattern.enum";
import ProfileId from "../profile/value-objects/profile-id.vo";
import Vec2 from "../common/value-objects/vec2.vo";
import domainBattleConfig from "./config/config";
import ParticipantEntity from "./entities/participant.entity";
import Radius from "./value-objects/radius.vo";
import Lives from "./value-objects/lives.vo";
import Weapon from "./value-objects/weapon.vo";
import WeaponKindEnum from "./enums/weapon-kind.enum";
import TrainingArmory from "./services/training-armory";

/** Оружейная тренировки (TASK-55): всё оружие рядами перед игроком. */

const HUMAN = new ProfileId("human");
const BOT = new ProfileId("bot");
const T0 = new Date("2026-01-01T00:00:00.000Z");
const {armoryDistance, armorySpacing, armoryPerRow} = domainBattleConfig.training;

const battle = (training: boolean) => {
    const entity = BattleEntity.create({
        id: new BattleId("b1"),
        playerIds: new BattlePlayerIds([HUMAN, BOT]),
        botIds: [BOT],
        status: new BattleStatus(BattleStatusEnum.Matched),
        training,
    });
    const domain = BattleDomain.of(entity);

    domain.init([HUMAN, BOT], T0);
    domain.join(BOT, T0);

    return {entity, domain};
};

const weapons = (entity: BattleEntity) => entity.pickups.filter(p => p.isWeapon());

describe("Оружейная тренировки (TASK-55)", () => {
    it("игрок вошёл — перед ним, в сторону цели, по одному лутбоксу каждого оружия, рядами", () => {
        const {entity, domain} = battle(true);

        expect(weapons(entity)).toHaveLength(0); // бот вошёл — ничего

        domain.join(HUMAN, T0);
        const me = entity.participant(HUMAN)!;
        const boxes = weapons(entity);
        // В сторону цели; если игрок появился у стены — к центру арены.
        const toBot = entity.participant(BOT)!.position.sub(me.position).normalize();
        const toCenter = entity.map.center.sub(me.position).normalize();
        const nearest = Math.min(...boxes.map(p => p.position.distanceTo(me.position)));
        const ahead = (dir: Vec2) => boxes.some(p => p.position.distanceTo(me.position.add(dir.scale(armoryDistance))) < armorySpacing / 2 + 1e-6);
        const forward = ahead(toBot) ? toBot : toCenter;

        expect(nearest).toBeCloseTo(armoryDistance);
        const along = boxes.map(p => {
            const d = p.position.sub(me.position);

            return d.x * forward.x + d.y * forward.y;
        });

        expect(boxes.filter(p => !isSwordsContent(p.content)).map(p => p.content.kind === "Weapon" && p.content.pattern).sort())
            .toEqual(Object.values(WeaponPatternEnum).sort());
        expect(boxes.filter(p => isSwordsContent(p.content))).toHaveLength(1);
        expect(boxes.every(p => entity.map.contains(p.position))).toBe(true);

        // Ряды: по perRow, первый — на armoryDistance перед игроком, следующий — дальше на шаг.
        const rows = Math.ceil(boxes.length / armoryPerRow);
        for (let row = 0; row < rows; row++) {
            const inRow = along.filter(d => Math.abs(d - (armoryDistance + row * armorySpacing)) < 1);
            expect(inRow).toHaveLength(Math.min(armoryPerRow, boxes.length - row * armoryPerRow));
        }

        // Лутбоксы не касаются друг друга.
        for (const a of boxes) {
            for (const b of boxes) {
                if (a !== b) expect(a.position.distanceTo(b.position)).toBeGreaterThanOrEqual(armorySpacing - 1e-6);
            }
        }
    });

    it("у стены ряды разворачиваются к центру арены и целиком внутри", () => {
        const entity = BattleEntity.create({id: new BattleId("b2"), playerIds: new BattlePlayerIds([HUMAN]), training: true});
        const map = entity.map;
        const me = ParticipantEntity.create({
            id: HUMAN,
            position: map.center.add(new Vec2(map.radius - 30, 0)),
            radius: new Radius(18),
            lives: new Lives(5),
            weapon: Weapon.of(WeaponKindEnum.Basic, domainBattleConfig.weapons),
        });
        entity.addParticipant(me);

        // Цели нет — «вверх», вдоль стены: крайние в ряду не влезают.
        new TrainingArmory({distance: armoryDistance, spacing: armorySpacing, perRow: armoryPerRow, radius: 14}).place(entity, me);

        expect(weapons(entity).every(p => p.position.x < me.position.x - armoryDistance + 1)).toBe(true);
        expect(weapons(entity).every(p => map.clamp(p.position, 14).equals(p.position))).toBe(true);
    });

    it("повторный вход не задваивает набор", () => {
        const {entity, domain} = battle(true);

        domain.join(HUMAN, T0);
        entity.participant(HUMAN)!.leave();
        entity.admit(HUMAN, T0);
        domain.join(HUMAN, T0);

        expect(weapons(entity)).toHaveLength(Object.values(WeaponPatternEnum).length + 1);
    });

    it("в обычной битве оружейной нет", () => {
        const {entity, domain} = battle(false);

        domain.join(HUMAN, T0);

        expect(weapons(entity)).toHaveLength(0);
    });

    it("проходя сквозь ряд, игрок берёт оружие касанием, по одному за шаг", () => {
        const {entity, domain} = battle(true);

        domain.join(HUMAN, T0);
        const me = entity.participant(HUMAN)!;
        const first = weapons(entity).reduce((a, b) => (a.position.distanceTo(me.position) <= b.position.distanceTo(me.position) ? a : b));
        const before = weapons(entity).length;

        me.position = first.position;
        domain.tick(new Date(T0.getTime() + 50), 0.05);

        expect(weapons(entity)).toHaveLength(before - 1);
        expect(first.content.kind === "Weapon" && me.primary.pattern).toBe(first.content.kind === "Weapon" && first.content.pattern);
    });
});
