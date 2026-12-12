import MatchmakingMatchedConsumer from "./matchmaking-matched.consumer";

jest.mock("@shared/logger", () => ({
    __esModule: true,
    default: {log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn()},
}));

describe("MatchmakingMatchedConsumer (TASK-19)", () => {
    const setup = () => {
        const calls: string[] = [];
        const battleService = {
            matched: jest.fn(async (m: any) => { calls.push(`matched:${m.joined.map((id: any) => id.value).join(",")}`); }),
            leave: jest.fn(async (l: any) => { calls.push(`leave:${l.battleId.value}:${l.profileId.value}`); }),
        };

        return {calls, battleService, consumer: new MatchmakingMatchedConsumer(battleService as any)};
    };

    const battle = {id: "battle-1", playerIds: ["a", "b"], botIds: [], activePlayerIds: ["a"]};

    it("left_player_ids — выход каждого вышедшего, приёма нет", async () => {
        const {calls, consumer} = setup();

        await consumer.execute("matchmaking.matched", 0, [{battle, joinedPlayerIds: [], leftPlayerIds: ["b"]} as any]);

        expect(calls).toEqual(["leave:battle-1:b"]);
    });

    it("приём и выход в порядке сообщений топика", async () => {
        const {calls, consumer} = setup();

        await consumer.execute("matchmaking.matched", 0, [
            {battle, joinedPlayerIds: ["b"], leftPlayerIds: []} as any,
            {battle, joinedPlayerIds: [], leftPlayerIds: ["b"]} as any,
        ]);

        expect(calls).toEqual(["matched:b", "leave:battle-1:b"]);
    });

    it("TASK-2: признак тренировки доходит до битвы, без него — обычная", async () => {
        const {battleService, consumer} = setup();

        await consumer.execute("matchmaking.matched", 0, [
            {battle, joinedPlayerIds: ["a"], training: true} as any,
            {battle, joinedPlayerIds: ["b"]} as any,
        ]);

        expect(battleService.matched.mock.calls.map(([m]) => m.training)).toEqual([true, false]);
    });

    it("сообщение старого формата без left_player_ids — только приём", async () => {
        const {calls, consumer} = setup();

        await consumer.execute("matchmaking.matched", 0, [{battle, joinedPlayerIds: ["a"]} as any]);

        expect(calls).toEqual(["matched:a"]);
    });
});
