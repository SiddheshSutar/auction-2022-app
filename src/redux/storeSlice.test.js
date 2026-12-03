import { DEFAULT_BID_PRICE, MAX_BID_PRICE } from "../constants";
import reducer, {
    assignteamToPlayer,
    deletePlayer,
    getLocalStorage,
    handleDirectPlayerAdd,
    handlePendingList,
    initialState,
    initializeAuctionData,
    nextPlayerAction,
    selectPlayerForAuction,
    setCurrentBidPrice,
    setLocalStorage,
    syncFromApi,
} from "./storeSlice";

const sampleTeams = [
    { id: "0", Name: "Team One", TeamName: "Alpha", Players: [], Amount_Used: 0, Amount_Assigned: 1000 },
    { id: "1", Name: "Team Two", TeamName: "Beta", Players: [], Amount_Used: 0, Amount_Assigned: 1000 },
];

const samplePlayers = [
    { id: 0, Name: "Player One", Captain: true },
    { id: 1, Name: "Player Two", Gender: "F" },
    { id: 2, Name: "Player Three" },
];

describe("storeSlice auction state machine", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    test("initializes local data with normalized _id and does not auto-load first player", () => {
        const state = reducer(
            initialState,
            initializeAuctionData({ teams: sampleTeams, players: samplePlayers, isApiMode: false })
        );

        expect(state.isInitialized).toBe(true);
        expect(state.initialTeamList[0]._id).toBe("0");
        expect(state.initialPlayerList[0]._id).toBe("0");
        expect(state.currentPlayer).toBeNull();
        expect(state.playerIndexFromJson).toBe(-1);
        expect(state.shouldStartForPending).toBe(false);
    });

    test("selectPlayerForAuction loads chosen player and buying clears stage and prevents re-selecting sold player", () => {
        let state = reducer(
            initialState,
            initializeAuctionData({ teams: sampleTeams, players: samplePlayers })
        );

        // Pick Player Two via search
        state = reducer(state, selectPlayerForAuction("1"));
        expect(state.currentPlayer.Name).toBe("Player Two");
        expect(state.playerIndexFromJson).toBe(1);

        // Buy Player Two for 200
        state = reducer(state, setCurrentBidPrice(200));
        state = reducer(
            state,
            assignteamToPlayer({ teamId: "0", teamClicked: "Team One", currentPlayer: state.currentPlayer })
        );

        expect(state.initialTeamList[0].Players).toHaveLength(1);
        expect(state.initialTeamList[0].Players[0].Name).toBe("Player Two");
        expect(state.initialTeamList[0].Players[0].SoldFor).toBe(200);
        expect(state.initialTeamList[0].Amount_Used).toBe(200);
        expect(state.soldPlayers).toHaveLength(1);
        expect(state.pendingPlayers).toHaveLength(0);
        expect(state.currentPlayer).toBeNull();
        expect(state.currentBidPrice).toBe(DEFAULT_BID_PRICE);

        // Trying to select already-sold Player Two again is blocked
        state = reducer(state, selectPlayerForAuction("1"));
        expect(state.currentPlayer).toBeNull();
        expect(state.statusMessage.type).toBe("warning");
    });

    test("skipping the LAST player (even with empty pendingPlayers) adds them to pending and enables pending round", () => {
        let state = reducer(
            initialState,
            initializeAuctionData({ teams: sampleTeams, players: samplePlayers })
        );

        // Select and buy Player One
        state = reducer(state, selectPlayerForAuction("0"));
        state = reducer(state, assignteamToPlayer({ teamId: "0", currentPlayer: state.currentPlayer }));
        // Select and buy Player Two
        state = reducer(state, selectPlayerForAuction("1"));
        state = reducer(state, assignteamToPlayer({ teamId: "1", currentPlayer: state.currentPlayer }));
        // Select LAST player (Player Three) with 0 pending players so far
        state = reducer(state, selectPlayerForAuction("2"));
        expect(state.currentPlayer.Name).toBe("Player Three");
        expect(state.pendingPlayers).toHaveLength(0);

        // Skip Player Three
        state = reducer(state, nextPlayerAction());

        expect(state.pendingPlayers).toHaveLength(1);
        expect(state.pendingPlayers[0].Name).toBe("Player Three");
        expect(state.currentPlayer).toBeNull();
        expect(state.roundCompleted).toBe(true);
        expect(state.shouldStartForPending).toBe(true);
    });

    test("supports multiple consecutive pending rounds without losing players", () => {
        let state = reducer(
            initialState,
            initializeAuctionData({ teams: sampleTeams, players: samplePlayers })
        );

        // Round 1: load P1 via Next, skip P1 -> loads P2, buy P2 -> stage clears, load P3 via Next, skip P3
        state = reducer(state, nextPlayerAction()); // loads P1
        state = reducer(state, nextPlayerAction()); // skips P1 -> loads P2
        state = reducer(state, assignteamToPlayer({ teamId: "0", currentPlayer: state.currentPlayer })); // buys P2
        state = reducer(state, nextPlayerAction()); // loads P3
        state = reducer(state, nextPlayerAction()); // skips P3

        expect(state.roundCompleted).toBe(true);
        expect(state.shouldStartForPending).toBe(true);
        expect(state.pendingPlayers.map((p) => p.Name)).toEqual(["Player One", "Player Three"]);

        // Start Round 2 (pending round)
        state = reducer(state, handlePendingList());
        expect(state.roundNumber).toBe(2);
        expect(state.isPendingRound).toBe(true);
        expect(state.currentPlayer.Name).toBe("Player One");
        expect(state.pendingPlayers).toHaveLength(0);

        // Round 2: skip Player One AGAIN, buy Player Three
        state = reducer(state, nextPlayerAction());
        expect(state.currentPlayer.Name).toBe("Player Three");
        state = reducer(state, assignteamToPlayer({ teamId: "1", currentPlayer: state.currentPlayer }));

        expect(state.roundCompleted).toBe(true);
        expect(state.shouldStartForPending).toBe(true);
        expect(state.pendingPlayers.map((p) => p.Name)).toEqual(["Player One"]);

        // Start Round 3 (1-player pending round) and skip again -> should STILL stay recoverable!
        state = reducer(state, handlePendingList());
        expect(state.roundNumber).toBe(3);
        expect(state.currentPlayer.Name).toBe("Player One");
        state = reducer(state, nextPlayerAction());
        expect(state.roundCompleted).toBe(true);
        expect(state.shouldStartForPending).toBe(true);
        expect(state.pendingPlayers.map((p) => p.Name)).toEqual(["Player One"]);

        // Start Round 4 and buy Player One -> auction completely finishes
        state = reducer(state, handlePendingList());
        state = reducer(state, assignteamToPlayer({ teamId: "1", currentPlayer: state.currentPlayer }));
        expect(state.roundCompleted).toBe(true);
        expect(state.shouldStartForPending).toBe(false);
        expect(state.soldPlayers).toHaveLength(3);
    });

    test("direct player add works with MongoDB hex string _ids and clears stage if current", () => {
        const mongoTeams = [
            { _id: "674d2655080eea26407aee90", Name: "Shashi Amin", Players: [], Amount_Used: 0, Amount_Assigned: 1000 },
        ];
        const mongoPlayers = [
            { _id: "674d2654080eea26407aede8", Name: "Hemant Palav" },
            { _id: "674d2654080eea26407aedeb", Name: "Dhiraj Amin" },
        ];

        let state = reducer(
            initialState,
            initializeAuctionData({ teams: mongoTeams, players: mongoPlayers, isApiMode: true })
        );

        state = reducer(state, selectPlayerForAuction("674d2654080eea26407aede8"));
        expect(state.currentPlayer.Name).toBe("Hemant Palav");

        // Directly assign currently displayed player (Hemant) using hex _id
        state = reducer(
            state,
            handleDirectPlayerAdd({
                selectedTeamId: "674d2655080eea26407aee90",
                selectedPlayerId: "674d2654080eea26407aede8",
                soldFor: 250,
            })
        );

        expect(state.initialTeamList[0].Players).toHaveLength(1);
        expect(state.initialTeamList[0].Amount_Used).toBe(250);
        expect(state.soldPlayers).toHaveLength(1);
        expect(state.currentPlayer).toBeNull();
    });

    test("deletePlayer refunds budget and puts deleted player back on stage for re-auction", () => {
        let state = reducer(
            initialState,
            initializeAuctionData({ teams: sampleTeams, players: samplePlayers })
        );

        // Select and buy Player One for 150
        state = reducer(state, selectPlayerForAuction("0"));
        state = reducer(state, setCurrentBidPrice(150));
        state = reducer(state, assignteamToPlayer({ teamId: "0", currentPlayer: state.currentPlayer }));
        expect(state.currentPlayer).toBeNull();

        // Delete Player One from Team One
        state = reducer(
            state,
            deletePlayer({
                team: state.initialTeamList[0],
                player: state.initialTeamList[0].Players[0],
            })
        );

        expect(state.initialTeamList[0].Players).toHaveLength(0);
        expect(state.initialTeamList[0].Amount_Used).toBe(0);
        expect(state.soldPlayers).toHaveLength(0);
        expect(state.currentPlayer.Name).toBe("Player One");

        // Re-sell Player One to Team Two
        state = reducer(state, setCurrentBidPrice(180));
        state = reducer(state, assignteamToPlayer({ teamId: "1", currentPlayer: state.currentPlayer }));

        expect(state.initialTeamList[1].Players[0].Name).toBe("Player One");
        expect(state.initialTeamList[1].Amount_Used).toBe(180);
        expect(state.currentPlayer).toBeNull();
    });

    test("setLocalStorage and getLocalStorage safely save and restore full state", () => {
        // Should not save empty uninitialized state
        reducer(initialState, setLocalStorage());
        expect(localStorage.getItem("auctionstate")).toBeNull();

        // Getting empty localStorage does not throw
        const emptyRestore = reducer(initialState, getLocalStorage());
        expect(emptyRestore.doneFetchingFromLocal).toBe(true);
        expect(emptyRestore.statusMessage.type).toBe("warning");

        // Save mid-auction state and restore it
        let state = reducer(
            initialState,
            initializeAuctionData({ teams: sampleTeams, players: samplePlayers })
        );
        state = reducer(state, selectPlayerForAuction("0"));
        state = reducer(state, setCurrentBidPrice(120));
        state = reducer(state, assignteamToPlayer({ teamId: "0", currentPlayer: state.currentPlayer }));
        state = reducer(state, selectPlayerForAuction("1"));
        state = reducer(state, nextPlayerAction()); // skip Player Two -> loads Player Three
        state = reducer(state, setLocalStorage());

        const restored = reducer(initialState, getLocalStorage());
        expect(restored.soldPlayers).toHaveLength(1);
        expect(restored.pendingPlayers).toHaveLength(1);
        expect(restored.pendingPlayers[0].Name).toBe("Player Two");
        expect(restored.currentPlayer.Name).toBe("Player Three");
        expect(restored.initialTeamList[0].Amount_Used).toBe(120);
    });

    test("syncFromApi preserves active pending round list", () => {
        let state = reducer(
            initialState,
            initializeAuctionData({ teams: sampleTeams, players: samplePlayers, isApiMode: true })
        );

        // Skip Player One, buy Two & Three, start pending round
        state = reducer(state, selectPlayerForAuction("0"));
        state = reducer(state, nextPlayerAction());
        state = reducer(state, assignteamToPlayer({ teamId: "0", currentPlayer: state.currentPlayer }));
        state = reducer(state, selectPlayerForAuction("2"));
        state = reducer(state, assignteamToPlayer({ teamId: "1", currentPlayer: state.currentPlayer }));
        state = reducer(state, handlePendingList());

        expect(state.isPendingRound).toBe(true);
        expect(state.initialPlayerList).toHaveLength(1);

        // Sync full 3-player list from API -> pending round list should NOT be overwritten by all 3 players
        state = reducer(state, syncFromApi({ players: samplePlayers }));
        expect(state.initialPlayerList).toHaveLength(1);
        expect(state.allPlayers).toHaveLength(3);
    });

    test("clamps currentBidPrice to MAX_BID_PRICE (800) and rejects direct add above max bid", () => {
        let state = reducer(
            initialState,
            initializeAuctionData({
                teams: [{ ...sampleTeams[0], Amount_Assigned: 2000 }],
                players: samplePlayers,
            })
        );

        state = reducer(state, setCurrentBidPrice(950));
        expect(state.currentBidPrice).toBe(MAX_BID_PRICE);
        expect(state.currentBidPrice).toBe(800);

        state = reducer(
            state,
            handleDirectPlayerAdd({
                selectedTeamId: "0",
                selectedPlayerId: "0",
                soldFor: 850,
            })
        );
        expect(state.soldPlayers).toHaveLength(0);
        expect(state.statusMessage.type).toBe("danger");
    });
});
