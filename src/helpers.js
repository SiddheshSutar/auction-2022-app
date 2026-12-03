import teams from "./externalLists/ListOfTeams";
import {
    BASE_AMOUNT,
    CAPTAIN_BASE_PRICE,
    GAME_CHANGER_BASE_PRICE,
    MAX_AMOUNT,
    MAX_BID_PRICE,
    MIN_PLAYERS,
    OWNER_BASE_PRICE,
} from "./constants";

export * from "./constants";

export const getEntityId = (entity) => {
    if (!entity || typeof entity !== "object") return "";
    if (entity._id !== undefined && entity._id !== null && String(entity._id) !== "") {
        return String(entity._id);
    }
    if (entity.id !== undefined && entity.id !== null && String(entity.id) !== "") {
        return String(entity.id);
    }
    return "";
};

export const normalizePlayer = (player, fallbackIndex = 0) => {
    if (!player || typeof player !== "object") return null;
    const id = getEntityId(player) || `player-${fallbackIndex}`;
    return {
        ...player,
        _id: id,
        SoldFor: Number(player.SoldFor) || 0,
        pending: Boolean(player.pending),
    };
};

export const normalizePlayers = (list) => {
    if (!Array.isArray(list)) return [];
    return list
        .map((player, index) => normalizePlayer(player, index))
        .filter(Boolean);
};

export const normalizeTeam = (team, fallbackIndex = 0) => {
    if (!team || typeof team !== "object") return null;
    const id = getEntityId(team) || `team-${fallbackIndex}`;
    return {
        ...team,
        _id: id,
        Players: normalizePlayers(Array.isArray(team.Players) ? team.Players : []),
        Amount_Used: Math.max(0, Number(team.Amount_Used) || 0),
        Amount_Assigned:
            Number(team.Amount_Assigned) > 0 ? Number(team.Amount_Assigned) : MAX_AMOUNT,
    };
};

export const normalizeTeams = (list) => {
    if (!Array.isArray(list)) return [];
    return list
        .map((team, index) => normalizeTeam(team, index))
        .filter(Boolean);
};

export const checkIfBought = (playerObj, teamList = []) => {
    const targetId = getEntityId(playerObj);
    if (!targetId || !Array.isArray(teamList)) return false;

    return teamList.some(
        (team) =>
            Array.isArray(team?.Players) &&
            team.Players.some((player) => getEntityId(player) === targetId)
    );
};

export const isPlayerSold = (playerObj, soldPlayers = [], teamList = []) => {
    if (!playerObj) return false;
    if (Number(playerObj.SoldFor) > 0) return true;

    const targetId = getEntityId(playerObj);
    if (!targetId) return false;

    if (
        Array.isArray(soldPlayers) &&
        soldPlayers.some((player) => getEntityId(player) === targetId)
    ) {
        return true;
    }

    return checkIfBought(playerObj, teamList);
};

export const parseStringifyArray = (input) => {
    if (input === undefined) return undefined;
    return JSON.parse(JSON.stringify(input));
};

function shuffle(array) {
    const copy = [...array];
    let currentIndex = copy.length;
    let randomIndex;

    while (currentIndex > 0) {
        randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;

        [copy[currentIndex], copy[randomIndex]] = [
            copy[randomIndex],
            copy[currentIndex],
        ];
    }

    return copy;
}

function sect(array) {
    const copy = [...array];
    let start = 0;
    let end = copy.length - 1;
    let count = 0;
    let index = 0;

    while (start <= end) {
        if (++count % 2 === 0) {
            copy[index++] = array[start];
            start++;
        } else {
            copy[index++] = array[end];
            end--;
        }
    }
    return copy;
}

