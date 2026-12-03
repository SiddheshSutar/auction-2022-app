import { createSlice } from "@reduxjs/toolkit";
import {
    API_BASED_APP,
    DEFAULT_BID_PRICE,
    MAX_BID_PRICE,
    getEntityId,
    getTeamEligibilityError,
    isPlayerSold,
    normalizePlayers,
    normalizeTeams,
    parseStringifyArray,
} from "../helpers";

export const LOCAL_STORAGE_KEY = "auctionstate";

export const isValidAuctionSnapshot = (parsed) =>
    Boolean(parsed) &&
    typeof parsed === "object" &&
    Array.isArray(parsed.initialTeamList) &&
    parsed.initialTeamList.length > 0 &&
    Array.isArray(parsed.initialPlayerList) &&
    parsed.initialPlayerList.length > 0;

export const hasValidLocalStorageSnapshot = () => {
    try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (!raw) return false;
        return isValidAuctionSnapshot(JSON.parse(raw));
    } catch {
        return false;
    }
};

export const buildLocalStorageSnapshot = (state) =>
    parseStringifyArray({
        currentPlayer: state.currentPlayer,
        initialTeamList: state.initialTeamList,
        initialPlayerList: state.initialPlayerList,
        allPlayers: state.allPlayers,
        currentBidPrice: state.currentBidPrice,
        previousBidPrice: state.previousBidPrice,
        playerIndexFromJson: state.playerIndexFromJson,
        shouldStartForPending: state.shouldStartForPending,
        roundCompleted: state.roundCompleted,
        isPendingRound: state.isPendingRound,
        roundNumber: state.roundNumber,
        lastPlayerBought: state.lastPlayerBought,
        soldPlayers: state.soldPlayers,
        playersGenerated: state.playersGenerated,
        pendingPlayers: state.pendingPlayers,
        disableNext: state.disableNext,
        storedMatches: state.storedMatches,
    });

export const saveAuctionSnapshot = (state) => {
    if (
        !state ||
        (state.initialTeamList.length === 0 &&
            state.initialPlayerList.length === 0 &&
            state.allPlayers.length === 0)
    ) {
        return;
    }
    const snapshot = buildLocalStorageSnapshot(state);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
};

export const initialState = {
    currentPlayer: null,
    initialTeamList: [],
    initialPlayerList: [],
    allPlayers: [],

    currentBidPrice: DEFAULT_BID_PRICE,
    previousBidPrice: DEFAULT_BID_PRICE,
    playerIndexFromJson: -1,
    shouldStartForPending: false,
    roundCompleted: false,
    isPendingRound: false,
    roundNumber: 1,
    lastPlayerBought: null,
    soldPlayers: [],
    playersGenerated: [],
    pendingPlayers: [],
    disableNext: false,
    doneFetchingFromLocal: false,
    storedMatches: [],
    isApiMode: false,
    isInitialized: false,
    statusMessage: null,
};

const dedupeById = (list = []) => {
    const seen = new Set();
    const result = [];
    for (const item of list) {
        const id = getEntityId(item);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        result.push(item);
    }
    return result;
};

const updatePlayerFieldsInList = (list, playerId, patch) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
        if (getEntityId(list[i]) === playerId) {
            list[i] = { ...list[i], ...patch };
        }
    }
};

const hasRemainingCandidatesInRound = (state) => {
    const list = state.initialPlayerList || [];
    return list.some((candidate) => {
        if (isPlayerSold(candidate, state.soldPlayers, state.initialTeamList)) {
            return false;
        }
        if (!state.isPendingRound && candidate.pending) {
            return false;
        }
        return true;
    });
};

