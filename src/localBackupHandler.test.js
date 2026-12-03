import fs from "fs";
import os from "os";
import path from "path";
import {
    deleteBackupFile,
    readBackupFile,
    writeBackupFileAtomic,
} from "../Node/localBackupHandler";

describe("Node/localBackupHandler disk JSON persistence", () => {
    let tempFilePath;

    beforeEach(() => {
        tempFilePath = path.join(
            os.tmpdir(),
            `auction-backup-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`
        );
    });

    afterEach(() => {
        deleteBackupFile(tempFilePath);
    });

    test("returns exists=false when backup file is absent", () => {
        expect(readBackupFile(tempFilePath)).toEqual({ exists: false, data: null });
    });

    test("atomically writes JSON snapshot with savedAt timestamp and reads it back", () => {
        const snapshot = {
            soldPlayers: [{ _id: "0", Name: "Akhil Palkar", SoldFor: 250 }],
            initialTeamList: [{ _id: "0", Name: "Shashi Amin", Amount_Used: 250, Players: [] }],
            initialPlayerList: [{ _id: "0", Name: "Akhil Palkar", SoldFor: 250 }],
        };

        const written = writeBackupFileAtomic(snapshot, tempFilePath);
        expect(written.savedAt).toBeTruthy();
        expect(fs.existsSync(tempFilePath)).toBe(true);
        expect(fs.existsSync(`${tempFilePath}.tmp`)).toBe(false);

        const loaded = readBackupFile(tempFilePath);
        expect(loaded.exists).toBe(true);
        expect(loaded.data.soldPlayers).toHaveLength(1);
        expect(loaded.data.soldPlayers[0].SoldFor).toBe(250);
    });

    test("deletes backup file cleanly on reset", () => {
        writeBackupFileAtomic({ soldPlayers: [] }, tempFilePath);
        expect(fs.existsSync(tempFilePath)).toBe(true);

        expect(deleteBackupFile(tempFilePath)).toBe(true);
        expect(fs.existsSync(tempFilePath)).toBe(false);
        expect(readBackupFile(tempFilePath)).toEqual({ exists: false, data: null });
    });

    test("handles corrupted backup file gracefully without throwing", () => {
        fs.writeFileSync(tempFilePath, "{corrupted-json", "utf8");
        const loaded = readBackupFile(tempFilePath);
        expect(loaded.exists).toBe(false);
        expect(loaded.data).toBeNull();
    });
});
