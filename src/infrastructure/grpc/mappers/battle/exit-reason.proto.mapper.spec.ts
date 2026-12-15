import * as battleProto from "../../../../contracts/proto/battle";
import ExitReasonProtoMapper from "./exit-reason.proto.mapper";
import ParticipantEntity from "../../../../domain/battle/entities/participant.entity";
import ParticipantLeftReasonEnum from "../../../../domain/battle/enums/participant-left-reason.enum";
import ProfileId from "../../../../domain/profile/value-objects/profile-id.vo";
import Vec2 from "../../../../domain/common/value-objects/vec2.vo";
import Radius from "../../../../domain/battle/value-objects/radius.vo";
import Lives from "../../../../domain/battle/value-objects/lives.vo";
import Weapon from "../../../../domain/battle/value-objects/weapon.vo";
import WeaponKindEnum from "../../../../domain/battle/enums/weapon-kind.enum";
import domainBattleConfig from "../../../../domain/battle/config/config";
import BattleCacheMapper from "../../../cache/mappers/battle.cache.mapper";
import BattleEntity from "../../../../domain/battle/battle.entity";
import BattleId from "../../../../domain/battle/value-objects/battle-id.vo";
import BattlePlayerIds from "../../../../domain/battle/value-objects/battle-player-ids.vo";

/** Причина ухода участника в снимке (TASK-58). */

const R = battleProto.ParticipantExitReason;
const participant = () => ParticipantEntity.create({
    id: new ProfileId("a"),
    position: Vec2.zero,
    radius: new Radius(18),
    lives: new Lives(3),
    weapon: Weapon.of(WeaponKindEnum.Basic, domainBattleConfig.weapons),
});

describe("ExitReasonProtoMapper (TASK-58)", () => {
    it("в бою — UNSPECIFIED; битва закрыта — «бой закончился»", () => {
        expect(ExitReasonProtoMapper.toProto(participant(), false)).toBe(R.EXIT_REASON_UNSPECIFIED);
        expect(ExitReasonProtoMapper.toProto(participant(), true)).toBe(R.EXIT_BATTLE_FINISHED);
    });

    it("выбыл; вышел — по причине выхода", () => {
        const cases: Array<[ParticipantLeftReasonEnum | undefined, battleProto.ParticipantExitReason]> = [
            [undefined, R.EXIT_LEFT],
            [ParticipantLeftReasonEnum.Left, R.EXIT_LEFT],
            [ParticipantLeftReasonEnum.DisconnectTimeout, R.EXIT_DISCONNECTED],
            [ParticipantLeftReasonEnum.IdleTimeout, R.EXIT_IDLE],
            [ParticipantLeftReasonEnum.StartTimeout, R.EXIT_NOT_STARTED],
        ];

        for (const [reason, expected] of cases) {
            const p = participant();
            p.leave(reason);
            expect(ExitReasonProtoMapper.toProto(p, true)).toBe(expected);
        }

        const eliminated = participant();
        eliminated.eliminate();
        expect(ExitReasonProtoMapper.toProto(eliminated, false)).toBe(R.EXIT_ELIMINATED);
    });

    it("причина выхода переживает Redis", () => {
        const battle = BattleEntity.create({id: new BattleId("b1"), playerIds: new BattlePlayerIds([new ProfileId("a")])});
        const p = participant();

        p.leave(ParticipantLeftReasonEnum.IdleTimeout);
        battle.participants.push(p);

        const restored = BattleCacheMapper.toDomain(JSON.parse(JSON.stringify(BattleCacheMapper.toPersistence(battle))));

        expect(restored.participants[0].leftReason).toBe(ParticipantLeftReasonEnum.IdleTimeout);
    });
});