const staticMatches = [
    ["7 Wonders", "Sai Prasad"],
    ["DSP Sky", "Power Hitters"],
    ["Mumbai Mafia", "Shiv Shambhu"],
    ["Old Fox", "Red Wings"],
    ["Power Hitters", "Sai Prasad"],
    ["DSP Sky", "7 Wonders"],
    ["Old Fox", "Power Hitters"],
    // day 2
    ["Shiv Shambhu", "Sai Prasad"],
    ["Mumbai Mafia", "Old Fox"],
    ["DSP Sky", "Red Wings"],
    ["Shiv Shambhu", "7 Wonders"],
    ["Power Hitters", "Red Wings"],
    ["Mumbai Mafia", "7 Wonders"],
    ["Old Fox", "DSP Sky"],
    // day 3
    ["DSP Sky", "Sai Prasad"],
    ["Old Fox", "7 Wonders"],
    ["Sai Prasad", "Red Wings"],
    ["Shiv Shambhu", "DSP Sky"],
    ["7 Wonders", "Red Wings"],
    ["Old Fox", "Sai Prasad"],
    ["Power Hitters", "7 Wonders"],
    ["Mumbai Mafia", "DSP Sky"],
    ["Shiv Shambhu", "Old Fox"],
    ["Mumbai Mafia", "Power Hitters"],
    ["Shiv Shambhu", "Red Wings"],
    ["Mumbai Mafia", "Sai Prasad"],
    ["Shiv Shambhu", "Power Hitters"],
    ["Mumbai Mafia", "Red Wings"],
];

export const generateMatches = (matchesPassed, teamsSource = teams) => {
    const activeTeams =
        Array.isArray(teamsSource) && teamsSource.length > 0 ? teamsSource : teams;
    const teamByName = new Map(activeTeams.map((item) => [item.TeamName, item]));

    let matchPairs;
    const buildDynamicPairs = () => {
        const storedTeams = activeTeams.map((item) => item.TeamName);
        const generated = [];
        for (let i = 0; i < storedTeams.length; i++) {
            for (let j = i + 1; j < storedTeams.length; j++) {
                generated.push([storedTeams[i], storedTeams[j]]);
            }
        }
        return shuffle(sect(generated));
    };

    if (matchesPassed) {
        matchPairs = buildDynamicPairs();
    } else {
        const allStaticExist = staticMatches.every(
            ([t1, t2]) => teamByName.has(t1) && teamByName.has(t2)
        );
        matchPairs = allStaticExist ? staticMatches : buildDynamicPairs();
    }

    return matchPairs.map(([teamA, teamB]) => {
        const colorA = teamByName.get(teamA)?.Color || "#000000";
        const colorB = teamByName.get(teamB)?.Color || "#000000";
        return `<span class="match-name">
           <span class="team-name" style="color: ${colorA};">${teamA}</span> vs <span class="team-name" style="color: ${colorB};">${teamB}</span>
        </span>`;
    });
};

export const checkFemaleOrSenior = ({ currentTeam, currentPlayer }) => {
    if (!currentPlayer || !currentTeam || !Array.isArray(currentTeam.Players)) {
        return false;
    }

    return (
        (currentPlayer.Gender === "S" &&
            currentTeam.Players.some((player) => player?.Gender === "S")) ||
        (currentPlayer.Gender === "F" &&
            currentTeam.Players.some((player) => player?.Gender === "F"))
    );
};

export const isSelfSenior = ({ currentTeam, currentPlayer }) => {
    if (!currentPlayer || !currentTeam) return false;
    return (
        currentPlayer.Gender === "S" &&
        currentTeam.Name === currentPlayer.Name &&
        Boolean(currentPlayer.Owner)
    );
};

export const removeIdKeyFromArry = (arr) => {
    if (!Array.isArray(arr)) return [];
    return arr.map((item) => {
        const newObj = { ...item };
        if ("id" in newObj) delete newObj.id;
        return newObj;
    });
};

export const isCurrentPlayerCondition = (obj, type) => {
    if (!getEntityId(obj)) return false;

    if (type === "S") return obj?.Gender === "S";
    if (type === "F") return obj?.Gender === "F";
    if (type === "GC") return Boolean(obj?.GameChanger);
    if (type === "C") return Boolean(obj?.Captain);
    if (type === "O") return Boolean(obj?.Owner);

    return false;
};

