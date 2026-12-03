import teams from "./externalLists/ListOfTeams";
import {
    BASE_AMOUNT,
    CAPTAIN_BASE_PRICE,
    GAME_CHANGER_BASE_PRICE,
    MAX_AMOUNT,
    MAX_BID_PRICE,
    OWNER_BASE_PRICE,
    calculatePredictedSpend,
    checkFemaleOrSenior,
    checkIfBought,
    generateMatches,
    getTeamEligibilityError,
    isSelfSenior,
    normalizePlayers,
    normalizeTeams,
} from "./helpers";

describe("helpers", () => {
    test("normalizePlayers and normalizeTeams convert local id to string _id", () => {
        const players = normalizePlayers([
            { id: 0, Name: "Player Zero" },
            { _id: "674d2654080eea26407aede8", Name: "Mongo Player", SoldFor: "200" },
        ]);
        expect(players[0]._id).toBe("0");
        expect(players[0].SoldFor).toBe(0);
        expect(players[0].pending).toBe(false);
        expect(players[1]._id).toBe("674d2654080eea26407aede8");
        expect(players[1].SoldFor).toBe(200);

        const teams = normalizeTeams([
            { id: "0", Name: "Owner A", TeamName: "Team A" },
        ]);
        expect(teams[0]._id).toBe("0");
        expect(teams[0].Players).toEqual([]);
        expect(teams[0].Amount_Used).toBe(0);
        expect(teams[0].Amount_Assigned).toBe(MAX_AMOUNT);
    });

    test("checkIfBought accurately detects bought players", () => {
        const teams = normalizeTeams([
            {
                id: "1",
                Name: "Team A",
                Players: [{ _id: "p1", Name: "Alice", SoldFor: 100 }],
            },
        ]);

        expect(checkIfBought({ _id: "p1", Name: "Alice" }, teams)).toBe(true);
        expect(checkIfBought({ _id: "p2", Name: "Bob" }, teams)).toBe(false);
        expect(checkIfBought(null, teams)).toBe(false);
    });

    test("checkFemaleOrSenior and isSelfSenior handle null inputs safely", () => {
        expect(checkFemaleOrSenior({ currentTeam: null, currentPlayer: null })).toBe(false);
        expect(isSelfSenior({ currentTeam: null, currentPlayer: null })).toBe(false);

        const teamWithFemale = {
            Name: "Owner A",
            Players: [{ _id: "1", Name: "Kimaya", Gender: "F" }],
        };
        expect(
            checkFemaleOrSenior({
                currentTeam: teamWithFemale,
                currentPlayer: { _id: "2", Name: "Disha", Gender: "F" },
            })
        ).toBe(true);
        expect(
            checkFemaleOrSenior({
                currentTeam: teamWithFemale,
                currentPlayer: { _id: "3", Name: "Satish", Gender: "S" },
            })
        ).toBe(false);
    });

    test("calculatePredictedSpend does not double-count Captain, GameChanger, or Owner", () => {
        const freshTeam = {
            _id: "t1",
            Name: "Team 1",
            Players: [],
            Amount_Used: 0,
            Amount_Assigned: MAX_AMOUNT,
            Is_Owner_Playing: false,
        };

        // Buying a Captain at 200: 200 (this Captain) + GC + 5*BASE_AMOUNT
        const captainPred = calculatePredictedSpend({
            team: freshTeam,
            currentPlayer: { _id: "c1", Name: "Cap", Captain: true },
            currentBidPrice: 200,
        });
        expect(captainPred.predictedAmountSpent).toBe(
            200 + GAME_CHANGER_BASE_PRICE + 5 * BASE_AMOUNT
        );
        expect(captainPred.cantBuyCurrentPlayer).toBe(
            200 + GAME_CHANGER_BASE_PRICE + 5 * BASE_AMOUNT > MAX_AMOUNT
        );

        // Buying a GameChanger at 250: 250 (this GC) + Cap + 5*BASE_AMOUNT
        const gcPred = calculatePredictedSpend({
            team: freshTeam,
            currentPlayer: { _id: "g1", Name: "GC", GameChanger: true },
            currentBidPrice: 250,
        });
        expect(gcPred.predictedAmountSpent).toBe(
            250 + CAPTAIN_BASE_PRICE + 5 * BASE_AMOUNT
        );
        expect(gcPred.cantBuyCurrentPlayer).toBe(
            250 + CAPTAIN_BASE_PRICE + 5 * BASE_AMOUNT > MAX_AMOUNT
        );

        // Buying a regular player at 800 with owner playing exceeds budget
        const ownerTeam = { ...freshTeam, Is_Owner_Playing: true };
        const overBudgetPred = calculatePredictedSpend({
            team: ownerTeam,
            currentPlayer: { _id: "r1", Name: "Reg" },
            currentBidPrice: 800,
        });
        expect(overBudgetPred.predictedAmountSpent).toBe(
            800 + GAME_CHANGER_BASE_PRICE + CAPTAIN_BASE_PRICE + OWNER_BASE_PRICE + 3 * BASE_AMOUNT
        );
        expect(overBudgetPred.cantBuyCurrentPlayer).toBe(
            800 + GAME_CHANGER_BASE_PRICE + CAPTAIN_BASE_PRICE + OWNER_BASE_PRICE + 3 * BASE_AMOUNT >
                MAX_AMOUNT
        );
    });

    test("getTeamEligibilityError validates max bid price, balance, and composition rules", () => {
        const team = {
            _id: "t1",
            Name: "Shashi Amin",
            Amount_Used: 900,
            Amount_Assigned: 1000,
            Players: [{ _id: "c1", Name: "Cap 1", Captain: true }],
        };

        expect(
            getTeamEligibilityError({
                team: { ...team, Amount_Used: 0, Amount_Assigned: 2000 },
                player: { _id: "p2", Name: "Regular" },
                bidPrice: MAX_BID_PRICE + 1,
                allTeams: [team],
            })
        ).toMatch(/cannot exceed the maximum limit of 800/i);

        expect(
            getTeamEligibilityError({
                team,
                player: { _id: "p2", Name: "Regular" },
                bidPrice: 150,
                allTeams: [team],
            })
        ).toMatch(/Not enough balance left/);

        expect(
            getTeamEligibilityError({
                team,
                player: { _id: "c2", Name: "Cap 2", Captain: true },
                bidPrice: 50,
                allTeams: [team],
            })
        ).toMatch(/already has a Captain/);
    });

    test("generateMatches works without crashing on current team list", () => {
        const matches = generateMatches();
        const expectedPairs = (teams.length * (teams.length - 1)) / 2;
        expect(Array.isArray(matches)).toBe(true);
        expect(matches.length).toBe(expectedPairs);
        matches.forEach((html) => {
            expect(html).toContain("match-name");
            expect(html).not.toContain("undefined");
        });
    });
});