const advanceToNextUnsoldPlayer = (state, startIndex) => {
    const list = state.initialPlayerList || [];
    let nextIdx = -1;

    const isEligible = (candidate) => {
        if (isPlayerSold(candidate, state.soldPlayers, state.initialTeamList)) {
            return false;
        }
        if (!state.isPendingRound && candidate.pending) {
            return false;
        }
        return true;
    };

    for (let i = Math.max(0, startIndex); i < list.length; i++) {
        if (isEligible(list[i])) {
            nextIdx = i;
            break;
        }
    }

    // In normal mode, if search-selected player was near the end, wrap around to find remaining unsold non-pending players
    if (nextIdx === -1 && !state.isPendingRound) {
        for (let i = 0; i < Math.min(Math.max(0, startIndex), list.length); i++) {
            if (isEligible(list[i])) {
                nextIdx = i;
                break;
            }
        }
    }

    state.currentBidPrice = DEFAULT_BID_PRICE;
    state.previousBidPrice = 0;

    if (nextIdx !== -1) {
        const nextPlayer = list[nextIdx];
        state.playerIndexFromJson = nextIdx;
        state.currentPlayer = { ...nextPlayer };

        const nextId = getEntityId(nextPlayer);
        if (!state.playersGenerated.some((p) => getEntityId(p) === nextId)) {
            state.playersGenerated.push({ ...nextPlayer });
        }

        state.roundCompleted = false;
        state.disableNext = false;
        state.shouldStartForPending = false;
    } else {
        state.playerIndexFromJson = list.length;
        state.currentPlayer = null;
        state.roundCompleted = true;
        state.disableNext = true;
        state.shouldStartForPending = state.pendingPlayers.length > 0;
    }
};

const rebuildSoldPlayers = (players = [], teams = []) => {
    const sold = [];
    const seen = new Set();

    for (const team of teams) {
        for (const p of team.Players || []) {
            const id = getEntityId(p);
            if (id && !seen.has(id)) {
                seen.add(id);
                sold.push(p);
            }
        }
    }

    for (const p of players) {
        const id = getEntityId(p);
        if (id && Number(p.SoldFor) > 0 && !seen.has(id)) {
            seen.add(id);
            sold.push(p);
        }
    }

    return sold;
};

