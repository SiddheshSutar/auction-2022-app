import { useEffect, useRef } from "react";
import { useDispatch } from "react-redux";
import {
    getLocalBackupFile,
    getPlayers,
    getTeams,
    setPlayer,
    setTeam,
} from "../services";
import teams from "../externalLists/ListOfTeams";
import players_array from "../externalLists/ListOfPlayersLatest";
import { API_BASED_APP, removeIdKeyFromArry } from "../helpers";
import { cloneDeep } from "lodash";
import {
    getLocalStorage,
    hasValidLocalStorageSnapshot,
    initializeAuctionData,
    isValidAuctionSnapshot,
    restoreFromSnapshot,
} from "../redux/storeSlice";

const ApiCalls = () => {
    const dispatch = useDispatch();
    const hasInitializedRef = useRef(false);

    useEffect(() => {
        if (hasInitializedRef.current) return;
        hasInitializedRef.current = true;

        let isMounted = true;

        const loadJsonIntoDb = async () => {
            if (!API_BASED_APP) {
                if (!isMounted) return;

                // Level 1: browser localStorage
                if (hasValidLocalStorageSnapshot()) {
                    dispatch(getLocalStorage({ silent: true }));
                    return;
                }

                // Level 2 fallback: local JSON backup file on disk
                const backupResp = await getLocalBackupFile();
                if (!isMounted) return;

                if (backupResp?.success && isValidAuctionSnapshot(backupResp.data)) {
                    dispatch(
                        restoreFromSnapshot({
                            snapshot: backupResp.data,
                            source: "local JSON backup file",
                        })
                    );
                    return;
                }

                // Fresh start from static lists
                dispatch(
                    initializeAuctionData({
                        teams: cloneDeep(teams),
                        players: cloneDeep(players_array),
                        isApiMode: false,
                    })
                );
                return;
            }

            // Seed local JSON into backend DB if backend is reachable
            const setPlayerResp = await setPlayer({
                data: removeIdKeyFromArry(cloneDeep(players_array)),
            });

            const setTeamResp = await setTeam({
                data: removeIdKeyFromArry(cloneDeep(teams)),
            });

            const [teamsResp, playersResp] = await Promise.all([
                getTeams(),
                getPlayers(),
            ]);

            if (!isMounted) return;

            const hasValidTeams =
                teamsResp?.success &&
                Array.isArray(teamsResp.data) &&
                teamsResp.data.length > 0;
            const hasValidPlayers =
                playersResp?.success &&
                Array.isArray(playersResp.data) &&
                playersResp.data.length > 0;

            if (hasValidTeams && hasValidPlayers) {
                let statusMessage = null;
                if (!setPlayerResp?.success || !setTeamResp?.success) {
                    console.warn("Initial DB seeding returned an error:", {
                        setPlayerError: setPlayerResp?.error,
                        setTeamError: setTeamResp?.error,
                    });
                }
                if (playersResp.data.length < players_array.length) {
                    console.warn(
                        `Backend returned ${playersResp.data.length} players, while local ListOfPlayersLatest has ${players_array.length} players.`
                    );
                    statusMessage = {
                        type: "warning",
                        text: `Loaded ${playersResp.data.length} of ${players_array.length} players from backend DB. If records are missing, check backend /add-player logs.`,
                    };
                }
                dispatch(
                    initializeAuctionData({
                        teams: teamsResp.data,
                        players: playersResp.data,
                        isApiMode: true,
                        statusMessage,
                    })
                );
            } else {
                console.warn(
                    "Backend sync unavailable; initializing in-memory fallback without touching local storage."
                );
                dispatch(
                    initializeAuctionData({
                        teams: cloneDeep(teams),
                        players: cloneDeep(players_array),
                        isApiMode: false,
                        statusMessage: {
                            type: "warning",
                            text: "Backend API unavailable — loaded default lists (local backup untouched).",
                        },
                    })
                );
            }
        };

        loadJsonIntoDb();

        return () => {
            isMounted = false;
        };
    }, [dispatch]);

    return null;
};

export default ApiCalls;
