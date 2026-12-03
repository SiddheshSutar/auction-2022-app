const express = require('express');
const cors = require('cors');
const { attachBackupRoutes, DEFAULT_BACKUP_FILE } = require('./localBackupHandler');

const app = express();
const port = process.env.PORT || 5000;

app.use(cors({ origin: true }));
app.use(express.json({ limit: '5mb' }));

attachBackupRoutes(app, express, DEFAULT_BACKUP_FILE);

app.get('/', (req, res) => {
  res.json({ success: true, message: 'Auction Local Backup Server is running' });
});

app.listen(port, () => {
  console.log(`Auction backup server listening at http://localhost:${port}`);
});
