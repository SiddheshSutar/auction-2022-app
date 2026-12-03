import axios from "axios";
import { BACKUP_SERVER_URL, BASE_URL } from "./helpers";

const apiClient = axios.create({
    baseURL: BASE_URL,
    timeout: 15000,
});

const backupClient = axios.create({
    timeout: 4000,
});

const safeGet = async (url, config = {}) => {
    try {
        const response = await apiClient.get(url, config);
        const body = response?.data;
        if (body && typeof body === "object" && "success" in body) {
            return body;
        }
        return { success: true, data: body };
    } catch (error) {
        return {
            success: false,
            data: null,
            error: error?.message || "Network request failed",
        };
    }
};

const safePost = async (url, payload, config = {}) => {
    try {
        const response = await apiClient.post(url, payload, config);
        return {
            success: true,
            data: response?.data,
        };
    } catch (error) {
        return {
            success: false,
            data: null,
            error: error?.message || "Network request failed",
        };
    }
};

const backupEndpoints = () => [
    "/api/local-backup",
    `${BACKUP_SERVER_URL}api/local-backup`,
];

export const getLocalBackupFile = async () => {
    for (const url of backupEndpoints()) {
        try {
            const response = await backupClient.get(url);
            const body = response?.data;
            if (body && typeof body === "object" && "success" in body) {
                return body;
            }
        } catch {
            // Try next fallback endpoint
        }
    }
    return { success: false, data: null };
};

export const saveLocalBackupFile = async (snapshot) => {
    for (const url of backupEndpoints()) {
        try {
            const response = await backupClient.post(url, snapshot);
            const body = response?.data;
            if (body && typeof body === "object" && body.success) {
                return body;
            }
        } catch {
            // Try next fallback endpoint
        }
    }
    return { success: false };
};

export const clearLocalBackupFile = async () => {
    for (const url of backupEndpoints()) {
        try {
            const response = await backupClient.delete(url);
            const body = response?.data;
            if (body && typeof body === "object" && body.success) {
                return body;
            }
        } catch {
            // Try next fallback endpoint
        }
    }
    return { success: false };
};

// Bulk seeding endpoints may insert 50+ documents into MongoDB, so allow a longer timeout
export const setPlayer = (payload) => safePost("add-player", payload, { timeout: 60000 });

export const setTeam = (payload) => safePost("add-team", payload, { timeout: 60000 });

export const getPlayers = () => safeGet("get-player-list");

export const getPendingPlayers = () => safeGet("get-player-list?pending=true");

export const getTeams = () => safeGet("get-team-list");

export const updatePlayerList = (payload) => safePost("update-player-list", payload);

export const updateTeamList = (payload) => safePost("update-team-list", payload);
