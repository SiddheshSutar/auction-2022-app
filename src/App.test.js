import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import App, { THEME_STORAGE_KEY } from "./App";
import TeamButtons from "./TeamButtons";
import { createAppStore } from "./store";
import storeReducer, {
    LOCAL_STORAGE_KEY,
    initializeAuctionData,
    selectPlayerForAuction,
    setCurrentBidPrice,
} from "./redux/storeSlice";
import * as services from "./services";
import players from "./externalLists/ListOfPlayersLatest";
import teams from "./externalLists/ListOfTeams";
import { API_BASED_APP, DEFAULT_BID_PRICE, MAX_BID_PRICE } from "./constants";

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

describe("App integration", () => {
    beforeEach(() => {
        localStorage.clear();
        jest.clearAllMocks();
        services.setPlayer.mockResolvedValue({ success: false, error: "Offline" });
        services.setTeam.mockResolvedValue({ success: false, error: "Offline" });
        services.getPlayers.mockResolvedValue({ success: false, data: null, error: "Offline" });
        services.getTeams.mockResolvedValue({ success: false, data: null, error: "Offline" });
        services.getLocalBackupFile.mockResolvedValue({ success: false, data: null });
        services.saveLocalBackupFile.mockResolvedValue({ success: true });
        services.clearLocalBackupFile.mockResolvedValue({ success: true });
    });

    test("starts without auto-loading first player, lets user search via autocomplete, buys player, and removes sold player from autocomplete", async () => {
        const firstPlayer = players[0];
        const firstTeam = teams[0];
        const firstWordOfPlayerName = firstPlayer.Name.split(/\s+/)[0];

        render(<App customStore={createAppStore()} />);

        // Should fall back to local data and prompt user to select a player (no auto-loaded first player)
        expect(await screen.findByText(new RegExp(firstTeam.Name, "i"))).toBeInTheDocument();
        expect(screen.getByText(/Select a Player to Auction/i)).toBeInTheDocument();
        expect(screen.getByAltText(/SSPL Logo/i)).toBeInTheDocument();
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

        // Click the search icon button at the end of the filters row to open the search modal
        userEvent.click(screen.getByRole("button", { name: /Search player for auction/i }));
        const modalSearchInput = await screen.findByLabelText(/Filter players by name/i);
        userEvent.type(modalSearchInput, firstPlayer.Name);

        const option = await screen.findByRole("option", {
            name: new RegExp(firstPlayer.Name, "i"),
        });
        fireEvent.mouseDown(option);

        // Selected player info is populated for auction
        expect(await screen.findByText(firstPlayer.Name)).toBeInTheDocument();

        // Buy player for first team
        userEvent.click(screen.getByRole("button", { name: new RegExp(firstTeam.Name, "i") }));
        expect(await screen.findByText(/Confirming to buy player\?/i)).toBeInTheDocument();
        userEvent.click(screen.getByRole("button", { name: /^Yes$/i }));

        // Player appears in team roster and stage resets to search state
        await waitFor(() => {
            expect(screen.getByText(new RegExp(`^${firstWordOfPlayerName}$`, "i"))).toBeInTheDocument();
        });
        expect(screen.getByText(/Select a Player to Auction/i)).toBeInTheDocument();

        // Searching the sold player again via the search icon shows them marked as Sold and non-selectable
        userEvent.click(screen.getByRole("button", { name: /Search player for auction/i }));
        const modalSearchAfterSale = await screen.findByLabelText(/Filter players by name/i);
        userEvent.type(modalSearchAfterSale, firstPlayer.Name);
        const soldOption = await screen.findByRole("option", {
            name: new RegExp(`${firstPlayer.Name}.*Sold`, "i"),
        });
        expect(soldOption).toHaveAttribute("aria-disabled", "true");

        // Clicking the sold option must NOT load them back onto the auction stage
        fireEvent.mouseDown(soldOption);
        expect(screen.getByText(/Select a Player to Auction/i)).toBeInTheDocument();
    }, 15000);

    test("supports Female, Senior, and Captain shortcut filters via pills, Alt+key, and prefix typing", async () => {
        const expectedFemales = players.filter((p) => p.Gender === "F");
        const expectedSeniors = players.filter((p) => p.Gender === "S");
        const expectedCaptains = players.filter((p) => p.Captain);

        render(<App customStore={createAppStore()} />);
        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();

        // 1. Open search modal via search icon & click Female chip -> shows only Female players
        expect(screen.queryByRole("button", { name: /Female/i })).not.toBeInTheDocument();
        userEvent.click(screen.getByRole("button", { name: /Search player for auction/i }));
        userEvent.click(await screen.findByRole("button", { name: /Female/i }));
        const femaleOptions = await screen.findAllByRole("option");
        expect(femaleOptions).toHaveLength(expectedFemales.length);

        // 2. Keyboard shortcut Alt+S -> switches to Senior players
        fireEvent.keyDown(window, { key: "s", altKey: true });
        await waitFor(() => {
            expect(screen.getAllByRole("option")).toHaveLength(expectedSeniors.length);
        });

        // 3. Keyboard shortcut Alt+C -> switches to Captain players
        fireEvent.keyDown(window, { key: "c", altKey: true });
        await waitFor(() => {
            expect(screen.getAllByRole("option")).toHaveLength(expectedCaptains.length);
        });

        // 4. Reset to All with Alt+A, then test inline prefix shortcut "f:"
        fireEvent.keyDown(window, { key: "a", altKey: true });
        const modalSearchInput = screen.getByLabelText(/Filter players by name/i);
        userEvent.type(modalSearchInput, "f:");
        await waitFor(() => {
            expect(screen.getAllByRole("option")).toHaveLength(expectedFemales.length);
        });

        // 5. Closing the modal via Close button keeps it closed (does not bounce back open)
        userEvent.click(screen.getByRole("button", { name: /^Close$/i }));
        await waitFor(() => {
            expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
        });
    }, 15000);

    test("shows over-budget warning icon and tooltip when bid exceeds team remaining balance", () => {
        const regularPlayer = players.find(
            (p) => !p.Captain && !p.GameChanger && p.Gender !== "F" && p.Gender !== "S"
        );
        const teamWith747Used = {
            ...teams[0],
            Amount_Used: 747,
            Amount_Assigned: 1000,
            Players: [],
        };

        const testStore = configureStore({ reducer: { store: storeReducer } });
        testStore.dispatch(
            initializeAuctionData({
                teams: [teamWith747Used],
                players: [regularPlayer],
                isApiMode: false,
            })
        );
        testStore.dispatch(selectPlayerForAuction(String(regularPlayer.id)));
        testStore.dispatch(setCurrentBidPrice(303));

        render(
            <Provider store={testStore}>
                <TeamButtons />
            </Provider>
        );

        const teamBtn = screen.getByRole("button", {
            name: new RegExp(teamWith747Used.Name, "i"),
        });
        expect(teamBtn).toBeDisabled();
        expect(screen.getByAltText(/budget warning/i)).toBeInTheDocument();
        expect(
            screen.getAllByTitle(/Over budget: bid \(303\) exceeds remaining balance \(253\)/i)
                .length
        ).toBeGreaterThanOrEqual(1);
    });

    test("caps bidding at MAX_BID_PRICE (800) and disables increment buttons", async () => {
        render(<App customStore={createAppStore()} />);
        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();

        userEvent.click(screen.getByLabelText(/Search player for auction/i));
        const option = await screen.findByRole("option", {
            name: new RegExp(players[0].Name, "i"),
        });
        fireEvent.mouseDown(option);

        const plus50 = await screen.findByRole("button", { name: "+50" });
        for (let i = 0; i < 15; i++) {
            if (!plus50.disabled) userEvent.click(plus50);
        }

        expect(plus50).toBeDisabled();
        expect(screen.getByText(new RegExp(`Max Bid \\(${MAX_BID_PRICE}\\)`, "i"))).toBeInTheDocument();
    }, 15000);

    test("persists full auction state in localStorage and restores accurately across browser refreshes when API_BASED_APP=false", async () => {
        expect(API_BASED_APP).toBe(false);

        const player1 = players[0];
        const player2 = players[1];
        const player3 = players[2];
        const team1 = teams[0];
        const team2 = teams[1];
        const player1FirstWord = player1.Name.split(/\s+/)[0];
        const player3FirstWord = player3.Name.split(/\s+/)[0];

        // --- SESSION 1: Buy player1, select player2 & raise bid, direct-assign player3 ---
        const store1 = createAppStore();
        const { unmount } = render(<App customStore={store1} />);

        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();
        // Fresh load should not overwrite localStorage before any action
        expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBeNull();

        // 1. Select player1, raise bid +50 (DEFAULT_BID_PRICE + 50), sell to team1
        userEvent.click(screen.getByLabelText(/Search player for auction/i));
        fireEvent.mouseDown(
            await screen.findByRole("option", { name: new RegExp(player1.Name, "i") })
        );
        expect(await screen.findByText(player1.Name)).toBeInTheDocument();

        const expectedPrice1 = DEFAULT_BID_PRICE + 50;
        userEvent.click(screen.getByRole("button", { name: "+50" }));
        userEvent.click(screen.getByRole("button", { name: new RegExp(team1.Name, "i") }));
        userEvent.click(await screen.findByRole("button", { name: /^Yes$/i }));

        await waitFor(() => {
            expect(screen.getByText(new RegExp(`^${player1FirstWord}$`, "i"))).toBeInTheDocument();
        });

        // 2. Directly assign player3 to team2 for 400
        userEvent.click(screen.getByRole("button", { name: /Direct Assign Player/i }));
        const selects = await screen.findAllByRole("combobox");
        userEvent.selectOptions(selects[0], String(player3.id));
        const teamSelect = (await screen.findAllByRole("combobox"))[1];
        userEvent.selectOptions(teamSelect, String(team2.id));
        const priceInput = screen.getByRole("spinbutton");
        userEvent.clear(priceInput);
        userEvent.type(priceInput, "400");
        userEvent.click(screen.getByRole("button", { name: /^Submit$/i }));

        await waitFor(() => {
            expect(screen.getByText(new RegExp(`^${player3FirstWord}$`, "i"))).toBeInTheDocument();
        });

        // 3. Select player2 and bump bid +100 (mid-bidding state before refresh!)
        userEvent.click(screen.getByLabelText(/Search player for auction/i));
        fireEvent.mouseDown(
            await screen.findByRole("option", { name: new RegExp(player2.Name, "i") })
        );
        expect(await screen.findByText(player2.Name)).toBeInTheDocument();
        userEvent.click(screen.getByRole("button", { name: "+50" }));
        userEvent.click(screen.getByRole("button", { name: "+50" }));
        const expectedMidBid = DEFAULT_BID_PRICE + 100;

        // Inspect exact localStorage payload before simulated refresh
        const savedRaw = localStorage.getItem(LOCAL_STORAGE_KEY);
        expect(savedRaw).not.toBeNull();
        const saved = JSON.parse(savedRaw);
        expect(saved.soldPlayers).toHaveLength(2);
        expect(saved.initialTeamList[0].Amount_Used).toBe(expectedPrice1);
        expect(saved.initialTeamList[0].Players).toHaveLength(1);
        expect(saved.initialTeamList[0].Players[0].Name).toBe(player1.Name);
        expect(saved.initialTeamList[0].Players[0].SoldFor).toBe(expectedPrice1);
        expect(saved.initialTeamList[1].Amount_Used).toBe(400);
        expect(saved.initialTeamList[1].Players[0].Name).toBe(player3.Name);
        expect(saved.currentPlayer.Name).toBe(player2.Name);
        expect(saved.currentBidPrice).toBe(expectedMidBid);

        // --- SIMULATED BROWSER REFRESH #1 (unmount + brand-new Redux store) ---
        unmount();
        const store2 = createAppStore();
        const render2 = render(<App customStore={store2} />);

        // Verify ALL state restored automatically from localStorage!
        expect(await screen.findByText(/Resumed saved auction \(2 sold, 0 pending\)/i)).toBeInTheDocument();
        expect(screen.getByText(player2.Name)).toBeInTheDocument();
        expect(screen.getByText(new RegExp(`^${player1FirstWord}$`, "i"))).toBeInTheDocument();
        expect(screen.getByText(new RegExp(`^${player3FirstWord}$`, "i"))).toBeInTheDocument();
        expect(store2.getState().store.currentBidPrice).toBe(expectedMidBid);
        expect(store2.getState().store.initialTeamList[0].Amount_Used).toBe(expectedPrice1);
        expect(store2.getState().store.initialTeamList[1].Amount_Used).toBe(400);

        // Verify sold players remain marked Sold & non-selectable after refresh
        userEvent.click(screen.getByLabelText(/Search player for auction/i));
        const soldOptionAfterRefresh = await screen.findByRole("option", {
            name: new RegExp(`${player1.Name}.*Sold`, "i"),
        });
        expect(soldOptionAfterRefresh).toHaveAttribute("aria-disabled", "true");
        userEvent.click(screen.getByRole("button", { name: /^Close$/i }));
        await waitFor(() => {
            expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
        });

        // --- DELETE player1 from team1 -> SIMULATED BROWSER REFRESH #2 ---
        userEvent.click(screen.getByRole("button", { name: new RegExp(`Remove ${player1.Name}`, "i") }));
        userEvent.click(await screen.findByRole("button", { name: /^Yes$/i }));

        await waitFor(() => {
            expect(store2.getState().store.initialTeamList[0].Amount_Used).toBe(0);
        });

        render2.unmount();
        const store3 = createAppStore();
        const render3 = render(<App customStore={store3} />);

        expect(await screen.findByText(/Resumed saved auction \(1 sold/i)).toBeInTheDocument();
        expect(store3.getState().store.initialTeamList[0].Amount_Used).toBe(0);
        expect(store3.getState().store.initialTeamList[0].Players).toHaveLength(0);
        expect(store3.getState().store.initialTeamList[1].Amount_Used).toBe(400);
        expect(store3.getState().store.currentPlayer.Name).toBe(player1.Name);

        // --- RESET AUCTION -> SIMULATED BROWSER REFRESH #3 ---
        userEvent.click(screen.getByRole("button", { name: /Reset Auction/i }));
        userEvent.click(await screen.findByRole("button", { name: /Yes, Reset/i }));

        expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBeNull();
        expect(store3.getState().store.soldPlayers).toHaveLength(0);

        render3.unmount();
        const store4 = createAppStore();
        render(<App customStore={store4} />);
        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();
        expect(store4.getState().store.soldPlayers).toHaveLength(0);
        expect(store4.getState().store.initialTeamList[0].Amount_Used).toBe(0);
        expect(store4.getState().store.initialTeamList[1].Amount_Used).toBe(0);
    }, 25000);

    test("recovers gracefully when localStorage contains corrupted JSON", async () => {
        localStorage.setItem(LOCAL_STORAGE_KEY, "{bad-json!!!");
        const freshStore = createAppStore();
        render(<App customStore={freshStore} />);

        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();
        expect(freshStore.getState().store.initialTeamList.length).toBe(teams.length);
        expect(freshStore.getState().store.initialPlayerList.length).toBe(players.length);
    }, 15000);

    test("writes 2nd-level JSON backup on player sale and restores from it on refresh & before adding player back when localStorage is absent", async () => {
        let simulatedDiskBackup = null;
        services.saveLocalBackupFile.mockImplementation(async (snapshot) => {
            simulatedDiskBackup = JSON.parse(JSON.stringify(snapshot));
            return { success: true };
        });
        services.getLocalBackupFile.mockImplementation(async () =>
            simulatedDiskBackup
                ? { success: true, data: JSON.parse(JSON.stringify(simulatedDiskBackup)) }
                : { success: false, data: null }
        );
        services.clearLocalBackupFile.mockImplementation(async () => {
            simulatedDiskBackup = null;
            return { success: true };
        });

        const player1 = players[0];
        const player2 = players[1];
        const team1 = teams[0];
        const team2 = teams[1];
        const player1FirstWord = player1.Name.split(/\s+/)[0];
        const player2FirstWord = player2.Name.split(/\s+/)[0];

        // 1. Sell player1 to team1 -> triggers 2nd-level JSON backup write
        const store1 = createAppStore();
        const render1 = render(<App customStore={store1} />);
        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();

        userEvent.click(screen.getByLabelText(/Search player for auction/i));
        fireEvent.mouseDown(
            await screen.findByRole("option", { name: new RegExp(player1.Name, "i") })
        );
        expect(await screen.findByText(player1.Name)).toBeInTheDocument();
        userEvent.click(screen.getByRole("button", { name: new RegExp(team1.Name, "i") }));
        userEvent.click(await screen.findByRole("button", { name: /^Yes$/i }));

        await waitFor(() => {
            expect(simulatedDiskBackup).not.toBeNull();
        });
        expect(simulatedDiskBackup.soldPlayers).toHaveLength(1);
        expect(simulatedDiskBackup.initialTeamList[0].Players[0].Name).toBe(player1.Name);

        // 2. Wipe browser localStorage completely AND simulate browser refresh!
        localStorage.clear();
        expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBeNull();
        render1.unmount();

        const store2 = createAppStore();
        const render2 = render(<App customStore={store2} />);

        // App recovers automatically from 2nd-level disk JSON backup & re-hydrates localStorage
        expect(
            await screen.findByText(/Restored auction from local JSON backup file \(1 sold, 0 pending\)/i)
        ).toBeInTheDocument();
        expect(screen.getByText(new RegExp(`^${player1FirstWord}$`, "i"))).toBeInTheDocument();
        expect(localStorage.getItem(LOCAL_STORAGE_KEY)).not.toBeNull();

        // 3. Sell player2 to team2, then clear localStorage BEFORE adding player1 back (deletePlayer)
        userEvent.click(screen.getByLabelText(/Search player for auction/i));
        fireEvent.mouseDown(
            await screen.findByRole("option", { name: new RegExp(player2.Name, "i") })
        );
        expect(await screen.findByText(player2.Name)).toBeInTheDocument();
        userEvent.click(screen.getByRole("button", { name: new RegExp(team2.Name, "i") }));
        userEvent.click(await screen.findByRole("button", { name: /^Yes$/i }));

        await waitFor(() => {
            expect(screen.getByText(new RegExp(`^${player2FirstWord}$`, "i"))).toBeInTheDocument();
        });
        expect(simulatedDiskBackup.soldPlayers).toHaveLength(2);

        // Clear localStorage right before adding player1 back
        localStorage.clear();
        services.getLocalBackupFile.mockClear();

        userEvent.click(screen.getByRole("button", { name: new RegExp(`Remove ${player1.Name}`, "i") }));
        userEvent.click(await screen.findByRole("button", { name: /^Yes$/i }));

        await waitFor(() => {
            expect(services.getLocalBackupFile).toHaveBeenCalled();
            expect(store2.getState().store.initialTeamList[0].Players).toHaveLength(0);
        });
        // Team 2 still retains player2, localStorage & disk backup are both updated to 1 sold
        expect(store2.getState().store.initialTeamList[1].Players).toHaveLength(1);
        expect(localStorage.getItem(LOCAL_STORAGE_KEY)).not.toBeNull();
        expect(simulatedDiskBackup.soldPlayers).toHaveLength(1);
        expect(simulatedDiskBackup.soldPlayers[0].Name).toBe(player2.Name);

        // 4. Reset clears both localStorage and disk JSON backup file
        userEvent.click(screen.getByRole("button", { name: /Reset Auction/i }));
        userEvent.click(await screen.findByRole("button", { name: /Yes, Reset/i }));

        await waitFor(() => {
            expect(simulatedDiskBackup).toBeNull();
        });
        expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBeNull();
        render2.unmount();
    }, 25000);

    test("defaults to light theme, toggles to dark theme at bottom-right, and persists preference across refresh", async () => {
        const { unmount } = render(<App customStore={createAppStore()} />);
        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();

        // Defaults to light theme
        expect(document.documentElement).toHaveAttribute("data-theme", "light");
        const toggleBtn = screen.getByRole("button", { name: /Switch to Dark Mode/i });
        expect(toggleBtn).toHaveAttribute("aria-pressed", "false");

        // Toggle to dark theme
        userEvent.click(toggleBtn);
        await waitFor(() => {
            expect(document.documentElement).toHaveAttribute("data-theme", "dark");
        });
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
        expect(
            screen.getByRole("button", { name: /Switch to Light Mode/i })
        ).toHaveAttribute("aria-pressed", "true");

        // Simulated refresh preserves dark theme
        unmount();
        const render2 = render(<App customStore={createAppStore()} />);
        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();
        await waitFor(() => {
            expect(document.documentElement).toHaveAttribute("data-theme", "dark");
        });

        // Toggle back to light theme
        userEvent.click(screen.getByRole("button", { name: /Switch to Light Mode/i }));
        await waitFor(() => {
            expect(document.documentElement).toHaveAttribute("data-theme", "light");
        });
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
        render2.unmount();
    });
});
