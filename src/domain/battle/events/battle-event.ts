import BattleEventTypeEnum from "../enums/battle-event-type.enum";
import ProfileId from "../../profile/value-objects/profile-id.vo";
import PickupId from "../value-objects/pickup-id.vo";
import RarityEnum from "../enums/rarity.enum";
import AbilitySlotEnum from "../enums/ability-slot.enum";
import LootContent from "../value-objects/loot-content.vo";

/**
 * Доменные события битвы. Операции возвращают их вместо того, чтобы
 * use-cases сами вычисляли, что произошло; по ним строятся публикации.
 */
export type BattleEvent =
    | { type: BattleEventTypeEnum.BattleStarted }
    | { type: BattleEventTypeEnum.BattleFinished }
    | { type: BattleEventTypeEnum.BattleCancelled }
    | { type: BattleEventTypeEnum.ParticipantJoined; profileId: ProfileId }
    | { type: BattleEventTypeEnum.ParticipantHit; profileId: ProfileId; ownerId: ProfileId; livesLeft: number }
    | { type: BattleEventTypeEnum.ParticipantEliminated; profileId: ProfileId }
    | { type: BattleEventTypeEnum.ParticipantLeft; profileId: ProfileId }
    /** slot — второстепенное оружие встало в этот слот (DODGEPOINT-38). */
    | { type: BattleEventTypeEnum.PickupCollected; profileId: ProfileId; pickupId: PickupId; content: LootContent; rarity: RarityEnum; slot?: AbilitySlotEnum | null };

export const isTerminalEvent = (event: BattleEvent): boolean =>
    event.type === BattleEventTypeEnum.BattleFinished
    || event.type === BattleEventTypeEnum.BattleCancelled;

export default BattleEvent;
