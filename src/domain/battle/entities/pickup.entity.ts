import PickupId from "../value-objects/pickup-id.vo";
import PickupKindEnum from "../enums/pickup-kind.enum";
import Vec2 from "../../common/value-objects/vec2.vo";
import Radius from "../value-objects/radius.vo";

export type PickupEntityProps = {
    id: PickupId;
    kind: PickupKindEnum;
    position: Vec2;
    radius: Radius;
};

/** Бонус на карте. Подбирается наездом и после подбора исчезает. */
export class PickupEntity {
    constructor(
        readonly id: PickupId,
        readonly kind: PickupKindEnum,
        readonly position: Vec2,
        readonly radius: Radius,
    ) {
    }

    static create(props: PickupEntityProps): PickupEntity {
        return new PickupEntity(
            props.id,
            props.kind,
            props.position,
            props.radius,
        );
    }
}

export default PickupEntity;
