const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { db } = require('../db');
const { getCurrentTimestamp } = require('../utils/helpers');

const router = express.Router();

// Configure multer for file uploads (redefine here since it's used in this route)
const uploadDir = path.join(__dirname, '../uploads');
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit per file
});

// GET: Fetch all storages for the connected wallet
router.get('/', (req, res) => {
  const walletAddress = req.query.walletAddress || '';
  if (!walletAddress) {
    res.status(400).json({ error: 'Wallet address is required' });
    return;
  }
  db.all('SELECT * FROM storages WHERE walletAddress = ?', [walletAddress], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// POST: Create a new storage
router.post('/', (req, res) => {
  const { walletAddress, name, description } = req.body;
  if (!walletAddress || !name) {
    res.status(400).json({ error: 'Wallet address and name are required' });
    return;
  }
  const stmt = db.prepare('INSERT INTO storages (walletAddress, name, description, createdAt) VALUES (?, ?, ?, ?)');
  stmt.run(walletAddress, name, description || '', getCurrentTimestamp(), function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.status(201).json({ id: this.lastID });
  });
  stmt.finalize();
});

// GET: Fetch total storage usage for the connected wallet
router.get('/storage-usage', (req, res) => {
  const walletAddress = req.query.walletAddress || '';
  if (!walletAddress) {
    res.status(400).json({ error: 'Wallet address is required' });
    return;
  }
  db.get('SELECT SUM(size) as totalSize FROM files WHERE walletAddress = ?', [walletAddress], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    const totalSize = row.totalSize || 0; // in bytes
    const maxSize = 500 * 1024 * 1024; // 500MB in bytes
    res.json({ used: totalSize, max: maxSize, percentage: (totalSize / maxSize) * 100 });
  });
});

// GET: Fetch all files in a storage
router.get('/:id/files', (req, res) => {
  const { id } = req.params;
  const walletAddress = req.query.walletAddress || '';
  if (!walletAddress) {
    res.status(400).json({ error: 'Wallet address is required' });
    return;
  }
  db.all('SELECT * FROM files WHERE storageId = ? AND walletAddress = ?', [id, walletAddress], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// POST: Upload a file to a storage
router.post('/:id/files', upload.single('file'), async (req, res) => {
  const { id } = req.params;
  const walletAddress = req.body.walletAddress || '';
  if (!walletAddress) {
    if (req.file) fs.unlinkSync(req.file.path);
    res.status(400).json({ error: 'Wallet address is required' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded' });
    return;
  }

  // Check storage usage
  const maxSize = 500 * 1024 * 1024; // 500MB in bytes
  const fileSize = req.file.size; // in bytes

  db.get('SELECT SUM(size) as totalSize FROM files WHERE walletAddress = ?', [walletAddress], (err, row) => {
    if (err) {
      fs.unlinkSync(req.file.path);
      res.status(500).json({ error: err.message });
      return;
    }
    const currentSize = row.totalSize || 0;
    if (currentSize + fileSize > maxSize) {
      fs.unlinkSync(req.file.path);
      res.status(400).json({ error: 'Storage limit exceeded. You have reached your 500MB limit.' });
      return;
    }

    // Save file metadata to database
    const stmt = db.prepare('INSERT INTO files (storageId, walletAddress, filename, filepath, size, uploadedAt) VALUES (?, ?, ?, ?, ?, ?)');
    stmt.run(
      id,
      walletAddress,
      req.file.originalname,
      req.file.path,
      fileSize,
      getCurrentTimestamp(),
      function(err) {
        if (err) {
          fs.unlinkSync(req.file.path);
          res.status(500).json({ error: err.message });
          return;
        }
        res.status(201).json({ id: this.lastID, filename: req.file.originalname, size: fileSize });
      }
    );
    stmt.finalize();
  });
});

// GET: Read file contents (for AI)
router.get('/files/:id/read', (req, res) => {
  const { id } = req.params;
  const walletAddress = req.query.walletAddress || '';
  if (!walletAddress) {
    res.status(400).json({ error: 'Wallet address is required' });
    return;
  }
  db.get('SELECT filepath FROM files WHERE id = ? AND walletAddress = ?', [id, walletAddress], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    fs.readFile(row.filepath, 'utf8', (err, data) => {
      if (err) {
        res.status(500).json({ error: 'Error reading file' });
        return;
      }
      // Simple AI processing: Summarize or extract info (for demo, just return the content)
      res.json({ content: data, summary: data.length > 100 ? data.slice(0, 97) + '...' : data });
    });
  });
});

module.exports = router;