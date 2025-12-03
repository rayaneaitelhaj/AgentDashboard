const express = require('express');
const { db } = require('../db');
const { getCurrentTimestamp } = require('../utils/helpers');

const router = express.Router();

// POST: Start a new conversation
router.post('/', (req, res) => {
  const { agentId, walletAddress } = req.body;
  if (!agentId || !walletAddress) {
    res.status(400).json({ error: 'Agent ID and wallet address are required' });
    return;
  }

  const stmt = db.prepare('INSERT INTO conversations (agentId, walletAddress, startedAt) VALUES (?, ?, ?)');
  stmt.run(agentId, walletAddress, getCurrentTimestamp(), function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    console.log(`Started new conversation with ID ${this.lastID} for agent ${agentId}`);
    res.status(201).json({ conversationId: this.lastID });
  });
  stmt.finalize();
});

// GET: Fetch conversations for an agent
router.get('/', (req, res) => {
  const { agentId, walletAddress } = req.query;
  if (!agentId || !walletAddress) {
    res.status(400).json({ error: 'Agent ID and wallet address are required' });
    return;
  }

  db.all('SELECT * FROM conversations WHERE agentId = ? AND walletAddress = ? ORDER BY startedAt DESC', [agentId, walletAddress], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    console.log(`Fetched ${rows.length} conversations for agent ${agentId}`);
    res.json(rows);
  });
});

// POST: Save a message to a conversation
router.post('/:conversationId/messages', (req, res) => {
  const { conversationId } = req.params;
  const { role, content } = req.body;
  if (!role || !content) {
    res.status(400).json({ error: 'Role and content are required' });
    return;
  }

  const stmt = db.prepare('INSERT INTO messages (conversationId, role, content, timestamp) VALUES (?, ?, ?, ?)');
  stmt.run(conversationId, role, content, getCurrentTimestamp(), function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    console.log(`Saved message to conversation ${conversationId}: Role=${role}, Content=${content.slice(0, 50)}...`);
    res.status(201).json({ messageId: this.lastID });
  });
  stmt.finalize();
});

// GET: Fetch messages for a conversation
router.get('/:conversationId/messages', (req, res) => {
  const { conversationId } = req.params;

  db.all('SELECT * FROM messages WHERE conversationId = ? ORDER BY timestamp ASC', [conversationId], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    console.log(`Fetched ${rows.length} messages for conversation ${conversationId}`);
    res.json(rows);
  });
});

module.exports = router;