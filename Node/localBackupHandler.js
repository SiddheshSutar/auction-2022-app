const fs = require('fs');
const path = require('path');

const DEFAULT_BACKUP_FILE = path.resolve(__dirname, '..', 'auction-backup.json');

const readBackupFile = (filePath = DEFAULT_BACKUP_FILE) => {
  try {
    if (!fs.existsSync(filePath)) {
      return { exists: false, data: null };
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw || !raw.trim()) {
      return { exists: false, data: null };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { exists: false, data: null };
    }
    return { exists: true, data: parsed };
  } catch (error) {
    console.error('Error reading local auction backup file:', error);
    return { exists: false, data: null, error: error.message };
  }
};

const writeBackupFileAtomic = (data, filePath = DEFAULT_BACKUP_FILE) => {
  const payload = {
    ...data,
    savedAt: new Date().toISOString(),
  };
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
  return payload;
};

const deleteBackupFile = (filePath = DEFAULT_BACKUP_FILE) => {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    const tmpPath = `${filePath}.tmp`;
    if (fs.existsSync(tmpPath)) {
      fs.unlinkSync(tmpPath);
    }
    return true;
  } catch (error) {
    console.error('Error deleting local auction backup file:', error);
    return false;
  }
};

const attachBackupRoutes = (app, express, filePath = DEFAULT_BACKUP_FILE) => {
  const jsonParser = express.json({ limit: '5mb' });

  app.get('/api/local-backup', (req, res) => {
    const result = readBackupFile(filePath);
    if (!result.exists) {
      return res.json({ success: false, data: null });
    }
    return res.json({ success: true, data: result.data });
  });

  app.post('/api/local-backup', jsonParser, (req, res) => {
    try {
      const snapshot = req.body;
      if (!snapshot || typeof snapshot !== 'object') {
        return res.status(400).json({ success: false, error: 'Invalid backup payload' });
      }
      const written = writeBackupFileAtomic(snapshot, filePath);
      return res.json({ success: true, savedAt: written.savedAt });
    } catch (error) {
      console.error('Error writing local auction backup file:', error);
      return res.status(500).json({ success: false, error: error.message });
    }
  });

  app.delete('/api/local-backup', (req, res) => {
    const deleted = deleteBackupFile(filePath);
    return res.json({ success: deleted });
  });
};

module.exports = {
  DEFAULT_BACKUP_FILE,
  readBackupFile,
  writeBackupFileAtomic,
  deleteBackupFile,
  attachBackupRoutes,
};
