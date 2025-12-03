const express = require('express');
const { db } = require('../db');
const { assignBasicGpuToUser, getCurrentTimestamp } = require('../utils/helpers');

const router = express.Router();

// GET: Fetch all available GPUs and their stats
router.get('/', (req, res) => {
  const walletAddress = req.query.walletAddress || '';
  if (!walletAddress) {
    res.status(400).json({ error: 'Wallet address is required' });
    return;
  }

  // Assign Basic GPU to the user if not already assigned
  assignBasicGpuToUser(walletAddress, (err) => {
    if (err) {
      res.status(500).json({ error: 'Failed to assign Basic GPU: ' + err.message });
      return;
    }

    // Fetch all GPUs with stats
    db.all(`
      SELECT gpus.*, COUNT(agents.id) as agentCount,
             (SELECT COUNT(*) FROM user_gpus WHERE user_gpus.gpuId = gpus.id AND user_gpus.walletAddress = ?) as isPurchased
      FROM gpus
      LEFT JOIN agents ON agents.gpuId = gpus.id
      GROUP BY gpus.id
    `, [walletAddress], (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    });
  });
});

// GET: Fetch GPUs available to the user for agent creation
router.get('/user-gpus', (req, res) => {
  const walletAddress = req.query.walletAddress || '';
  if (!walletAddress) {
    res.status(400).json({ error: 'Wallet address is required' });
    return;
  }

  // Assign Basic GPU to the user if not already assigned
  assignBasicGpuToUser(walletAddress, (err) => {
    if (err) {
      res.status(500).json({ error: 'Failed to assign Basic GPU: ' + err.message });
      return;
    }

    // Fetch user's GPUs
    db.all(`
      SELECT gpus.*
      FROM gpus
      INNER JOIN user_gpus ON gpus.id = user_gpus.gpuId
      WHERE user_gpus.walletAddress = ?
    `, [walletAddress], (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    });
  });
});

// POST: Purchase a GPU (mock purchase)
router.post('/purchase', (req, res) => {
  const { walletAddress, gpuId } = req.body;
  if (!walletAddress || !gpuId) {
    res.status(400).json({ error: 'Wallet address and GPU ID are required' });
    return;
  }

  // Check if the GPU exists and get its price
  db.get('SELECT price FROM gpus WHERE id = ?', [gpuId], (err, row) => {
    if (err || !row) {
      res.status(404).json({ error: 'GPU not found' });
      return;
    }

    // If price is 0 (e.g., Basic GPU), it should already be assigned, so skip purchase
    if (row.price === 0) {
      res.status(400).json({ error: 'This GPU is free and should already be available' });
      return;
    }

    // Check if the user already owns this GPU
    db.get('SELECT id FROM user_gpus WHERE walletAddress = ? AND gpuId = ?', [walletAddress, gpuId], (err, existing) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (existing) {
        res.status(400).json({ error: 'You already own this GPU' });
        return;
      }

      // Mock purchase: assume payment is successful
      const stmt = db.prepare('INSERT INTO user_gpus (walletAddress, gpuId, purchaseDate) VALUES (?, ?, ?)');
      stmt.run(walletAddress, gpuId, getCurrentTimestamp(), function(err) {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.status(201).json({ message: 'GPU purchased successfully' });
      });
      stmt.finalize();
    });
  });
});

module.exports = router;