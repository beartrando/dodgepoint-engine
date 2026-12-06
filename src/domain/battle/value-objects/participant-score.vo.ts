/**
 * Счётчики участника за сессию в битве (DODGEPOINT-19): исходящие попадания,
 * входящие попадания, выбивания. Сессия — от входа до выхода или выбывания;
 * вернувшийся участник — новая запись с нулями.
 */
export class ParticipantScore {
    static readonly zero = new ParticipantScore(0, 0, 0);

    constructor(
        readonly hitsDealt: number,
        readonly hitsTaken: number,
        readonly eliminations: number,
    ) {
    }

    static of(props: Partial<{ hitsDealt: number; hitsTaken: number; eliminations: number }> | undefined): ParticipantScore {
        return new ParticipantScore(props?.hitsDealt ?? 0, props?.hitsTaken ?? 0, props?.eliminations ?? 0);
    }

    withHitDealt(): ParticipantScore {
        return new ParticipantScore(this.hitsDealt + 1, this.hitsTaken, this.eliminations);
    }

    withHitTaken(): ParticipantScore {
        return new ParticipantScore(this.hitsDealt, this.hitsTaken + 1, this.eliminations);
    }

    withElimination(): ParticipantScore {
        return new ParticipantScore(this.hitsDealt, this.hitsTaken, this.eliminations + 1);
    }
}

export default ParticipantScore;
