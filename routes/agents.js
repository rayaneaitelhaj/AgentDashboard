const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { db } = require('../db');

const router = express.Router();

// Configure multer for file uploads
const uploadDir = path.join(__dirname, '../Uploads');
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

// Middleware to conditionally apply upload.single('image') based on Content-Type
const conditionalUpload = (req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (contentType.startsWith('multipart/form-data')) {
    upload.single('image')(req, res, next);
  } else {
    next();
  }
};

// GET: Fetch all agents for the connected wallet
router.get('/', (req, res) => {
  const walletAddress = req.query.walletAddress || '';
  if (!walletAddress) {
    res.status(400).json({ error: 'Wallet address is required' });
    return;
  }
  db.all('SELECT agents.*, gpus.name as gpuName FROM agents LEFT JOIN gpus ON agents.gpuId = gpus.id WHERE agents.walletAddress = ?', [walletAddress], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// POST: Create a new agent
router.post('/', upload.single('image'), (req, res) => {
  const agentData = JSON.parse(req.body.agent);
  const { walletAddress, name, category, visibility, gpuLevel, expertise, status, agentQuery, agentDescription, tools, features, gpuId, databases } = agentData;
  const imageFilename = req.file ? req.file.filename : null;

  if (!walletAddress || !name || !category || !visibility || !gpuLevel || !expertise || !status || !gpuId) {
    if (req.file) fs.unlinkSync(path.join(uploadDir, req.file.filename));
    res.status(400).json({ error: 'Required fields are missing' });
    return;
  }

  // Validate GPU usage
  db.get('SELECT gpus.maxAgents, COUNT(agents.id) as agentCount FROM gpus LEFT JOIN agents ON agents.gpuId = gpus.id WHERE gpus.id = ? GROUP BY gpus.id', [gpuId], (err, row) => {
    if (err || !row) {
      if (req.file) fs.unlinkSync(path.join(uploadDir, req.file.filename));
      res.status(500).json({ error: 'Error validating GPU usage' });
      return;
    }
    if (row.agentCount >= row.maxAgents) {
      if (req.file) fs.unlinkSync(path.join(uploadDir, req.file.filename));
      res.status(400).json({ error: 'GPU has reached its maximum agent capacity' });
      return;
    }

    const stmt = db.prepare('INSERT INTO agents (walletAddress, name, category, visibility, gpuLevel, expertise, status, agentQuery, agentDescription, tools, features, gpuId, databases, imagePath) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    stmt.run(
      walletAddress,
      name,
      category,
      visibility,
      gpuLevel,
      expertise,
      status,
      agentQuery || '',
      agentDescription || '',
      JSON.stringify(tools || []),
      JSON.stringify(features || []),
      gpuId,
      JSON.stringify(databases || []),
      imageFilename,
      function(err) {
        if (err) {
          if (req.file) fs.unlinkSync(path.join(uploadDir, req.file.filename));
          res.status(500).json({ error: err.message });
          return;
        }
        res.status(201).json({ id: this.lastID });
      }
    );
    stmt.finalize();
  });
});

// PUT: Update an agent
router.put('/:id', conditionalUpload, (req, res) => {
  const { id } = req.params;
  let agentData;
  let newImageFilename = req.file ? req.file.filename : null;

  // Parse the agent data based on Content-Type
  const contentType = req.headers['content-type'] || '';
  if (contentType.startsWith('multipart/form-data')) {
    if (!req.body.agent) {
      if (req.file) fs.unlinkSync(path.join(uploadDir, newImageFilename));
      return res.status(400).json({ error: 'Agent data is required' });
    }
    agentData = JSON.parse(req.body.agent);
  } else {
    agentData = req.body; // For application/json requests
  }

  const { name, category, visibility, gpuLevel, expertise, status, agentQuery, agentDescription, tools, features, gpuId, databases } = agentData;

  // First, get the current agent to retrieve the old image filename, gpuId, tools, and features
  db.get('SELECT imagePath, gpuId, tools, features FROM agents WHERE id = ?', [id], (err, row) => {
    if (err) {
      if (req.file) fs.unlinkSync(path.join(uploadDir, newImageFilename));
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      if (req.file) fs.unlinkSync(path.join(uploadDir, newImageFilename));
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    const oldImageFilename = row.imagePath;
    const oldGpuId = row.gpuId;
    const oldTools = row.tools; // Preserve existing tools
    const oldFeatures = row.features; // Preserve existing features
    const finalImageFilename = newImageFilename || oldImageFilename;
    const finalGpuId = gpuId !== undefined ? gpuId : oldGpuId;
    // Use new tools/features if provided and valid, otherwise preserve old values
    const finalTools = tools !== undefined ? (typeof tools === 'string' ? tools : JSON.stringify(tools || [])) : oldTools;
    const finalFeatures = features !== undefined ? (typeof features === 'string' ? features : JSON.stringify(features || [])) : oldFeatures;

    // Validate GPU usage if gpuId has changed
    if (finalGpuId !== oldGpuId) {
      db.get('SELECT gpus.maxAgents, COUNT(agents.id) as agentCount FROM gpus LEFT JOIN agents ON agents.gpuId = gpus.id WHERE gpus.id = ? AND agents.id != ? GROUP BY gpus.id', [finalGpuId, id], (err, gpuRow) => {
        if (err || !gpuRow) {
          if (req.file) fs.unlinkSync(path.join(uploadDir, newImageFilename));
          res.status(500).json({ error: 'Error validating GPU usage' });
          return;
        }
        if (gpuRow.agentCount >= gpuRow.maxAgents) {
          if (req.file) fs.unlinkSync(path.join(uploadDir, newImageFilename));
          res.status(400).json({ error: 'GPU has reached its maximum agent capacity' });
          return;
        }

        updateAgent();
      });
    } else {
      updateAgent();
    }

    function updateAgent() {
      const stmt = db.prepare('UPDATE agents SET name = ?, category = ?, visibility = ?, gpuLevel = ?, expertise = ?, status = ?, agentQuery = ?, agentDescription = ?, tools = ?, features = ?, gpuId = ?, databases = ?, imagePath = ? WHERE id = ?');
      stmt.run(
        name || null,
        category || null,
        visibility || null,
        gpuLevel !== undefined ? gpuLevel : null,
        expertise || null,
        status || null,
        agentQuery || null,
        agentDescription || null,
        finalTools, // Use preserved or updated tools
        finalFeatures, // Use preserved or updated features
        finalGpuId,
        databases ? JSON.stringify(databases) : null,
        finalImageFilename,
        id,
        function(err) {
          if (err) {
            if (req.file) fs.unlinkSync(path.join(uploadDir, newImageFilename));
            res.status(500).json({ error: err.message });
            return;
          }
          if (this.changes === 0) {
            if (req.file) fs.unlinkSync(path.join(uploadDir, newImageFilename));
            res.status(404).json({ error: 'Agent not found' });
            return;
          }
          // Delete old image file if a new one was uploaded
          if (newImageFilename && oldImageFilename) {
            const oldImagePath = path.join(uploadDir, oldImageFilename);
            if (fs.existsSync(oldImagePath)) {
              fs.unlinkSync(oldImagePath);
            }
          }
          res.json({ message: 'Agent updated successfully' });
        }
      );
      stmt.finalize();
    }
  });
});

// DELETE: Delete an agent
router.delete('/:id', (req, res) => {
  const { id } = req.params;

  // First, get the agent's image filename to delete the image file
  db.get('SELECT imagePath FROM agents WHERE id = ?', [id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }

    const imageFilename = row.imagePath;

    const stmt = db.prepare('DELETE FROM agents WHERE id = ?');
    stmt.run(id, function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      // Delete the image file if it exists
      if (imageFilename) {
        const imagePath = path.join(uploadDir, imageFilename);
        if (fs.existsSync(imagePath)) {
          fs.unlinkSync(imagePath);
        }
      }
      res.json({ message: 'Agent deleted successfully' });
    });
    stmt.finalize();
  });
});

module.exports = router;