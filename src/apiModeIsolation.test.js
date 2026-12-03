import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("./constants", () => {
    const actual = jest.requireActual("./constants");
    return {
        ...actual,
        API_BASED_APP: true,
    };
});

jest.mock("react-player", () => function MockReactPlayer() {
    return <div data-testid="mock-react-player">Video Player</div>;
});

jest.mock("./services", () => ({
    setPlayer: jest.fn(),
    setTeam: jest.fn(),
    getPlayers: jest.fn(),
    getPendingPlayers: jest.fn(),
    getTeams: jest.fn(),
    updatePlayerList: jest.fn(),
    updateTeamList: jest.fn(),
    getLocalBackupFile: jest.fn(),
    saveLocalBackupFile: jest.fn(),
    clearLocalBackupFile: jest.fn(),
}));

import App from "./App";
import { createAppStore } from "./store";
import { LOCAL_STORAGE_KEY } from "./redux/storeSlice";
import * as services from "./services";

describe("API_BASED_APP = true strict isolation", () => {
    let apiTeamsDb;
    let apiPlayersDb;

    beforeEach(() => {
        localStorage.clear();
        jest.clearAllMocks();

        apiTeamsDb = [
            {
                _id: "674d2655080eea26407aee90",
                Name: "API Owner One",
                TeamName: "API Squad Alpha",
                Players: [],
                Amount_Used: 0,
                Amount_Assigned: 2000,
                Color: "#f19900",
            },
            {
                _id: "674d2655080eea26407aee91",
                Name: "API Owner Two",
                TeamName: "API Squad Beta",
                Players: [],
                Amount_Used: 0,
                Amount_Assigned: 2000,
                Color: "#007fbe",
            },
        ];

        apiPlayersDb = [
            {
                _id: "674d2654080eea26407aede8",
                Name: "API Player One",
                Captain: true,
                SoldFor: 0,
                pending: false,
            },
            {
                _id: "674d2654080eea26407aedeb",
                Name: "API Player Two",
                SoldFor: 0,
                pending: false,
            },
        ];

        services.setPlayer.mockResolvedValue({ success: true });
        services.setTeam.mockResolvedValue({ success: true });
        services.getTeams.mockImplementation(async () => ({
            success: true,
            data: JSON.parse(JSON.stringify(apiTeamsDb)),
        }));
        services.getPlayers.mockImplementation(async () => ({
            success: true,
            data: JSON.parse(JSON.stringify(apiPlayersDb)),
        }));
        services.updateTeamList.mockImplementation(async ({ data }) => {
            const entry = data[0];
            const team = apiTeamsDb.find((t) => t._id === entry.teamId);
            const player = apiPlayersDb.find((p) => p._id === entry.playerId);
            if (team && player) {
                if (entry.playerDeleteFlow) {
                    team.Players = team.Players.filter((p) => p._id !== entry.playerId);
                } else {
                    team.Players.push({ ...player, SoldFor: entry.Amount_Used - team.Amount_Used });
                }
                team.Amount_Used = entry.Amount_Used;
            }
            return { success: true };
        });
        services.updatePlayerList.mockImplementation(async ({ data }) => {
            const entry = data[0];
            const player = apiPlayersDb.find((p) => p._id === entry._id);
            if (player) {
                if ("SoldFor" in entry) player.SoldFor = entry.SoldFor;
                if ("pending" in entry) player.pending = entry.pending;
            }
            return { success: true };
        });
        services.getLocalBackupFile.mockResolvedValue({ success: false, data: null });
        services.saveLocalBackupFile.mockResolvedValue({ success: true });
        services.clearLocalBackupFile.mockResolvedValue({ success: true });
    });

    test("uses backend API for load, buy, direct assign, and delete without reading or modifying localStorage or local backup file", async () => {
        // Pre-populate local-flow data in localStorage to prove API mode NEVER reads or overwrites it
        const untouchedLocalFlowSentinel = JSON.stringify({
            sentinel: "LOCAL_FLOW_ONLY",
            initialTeamList: [{ _id: "local-0", Name: "Local Team Should Not Load", Players: [] }],
            initialPlayerList: [{ _id: "local-p0", Name: "Local Player Should Not Load" }],
        });
        localStorage.setItem(LOCAL_STORAGE_KEY, untouchedLocalFlowSentinel);

        const apiStore = createAppStore();
        render(<App customStore={apiStore} />);

        // 1. Loads strictly from API (not from localStorage sentinel)
        expect(await screen.findByText(/API Owner One/i)).toBeInTheDocument();
        expect(screen.queryByText(/Local Team Should Not Load/i)).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Reset Auction/i })).not.toBeInTheDocument();
        expect(services.setPlayer).toHaveBeenCalledTimes(1);
        expect(services.setTeam).toHaveBeenCalledTimes(1);
        expect(services.getTeams).toHaveBeenCalled();
        expect(services.getPlayers).toHaveBeenCalled();

        // 2. Select & Buy API Player One for API Owner One -> calls updateTeamList & updatePlayerList
        userEvent.click(screen.getByLabelText(/Search player for auction/i));
        fireEvent.mouseDown(
            await screen.findByRole("option", { name: /API Player One/i })
        );
        expect((await screen.findAllByText("API Player One")).length).toBeGreaterThanOrEqual(1);

        userEvent.click(screen.getByRole("button", { name: /API Owner One/i }));
        userEvent.click(await screen.findByRole("button", { name: /^Yes$/i }));

        await waitFor(() => {
            expect(services.updateTeamList).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.arrayContaining([
                        expect.objectContaining({
                            teamId: "674d2655080eea26407aee90",
                            playerId: "674d2654080eea26407aede8",
                        }),
                    ]),
                })
            );
            expect(services.updatePlayerList).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.arrayContaining([
                        expect.objectContaining({
                            _id: "674d2654080eea26407aede8",
                            pending: false,
                        }),
                    ]),
                })
            );
        });

        // 3. Direct Assign API Player Two to API Owner Two -> calls backend APIs
        userEvent.click(screen.getByRole("button", { name: /Direct Assign Player/i }));
        const selects = await screen.findAllByRole("combobox");
        userEvent.selectOptions(selects[0], "674d2654080eea26407aedeb");
        const teamSelect = (await screen.findAllByRole("combobox"))[1];
        userEvent.selectOptions(teamSelect, "674d2655080eea26407aee91");
        const priceInput = screen.getByRole("spinbutton");
        userEvent.clear(priceInput);
        userEvent.type(priceInput, "350");
        userEvent.click(screen.getByRole("button", { name: /^Submit$/i }));

        await waitFor(() => {
            expect(services.updatePlayerList).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.arrayContaining([
                        expect.objectContaining({
                            _id: "674d2654080eea26407aedeb",
                            SoldFor: 350,
                        }),
                    ]),
                })
            );
        });

        // 4. Delete API Player One from API Owner One -> calls backend delete flow
        userEvent.click(screen.getByRole("button", { name: /Remove API Player One/i }));
        userEvent.click(await screen.findByRole("button", { name: /^Yes$/i }));

        await waitFor(() => {
            expect(services.updateTeamList).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.arrayContaining([
                        expect.objectContaining({
                            playerDeleteFlow: true,
                            teamId: "674d2655080eea26407aee90",
                            playerId: "674d2654080eea26407aede8",
                        }),
                    ]),
                })
            );
        });

        // 5. Verify ZERO interference with local flow: localStorage is untouched & disk backup APIs never called
        expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBe(untouchedLocalFlowSentinel);
        expect(services.getLocalBackupFile).not.toHaveBeenCalled();
        expect(services.saveLocalBackupFile).not.toHaveBeenCalled();
        expect(services.clearLocalBackupFile).not.toHaveBeenCalled();
    }, 20000);
});
