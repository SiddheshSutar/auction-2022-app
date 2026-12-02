const express = require('express');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 5000;

app.use(cors({ origin: 'http://localhost:3000' }));
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ success: true, message: 'Auction Node Server is running' });
});

app.post('/', (req, res) => {
  res.json({ success: true, received: req.body });
});

app.listen(port, () => {
  console.log(`Auction server listening at http://localhost:${port}`);
});