export const getTeamEligibilityError = ({
    team,
    player,
    bidPrice,
    allTeams = [],
    ignoreCompositionRules = false,
}) => {
    if (!team) return "Team not found.";
    if (!player) return "Player not found.";

    const price = Number(bidPrice);
    if (!Number.isFinite(price) || price <= 0) {
        return "Bid price must be greater than 0.";
    }

    if (price > MAX_BID_PRICE) {
        return `Bid price cannot exceed the maximum limit of ${MAX_BID_PRICE}.`;
    }

    if (Number(player.SoldFor) > 0 || checkIfBought(player, allTeams)) {
        return `${player.Name || "Player"} has already been sold.`;
    }

    const assigned =
        Number(team.Amount_Assigned) > 0 ? Number(team.Amount_Assigned) : MAX_AMOUNT;
    const used = Math.max(0, Number(team.Amount_Used) || 0);
    const availableBalance = assigned - used;

    if (price > availableBalance) {
        return `Not enough balance left for ${team.Name}. Available balance: ${availableBalance}`;
    }

    if (!ignoreCompositionRules) {
        const teamPlayers = Array.isArray(team.Players) ? team.Players : [];
        if (player.Captain && teamPlayers.some((p) => p?.Captain)) {
            return `${team.Name} already has a Captain.`;
        }
        if (player.GameChanger && teamPlayers.some((p) => p?.GameChanger)) {
            return `${team.Name} already has a Game Changer.`;
        }
        if (player.Gender === "F" && teamPlayers.some((p) => p?.Gender === "F")) {
            return `${team.Name} already has a Female player.`;
        }
        if (player.Gender === "S" && teamPlayers.some((p) => p?.Gender === "S")) {
            return `${team.Name} already has a Senior player.`;
        }
    }

    return null;
};

export const calculatePredictedSpend = ({ team, currentPlayer, currentBidPrice }) => {
    const teamPlayers = Array.isArray(team?.Players) ? team.Players : [];
    const alreadyHasGameChanger = teamPlayers.some((obj) => obj?.GameChanger);
    const alreadyHasCaptain = teamPlayers.some((obj) => obj?.Captain);
    const alreadyHasOwner = teamPlayers.some((obj) => obj?.Owner);
    const isOwnerPlaying = Boolean(team?.Is_Owner_Playing);

    const bid = Math.max(0, Number(currentBidPrice) || 0);
    let predictedAmountSpent = Math.max(0, Number(team?.Amount_Used) || 0) + bid;

    // After buying currentPlayer, team will have (teamPlayers.length + 1) players
    let remainingSlots = Math.max(0, MIN_PLAYERS - (teamPlayers.length + 1));

    // Reserve mandatory base prices only for roles not yet filled AND not being filled by currentPlayer
    const needsGameChanger =
        !alreadyHasGameChanger && !isCurrentPlayerCondition(currentPlayer, "GC");
    const needsCaptain =
        !alreadyHasCaptain && !isCurrentPlayerCondition(currentPlayer, "C");
    const needsOwner =
        isOwnerPlaying && !alreadyHasOwner && !isCurrentPlayerCondition(currentPlayer, "O");

    if (needsGameChanger) {
        predictedAmountSpent += GAME_CHANGER_BASE_PRICE;
        remainingSlots--;
    }

    if (needsCaptain) {
        predictedAmountSpent += CAPTAIN_BASE_PRICE;
        remainingSlots--;
    }

    if (needsOwner) {
        predictedAmountSpent += OWNER_BASE_PRICE;
        remainingSlots--;
    }

    if (remainingSlots > 0) {
        predictedAmountSpent += BASE_AMOUNT * remainingSlots;
    }

    const maxBudget =
        Number(team?.Amount_Assigned) > 0 ? Number(team.Amount_Assigned) : MAX_AMOUNT;

    return {
        predictedAmountSpent,
        cantBuyCurrentPlayer: predictedAmountSpent > maxBudget,
    };
};
