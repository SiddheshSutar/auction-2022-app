import { configureStore } from "@reduxjs/toolkit";
import { API_BASED_APP } from "./constants";
import storeReducer, {
    buildLocalStorageSnapshot,
    saveAuctionSnapshot,
} from "./redux/storeSlice";
import { clearLocalBackupFile, saveLocalBackupFile } from "./services";

const PERSISTED_ACTION_TYPES = new Set([
    "storeSlice/selectPlayerForAuction",
    "storeSlice/setCurrentBidPrice",
    "storeSlice/assignteamToPlayer",
    "storeSlice/handleDirectPlayerAdd",
    "storeSlice/nextPlayerAction",
    "storeSlice/handlePendingList",
    "storeSlice/addToPending",
    "storeSlice/deletePlayer",
    "storeSlice/storeMatches",
]);

const FILE_BACKUP_ACTION_TYPES = new Set([
    "storeSlice/assignteamToPlayer",
    "storeSlice/handleDirectPlayerAdd",
    "storeSlice/deletePlayer",
]);

const localStoragePersistenceMiddleware = (storeApi) => (next) => (action) => {
    const result = next(action);
    const type = action?.type;

    // Strictly isolate localStorage & disk JSON backup to API_BASED_APP === false flow
    if (API_BASED_APP) {
        return result;
    }

    if (type && PERSISTED_ACTION_TYPES.has(type)) {
        const currentState = storeApi.getState().store;
        try {
            saveAuctionSnapshot(currentState);
        } catch (e) {
            console.error("Failed to auto-persist auction state:", e);
        }

        // 2nd-level local JSON file fallback in API_BASED_APP=false flow
        if (FILE_BACKUP_ACTION_TYPES.has(type)) {
            const snapshot = buildLocalStorageSnapshot(currentState);
            saveLocalBackupFile(snapshot).catch(() => {});
        }
    }

    if (type === "storeSlice/resetAuction") {
        clearLocalBackupFile().catch(() => {});
    }

    return result;
};

export const createAppStore = () =>
    configureStore({
        reducer: {
            store: storeReducer,
        },
        middleware: (getDefaultMiddleware) =>
            getDefaultMiddleware().concat(localStoragePersistenceMiddleware),
    });

export const store = createAppStore();
