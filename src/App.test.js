import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import * as services from "./services";
import players from "./externalLists/ListOfPlayersLatest";
import teams from "./externalLists/ListOfTeams";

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
}));

describe("App integration", () => {
    beforeEach(() => {
        localStorage.clear();
        jest.clearAllMocks();
        services.setPlayer.mockResolvedValue({ success: false, error: "Offline" });
        services.setTeam.mockResolvedValue({ success: false, error: "Offline" });
        services.getPlayers.mockResolvedValue({ success: false, data: null, error: "Offline" });
        services.getTeams.mockResolvedValue({ success: false, data: null, error: "Offline" });
    });

    test("starts without auto-loading first player, lets user search via autocomplete, buys player, and removes sold player from autocomplete", async () => {
        const firstPlayer = players[0];
        const firstTeam = teams[0];
        const firstWordOfPlayerName = firstPlayer.Name.split(/\s+/)[0];

        render(<App />);

        // Should fall back to local data and prompt user to select a player (no auto-loaded first player)
        expect(await screen.findByText(new RegExp(firstTeam.Name, "i"))).toBeInTheDocument();
        expect(screen.getByText(/Select a Player to Auction/i)).toBeInTheDocument();

        // Type first player's full name in the autocomplete search field below Next Player
        const searchInput = screen.getByLabelText(/Search player for auction/i);
        userEvent.type(searchInput, firstPlayer.Name);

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

        // Searching the sold player again shows them marked as Sold and non-selectable
        const searchInputAfterSale = screen.getByLabelText(/Search player for auction/i);
        userEvent.type(searchInputAfterSale, firstPlayer.Name);
        const soldOption = await screen.findByRole("option", {
            name: new RegExp(`${firstPlayer.Name}.*Sold`, "i"),
        });
        expect(soldOption).toHaveAttribute("aria-disabled", "true");

        // Clicking the sold option must NOT load them back onto the auction stage
        fireEvent.mouseDown(soldOption);
        expect(screen.getByText(/Select a Player to Auction/i)).toBeInTheDocument();
    });

    test("supports Female, Senior, and Captain shortcut filters via pills, Alt+key, and prefix typing", async () => {
        const expectedFemales = players.filter((p) => p.Gender === "F");
        const expectedSeniors = players.filter((p) => p.Gender === "S");
        const expectedCaptains = players.filter((p) => p.Captain);

        render(<App />);
        expect(await screen.findByText(/Select a Player to Auction/i)).toBeInTheDocument();

        // 1. Click Female chip -> dropdown shows only Female players
        userEvent.click(screen.getByRole("button", { name: /Female/i }));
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
        const searchInput = screen.getByLabelText(/Search player for auction/i);
        userEvent.type(searchInput, "f:");
        await waitFor(() => {
            expect(screen.getAllByRole("option")).toHaveLength(expectedFemales.length);
        });
    });
});
