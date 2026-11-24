import BattleId from "./battle-id.vo";
import ProfileId from "../../profile/value-objects/profile-id.vo";

export type DisconnectProps = {
    battleId: BattleId;
    profileId: ProfileId;
};

/** Команда: связь с участником потеряна. */
export class BattleDisconnect {
    public constructor(
        public readonly battleId: BattleId,
        public readonly profileId: ProfileId,
    ) {
    }

    static create(props: DisconnectProps): BattleDisconnect {
        return new BattleDisconnect(
            props.battleId,
            props.profileId,
        );
    }
}

export default BattleDisconnect;