export const storeSlice = createSlice({
    name: "storeSlice",
    initialState,
    reducers: {
        setReduxState: (state, action) => {
            if (action.payload?.key && action.payload.key in state) {
                state[action.payload.key] = action.payload.data;
            }
        },
        clearStatusMessage: (state) => {
            state.statusMessage = null;
        },
        setStatusMessage: (state, action) => {
            state.statusMessage = action.payload;
        },
        initializeAuctionData: (state, action) => {
            const {
                teams = [],
                players = [],
                isApiMode = false,
                statusMessage = null,
            } = action.payload || {};

            const normalizedTeams = normalizeTeams(teams);
            const normalizedPlayers = normalizePlayers(players);

            const soldPriceByPlayerId = new Map();
            for (const team of normalizedTeams) {
                for (const p of team.Players) {
                    const id = getEntityId(p);
                    if (id) {
                        soldPriceByPlayerId.set(id, Number(p.SoldFor) || DEFAULT_BID_PRICE);
                    }
                }
            }

            const reconciledPlayers = normalizedPlayers.map((p) => {
                const id = getEntityId(p);
                if (soldPriceByPlayerId.has(id)) {
                    return {
                        ...p,
                        SoldFor:
                            Number(p.SoldFor) > 0
                                ? Number(p.SoldFor)
                                : soldPriceByPlayerId.get(id),
                        pending: false,
                    };
                }
                return p;
            });

            const soldPlayers = rebuildSoldPlayers(reconciledPlayers, normalizedTeams);
            const pendingPlayers = dedupeById(
                reconciledPlayers.filter(
                    (p) => p.pending && !isPlayerSold(p, soldPlayers, normalizedTeams)
                )
            );

            state.initialTeamList = normalizedTeams;
            state.initialPlayerList = reconciledPlayers;
            state.allPlayers = reconciledPlayers;
            state.soldPlayers = soldPlayers;
            state.pendingPlayers = pendingPlayers;
            state.isApiMode = Boolean(isApiMode);
            state.isPendingRound = false;
            state.roundNumber = 1;
            state.lastPlayerBought = null;
            state.currentBidPrice = DEFAULT_BID_PRICE;
            state.previousBidPrice = DEFAULT_BID_PRICE;
            state.isInitialized = true;
            state.statusMessage = statusMessage;

            // Do NOT auto-populate first player on load; let the user search & pick a player
            state.currentPlayer = null;
            state.playerIndexFromJson = -1;
            state.playersGenerated = [];

            const hasUnsoldNonPending = reconciledPlayers.some(
                (p) => !isPlayerSold(p, soldPlayers, normalizedTeams) && !p.pending
            );

            state.roundCompleted = !hasUnsoldNonPending;
            state.disableNext = !hasUnsoldNonPending;
            state.shouldStartForPending = pendingPlayers.length > 0;
        },
        selectPlayerForAuction: (state, action) => {
            const playerId = String(action.payload ?? "");
            if (!playerId) return;

            const sourceList =
                state.allPlayers.length > 0 ? state.allPlayers : state.initialPlayerList;
            const foundPlayer = sourceList.find((p) => getEntityId(p) === playerId);

            if (!foundPlayer) {
                state.statusMessage = {
                    type: "warning",
                    text: "Selected player was not found.",
                };
                return;
            }

            if (isPlayerSold(foundPlayer, state.soldPlayers, state.initialTeamList)) {
                state.statusMessage = {
                    type: "warning",
                    text: `${foundPlayer.Name} has already been sold.`,
                };
                return;
            }

            const idxInRound = state.initialPlayerList.findIndex(
                (p) => getEntityId(p) === playerId
            );
            if (idxInRound !== -1) {
                state.playerIndexFromJson = idxInRound;
            }

            state.currentPlayer = { ...foundPlayer };
            if (!state.playersGenerated.some((p) => getEntityId(p) === playerId)) {
                state.playersGenerated.push({ ...foundPlayer });
            }

            state.currentBidPrice = DEFAULT_BID_PRICE;
            state.previousBidPrice = 0;
            state.roundCompleted = false;
            state.disableNext = false;
            state.statusMessage = null;
        },
        syncFromApi: (state, action) => {
            const { teams, players } = action.payload || {};

            if (Array.isArray(teams) && teams.length > 0) {
                state.initialTeamList = normalizeTeams(teams);
            }

            if (Array.isArray(players) && players.length > 0) {
                const normalizedPlayers = normalizePlayers(players);
                state.allPlayers = normalizedPlayers;

                const byId = new Map(normalizedPlayers.map((p) => [getEntityId(p), p]));

                if (!state.isPendingRound) {
                    state.initialPlayerList = normalizedPlayers;
                } else {
                    state.initialPlayerList = state.initialPlayerList.map((p) => {
                        const updated = byId.get(getEntityId(p));
                        return updated
                            ? { ...p, SoldFor: updated.SoldFor, pending: updated.pending }
                            : p;
                    });
                }
            }

            state.soldPlayers = rebuildSoldPlayers(state.allPlayers, state.initialTeamList);
            state.pendingPlayers = state.pendingPlayers.filter(
                (p) => !isPlayerSold(p, state.soldPlayers, state.initialTeamList)
            );
            if (!state.currentPlayer) {
                state.shouldStartForPending = state.pendingPlayers.length > 0;
            }
        },
        setCurrentBidPrice: (state, action) => {
            const numericValue = Number(action.payload);
            if (!Number.isFinite(numericValue)) return;

            const clamped = Math.min(MAX_BID_PRICE, Math.max(0, Math.round(numericValue)));
            if (clamped !== state.currentBidPrice) {
                state.previousBidPrice = state.currentBidPrice;
                state.currentBidPrice = clamped;
            }
        },
        assignteamToPlayer: (state, action) => {
            const { teamId, teamClicked, currentPlayer, bidPrice } = action.payload || {};
            const targetPlayer = currentPlayer || state.currentPlayer;
            if (!targetPlayer) return;

            const playerId = getEntityId(targetPlayer);
            const targetTeamId =
                teamId !== undefined && teamId !== null ? String(teamId) : "";

            const team = state.initialTeamList.find(
                (t) =>
                    (targetTeamId && getEntityId(t) === targetTeamId) ||
                    (teamClicked && t.Name === teamClicked)
            );

            const playerObj =
                state.allPlayers.find((p) => getEntityId(p) === playerId) ||
                state.initialPlayerList.find((p) => getEntityId(p) === playerId) ||
                targetPlayer;

            const price = Math.round(
                Number(bidPrice !== undefined ? bidPrice : state.currentBidPrice)
            );

            const validationError = getTeamEligibilityError({
                team,
                player: playerObj,
                bidPrice: price,
                allTeams: state.initialTeamList,
            });

            if (validationError) {
                state.statusMessage = { type: "danger", text: validationError };
                return;
            }

            const soldPlayer = {
                ...playerObj,
                _id: playerId,
                SoldFor: price,
                pending: false,
            };

            team.Players.push(soldPlayer);
            team.Amount_Used = Math.max(0, Number(team.Amount_Used) || 0) + price;

            if (!state.soldPlayers.some((p) => getEntityId(p) === playerId)) {
                state.soldPlayers.push(soldPlayer);
            }

            state.pendingPlayers = state.pendingPlayers.filter(
                (p) => getEntityId(p) !== playerId
            );

            updatePlayerFieldsInList(state.initialPlayerList, playerId, {
                SoldFor: price,
                pending: false,
            });
            updatePlayerFieldsInList(state.allPlayers, playerId, {
                SoldFor: price,
                pending: false,
            });

            state.lastPlayerBought = {
                ...soldPlayer,
                SoldToTeam: team.TeamName || team.Name,
            };
            state.statusMessage = {
                type: "success",
                text: `Sold ${soldPlayer.Name} to ${team.TeamName || team.Name} for ${price}!`,
            };

            if (state.isPendingRound) {
                const indexedPlayer = state.initialPlayerList[state.playerIndexFromJson];
                const nextStartIndex =
                    indexedPlayer && getEntityId(indexedPlayer) === playerId
                        ? state.playerIndexFromJson + 1
                        : state.playerIndexFromJson;
                advanceToNextUnsoldPlayer(state, nextStartIndex);
            } else {
                // Return to ready-to-search state so the auctioneer picks the next player from autocomplete
                state.currentPlayer = null;
                state.currentBidPrice = DEFAULT_BID_PRICE;
                state.previousBidPrice = 0;

                const hasMore = hasRemainingCandidatesInRound(state);
                state.roundCompleted = !hasMore;
                state.disableNext = !hasMore;
                state.shouldStartForPending = state.pendingPlayers.length > 0;
            }
        },
        handleDirectPlayerAdd: (state, action) => {
            const { selectedTeamId, selectedPlayerId, soldFor } = action.payload || {};
            if (!selectedTeamId || !selectedPlayerId) return;

            const teamIdStr = String(selectedTeamId);
            const playerIdStr = String(selectedPlayerId);
            const soldForInt = Math.round(Number(soldFor));

            const team = state.initialTeamList.find(
                (t) => getEntityId(t) === teamIdStr || t.Name === teamIdStr
            );

            const sourceList =
                state.allPlayers.length > 0 ? state.allPlayers : state.initialPlayerList;
            const playerObj = sourceList.find(
                (p) => getEntityId(p) === playerIdStr || p.Name === playerIdStr
            );

            const validationError = getTeamEligibilityError({
                team,
                player: playerObj,
                bidPrice: soldForInt,
                allTeams: state.initialTeamList,
                ignoreCompositionRules: true,
            });

            if (validationError) {
                state.statusMessage = { type: "danger", text: validationError };
                return;
            }

            const resolvedPlayerId = getEntityId(playerObj);
            const soldPlayer = {
                ...playerObj,
                _id: resolvedPlayerId,
                SoldFor: soldForInt,
                pending: false,
            };

            team.Players.push(soldPlayer);
            team.Amount_Used = Math.max(0, Number(team.Amount_Used) || 0) + soldForInt;

            if (!state.soldPlayers.some((p) => getEntityId(p) === resolvedPlayerId)) {
                state.soldPlayers.push(soldPlayer);
            }

            state.pendingPlayers = state.pendingPlayers.filter(
                (p) => getEntityId(p) !== resolvedPlayerId
            );

            updatePlayerFieldsInList(state.initialPlayerList, resolvedPlayerId, {
                SoldFor: soldForInt,
                pending: false,
            });
            updatePlayerFieldsInList(state.allPlayers, resolvedPlayerId, {
                SoldFor: soldForInt,
                pending: false,
            });

            state.statusMessage = {
                type: "success",
                text: `Assigned ${soldPlayer.Name} to ${team.TeamName || team.Name} for ${soldForInt}.`,
            };

            if (state.currentPlayer && getEntityId(state.currentPlayer) === resolvedPlayerId) {
                if (state.isPendingRound) {
                    const indexedPlayer = state.initialPlayerList[state.playerIndexFromJson];
                    const nextStartIndex =
                        indexedPlayer && getEntityId(indexedPlayer) === resolvedPlayerId
                            ? state.playerIndexFromJson + 1
                            : state.playerIndexFromJson;
                    advanceToNextUnsoldPlayer(state, nextStartIndex);
                } else {
                    state.currentPlayer = null;
                    state.currentBidPrice = DEFAULT_BID_PRICE;
                    state.previousBidPrice = 0;
                    const hasMore = hasRemainingCandidatesInRound(state);
                    state.roundCompleted = !hasMore;
                    state.disableNext = !hasMore;
                    state.shouldStartForPending = state.pendingPlayers.length > 0;
                }
            } else if (!state.currentPlayer) {
                const hasMore = hasRemainingCandidatesInRound(state);
                state.roundCompleted = !hasMore;
                state.disableNext = !hasMore;
                state.shouldStartForPending = state.pendingPlayers.length > 0;
            }
        },
        nextPlayerAction: (state) => {
            // If no player is currently displayed, load the next unsold player in order
            if (!state.currentPlayer) {
                advanceToNextUnsoldPlayer(state, state.playerIndexFromJson + 1);
                return;
            }

            const curId = getEntityId(state.currentPlayer);
            const alreadySold = isPlayerSold(
                state.currentPlayer,
                state.soldPlayers,
                state.initialTeamList
            );

            if (!alreadySold && curId) {
                if (!state.pendingPlayers.some((p) => getEntityId(p) === curId)) {
                    state.pendingPlayers.push({
                        ...state.currentPlayer,
                        _id: curId,
                        SoldFor: 0,
                        pending: true,
                    });
                }

                updatePlayerFieldsInList(state.initialPlayerList, curId, { pending: true });
                updatePlayerFieldsInList(state.allPlayers, curId, { pending: true });
            }

            const indexedPlayer = state.initialPlayerList[state.playerIndexFromJson];
            const nextStartIndex =
                indexedPlayer && getEntityId(indexedPlayer) === curId
                    ? state.playerIndexFromJson + 1
                    : state.playerIndexFromJson;

            advanceToNextUnsoldPlayer(state, nextStartIndex);
        },
        addToPending: (state, action) => {
            const player = action.payload;
            if (!player) return;

            const playerId = getEntityId(player);
            if (!playerId) return;

            if (isPlayerSold(player, state.soldPlayers, state.initialTeamList)) return;

            if (!state.pendingPlayers.some((p) => getEntityId(p) === playerId)) {
                state.pendingPlayers.push({
                    ...player,
                    _id: playerId,
                    SoldFor: 0,
                    pending: true,
                });
            }
        },
        storeMatches: (state, action) => {
            state.storedMatches = Array.isArray(action.payload) ? action.payload : [];
        },
        deletePlayer: (state, action) => {
            const { team, player } = action.payload || {};
            if (!team || !player) return;

            const teamId = getEntityId(team);
            const playerId = getEntityId(player);
            if (!teamId || !playerId) return;

            let refundedPlayer = player;

            state.initialTeamList = state.initialTeamList.map((teamObj) => {
                if (getEntityId(teamObj) === teamId) {
                    const existing = teamObj.Players.find(
                        (item) => getEntityId(item) === playerId
                    );
                    if (existing) {
                        refundedPlayer = existing;
                    }
                    const refundAmount = Number(
                        existing?.SoldFor ?? player.SoldFor ?? DEFAULT_BID_PRICE
                    );
                    return {
                        ...teamObj,
                        Amount_Used: Math.max(
                            0,
                            (Number(teamObj.Amount_Used) || 0) -
                                (Number.isFinite(refundAmount) ? refundAmount : 0)
                        ),
                        Players: teamObj.Players.filter(
                            (item) => getEntityId(item) !== playerId
                        ),
                    };
                }
                return teamObj;
            });

            state.soldPlayers = state.soldPlayers.filter(
                (p) => getEntityId(p) !== playerId
            );
            state.pendingPlayers = state.pendingPlayers.filter(
                (p) => getEntityId(p) !== playerId
            );
            state.playersGenerated = state.playersGenerated.filter(
                (p) => getEntityId(p) !== playerId
            );

            updatePlayerFieldsInList(state.initialPlayerList, playerId, {
                SoldFor: 0,
                pending: false,
            });
            updatePlayerFieldsInList(state.allPlayers, playerId, {
                SoldFor: 0,
                pending: false,
            });

            if (state.lastPlayerBought && getEntityId(state.lastPlayerBought) === playerId) {
                state.lastPlayerBought = null;
            }

            if (state.currentPlayer) {
                const prevCurId = getEntityId(state.currentPlayer);
                const indexedPlayer = state.initialPlayerList[state.playerIndexFromJson];
                const isPrevCurAtQueueHead =
                    indexedPlayer && getEntityId(indexedPlayer) === prevCurId;

                if (
                    prevCurId &&
                    prevCurId !== playerId &&
                    !isPrevCurAtQueueHead &&
                    !isPlayerSold(state.currentPlayer, state.soldPlayers, state.initialTeamList) &&
                    !state.pendingPlayers.some((p) => getEntityId(p) === prevCurId)
                ) {
                    state.pendingPlayers.push({
                        ...state.currentPlayer,
                        SoldFor: 0,
                        pending: true,
                    });
                }
            }

            state.currentPlayer = {
                ...refundedPlayer,
                _id: playerId,
                SoldFor: 0,
                pending: false,
            };
            state.currentBidPrice = DEFAULT_BID_PRICE;
            state.previousBidPrice = 0;
            state.roundCompleted = false;
            state.disableNext = false;
            state.shouldStartForPending = false;
            state.statusMessage = null;
        },
        handlePendingList: (state, action) => {
            const sourcePending =
                Array.isArray(action.payload) && action.payload.length > 0
                    ? normalizePlayers(action.payload)
                    : state.pendingPlayers;

            const unsoldPending = dedupeById(
                sourcePending.filter(
                    (p) => !isPlayerSold(p, state.soldPlayers, state.initialTeamList)
                )
            ).map((p) => ({
                ...p,
                SoldFor: 0,
                pending: false,
            }));

            if (unsoldPending.length === 0) {
                state.pendingPlayers = [];
                state.shouldStartForPending = false;
                state.roundCompleted = true;
                state.currentPlayer = null;
                state.disableNext = true;
                state.statusMessage = {
                    type: "info",
                    text: "No pending players remaining to auction.",
                };
                return;
            }

            state.initialPlayerList = unsoldPending;
            state.currentPlayer = { ...unsoldPending[0] };
            state.playersGenerated = [{ ...unsoldPending[0] }];
            state.playerIndexFromJson = 0;
            state.pendingPlayers = [];
            state.isPendingRound = true;
            state.roundNumber = (state.roundNumber || 1) + 1;
            state.lastPlayerBought = null;
            state.currentBidPrice = DEFAULT_BID_PRICE;
            state.previousBidPrice = 0;
            state.shouldStartForPending = false;
            state.roundCompleted = false;
            state.disableNext = false;
            state.statusMessage = null;
        },
        setLocalStorage: (state) => {
            if (API_BASED_APP || state.isApiMode) {
                return;
            }
            try {
                saveAuctionSnapshot(state);
            } catch (e) {
                console.error("Error in setLocalStorage:", e);
                state.statusMessage = {
                    type: "warning",
                    text: `Could not save auction history locally: ${e?.message || "Storage error"}`,
                };
            }
        },
        getLocalStorage: (state, action) => {
            const silent = Boolean(action?.payload?.silent);
            try {
                const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
                if (!raw) {
                    if (!silent) {
                        state.statusMessage = {
                            type: "warning",
                            text: "No saved auction history found in local storage.",
                        };
                    }
                    state.doneFetchingFromLocal = true;
                    return;
                }

                const newState = JSON.parse(raw);
                if (!newState || typeof newState !== "object") {
                    state.statusMessage = {
                        type: "danger",
                        text: "Saved auction history is corrupted.",
                    };
                    state.doneFetchingFromLocal = true;
                    return;
                }

                const restoredTeams = normalizeTeams(newState.initialTeamList || []);
                const restoredPlayers = normalizePlayers(newState.initialPlayerList || []);
                const restoredAllPlayers =
                    Array.isArray(newState.allPlayers) && newState.allPlayers.length > 0
                        ? normalizePlayers(newState.allPlayers)
                        : restoredPlayers;
                const restoredSoldPlayers = rebuildSoldPlayers(
                    restoredAllPlayers,
                    restoredTeams
                );
                const restoredPending = dedupeById(
                    normalizePlayers(newState.pendingPlayers || []).filter(
                        (p) => !isPlayerSold(p, restoredSoldPlayers, restoredTeams)
                    )
                );

                state.initialTeamList = restoredTeams;
                state.initialPlayerList = restoredPlayers;
                state.allPlayers = restoredAllPlayers;
                state.soldPlayers = restoredSoldPlayers;
                state.pendingPlayers = restoredPending;
                state.playersGenerated = normalizePlayers(newState.playersGenerated || []);
                state.currentPlayer = newState.currentPlayer
                    ? normalizePlayers([newState.currentPlayer])[0] || null
                    : null;
                state.currentBidPrice =
                    Number.isFinite(Number(newState.currentBidPrice)) &&
                    Number(newState.currentBidPrice) >= 0
                        ? Math.min(MAX_BID_PRICE, Number(newState.currentBidPrice))
                        : DEFAULT_BID_PRICE;
                state.previousBidPrice =
                    Number.isFinite(Number(newState.previousBidPrice)) &&
                    Number(newState.previousBidPrice) >= 0
                        ? Math.min(MAX_BID_PRICE, Number(newState.previousBidPrice))
                        : 0;
                state.playerIndexFromJson =
                    Number.isInteger(newState.playerIndexFromJson) &&
                    newState.playerIndexFromJson >= -1
                        ? newState.playerIndexFromJson
                        : -1;
                state.isPendingRound = Boolean(newState.isPendingRound);
                state.roundNumber = Number(newState.roundNumber) || 1;
                state.lastPlayerBought = newState.lastPlayerBought || null;
                state.roundCompleted =
                    typeof newState.roundCompleted === "boolean"
                        ? newState.roundCompleted
                        : !hasRemainingCandidatesInRound(state);
                state.disableNext =
                    typeof newState.disableNext === "boolean"
                        ? newState.disableNext
                        : state.roundCompleted;
                state.shouldStartForPending =
                    typeof newState.shouldStartForPending === "boolean"
                        ? newState.shouldStartForPending
                        : restoredPending.length > 0;
                state.storedMatches = Array.isArray(newState.storedMatches)
                    ? newState.storedMatches
                    : [];
                state.isApiMode = false;
                state.isInitialized = true;
                state.doneFetchingFromLocal = true;
                if (!silent) {
                    state.statusMessage = {
                        type: "success",
                        text: "Restored auction state from local history.",
                    };
                } else if (
                    restoredSoldPlayers.length > 0 ||
                    restoredPending.length > 0 ||
                    state.currentPlayer
                ) {
                    state.statusMessage = {
                        type: "info",
                        text: `Resumed saved auction (${restoredSoldPlayers.length} sold, ${restoredPending.length} pending).`,
                    };
                }
            } catch (e) {
                console.error("Error in getLocalStorage:", e);
                state.statusMessage = {
                    type: "danger",
                    text: `Error restoring local history: ${e?.message || "Invalid data"}`,
                };
                state.doneFetchingFromLocal = true;
            }
        },
        restoreFromSnapshot: (state, action) => {
            const { snapshot, source = "local backup file", silent = false } = action.payload || {};
            if (!isValidAuctionSnapshot(snapshot)) {
                return;
            }

            const restoredTeams = normalizeTeams(snapshot.initialTeamList || []);
            const restoredPlayers = normalizePlayers(snapshot.initialPlayerList || []);
            const restoredAllPlayers =
                Array.isArray(snapshot.allPlayers) && snapshot.allPlayers.length > 0
                    ? normalizePlayers(snapshot.allPlayers)
                    : restoredPlayers;
            const restoredSoldPlayers = rebuildSoldPlayers(
                restoredAllPlayers,
                restoredTeams
            );
            const restoredPending = dedupeById(
                normalizePlayers(snapshot.pendingPlayers || []).filter(
                    (p) => !isPlayerSold(p, restoredSoldPlayers, restoredTeams)
                )
            );

            state.initialTeamList = restoredTeams;
            state.initialPlayerList = restoredPlayers;
            state.allPlayers = restoredAllPlayers;
            state.soldPlayers = restoredSoldPlayers;
            state.pendingPlayers = restoredPending;
            state.playersGenerated = normalizePlayers(snapshot.playersGenerated || []);
            state.currentPlayer = snapshot.currentPlayer
                ? normalizePlayers([snapshot.currentPlayer])[0] || null
                : null;
            state.currentBidPrice =
                Number.isFinite(Number(snapshot.currentBidPrice)) &&
                Number(snapshot.currentBidPrice) >= 0
                    ? Math.min(MAX_BID_PRICE, Number(snapshot.currentBidPrice))
                    : DEFAULT_BID_PRICE;
            state.previousBidPrice =
                Number.isFinite(Number(snapshot.previousBidPrice)) &&
                Number(snapshot.previousBidPrice) >= 0
                    ? Math.min(MAX_BID_PRICE, Number(snapshot.previousBidPrice))
                    : 0;
            state.playerIndexFromJson =
                Number.isInteger(snapshot.playerIndexFromJson) &&
                snapshot.playerIndexFromJson >= -1
                    ? snapshot.playerIndexFromJson
                    : -1;
            state.isPendingRound = Boolean(snapshot.isPendingRound);
            state.roundNumber = Number(snapshot.roundNumber) || 1;
            state.lastPlayerBought = snapshot.lastPlayerBought || null;
            state.roundCompleted =
                typeof snapshot.roundCompleted === "boolean"
                    ? snapshot.roundCompleted
                    : !hasRemainingCandidatesInRound(state);
            state.disableNext =
                typeof snapshot.disableNext === "boolean"
                    ? snapshot.disableNext
                    : state.roundCompleted;
            state.shouldStartForPending =
                typeof snapshot.shouldStartForPending === "boolean"
                    ? snapshot.shouldStartForPending
                    : restoredPending.length > 0;
            state.storedMatches = Array.isArray(snapshot.storedMatches)
                ? snapshot.storedMatches
                : [];
            state.isApiMode = false;
            state.isInitialized = true;
            state.doneFetchingFromLocal = true;

            try {
                saveAuctionSnapshot(state);
            } catch (e) {
                console.error("Failed to re-sync localStorage after fallback restore:", e);
            }

            if (!silent) {
                state.statusMessage = {
                    type: "info",
                    text: `Restored auction from ${source} (${restoredSoldPlayers.length} sold, ${restoredPending.length} pending).`,
                };
            }
        },
        resetAuction: (state, action) => {
            if (!API_BASED_APP) {
                try {
                    localStorage.removeItem(LOCAL_STORAGE_KEY);
                } catch (e) {
                    console.error("Error clearing localStorage on reset:", e);
                }
            }
            const { teams = [], players = [], isApiMode = false } = action.payload || {};
            const normalizedTeams = normalizeTeams(teams);
            const normalizedPlayers = normalizePlayers(players);

            state.initialTeamList = normalizedTeams;
            state.initialPlayerList = normalizedPlayers;
            state.allPlayers = normalizedPlayers;
            state.soldPlayers = [];
            state.pendingPlayers = [];
            state.playersGenerated = [];
            state.currentPlayer = null;
            state.lastPlayerBought = null;
            state.currentBidPrice = DEFAULT_BID_PRICE;
            state.previousBidPrice = DEFAULT_BID_PRICE;
            state.playerIndexFromJson = -1;
            state.roundNumber = 1;
            state.isPendingRound = false;
            state.roundCompleted = normalizedPlayers.length === 0;
            state.disableNext = normalizedPlayers.length === 0;
            state.shouldStartForPending = false;
            state.storedMatches = [];
            state.isApiMode = Boolean(isApiMode);
            state.isInitialized = true;
            state.statusMessage = {
                type: "info",
                text: "Auction reset to initial team and player lists.",
            };
        },
        setfetcherFlag: (state, action) => {
            state.doneFetchingFromLocal = Boolean(action.payload);
        },
    },
});

export const {
    setReduxState,
    clearStatusMessage,
    setStatusMessage,
    initializeAuctionData,
    selectPlayerForAuction,
    syncFromApi,
    assignteamToPlayer,
    setCurrentBidPrice,
    nextPlayerAction,
    handlePendingList,
    addToPending,
    getLocalStorage,
    setLocalStorage,
    setfetcherFlag,
    handleDirectPlayerAdd,
    deletePlayer,
    storeMatches,
    restoreFromSnapshot,
    resetAuction,
} = storeSlice.actions;

export default storeSlice.reducer;
