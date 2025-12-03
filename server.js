const express = require('express');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const { db } = require('./db');

// Import routes
const agentRoutes = require('./routes/agents');
const gpuRoutes = require('./routes/gpus');
const conversationRoutes = require('./routes/conversations');
const storageRoutes = require('./routes/storage');
const openaiRoutes = require('./routes/openai');

// Import page handlers
const indexPage = require('./pages/index');
const createAgentPage = require('./pages/create-agent');
const storagePage = require('./pages/storage');
const connectWalletPage = require('./pages/connect-wallet');
const gpuPage = require('./pages/gpu');
const playgroundPage = require('./pages/playground');
const homePage = require('./pages/home');
const testpage = require('./pages/test')
const app = express();
const port = 3000;

// Middleware to parse JSON bodies with increased size limit
app.use(express.json({ limit: '1mb' }));

// Serve static files from the current directory (including uploads)
app.use(express.static(path.join(__dirname)));

// Configure multer for file uploads
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}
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

// Mount API routes
app.use('/api/agents', agentRoutes);
app.use('/api/gpus', gpuRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/storages', storageRoutes);
app.use('/api/files', storageRoutes);
app.use('/api/storage-usage', storageRoutes);
app.use('/api/openai', openaiRoutes);

// Serve HTML pages
app.get('/app', indexPage);
app.get('/create-agent', createAgentPage);
app.get('/storage', storagePage);
app.get('/connect-wallet', connectWalletPage);
app.get('/gpu', gpuPage);
app.get('/playground', playgroundPage);
app.get('/home', homePage);
app.get('/', homePage);
app.get('/test', testpage);

// Start the server
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});

// Close the database connection on server shutdown
process.on('SIGINT', () => {
  db.close((err) => {
    if (err) {
      console.error('Error closing database:', err.message);
    }
    console.log('Database connection closed.');
    process.exit(0);
  });
});