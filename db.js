const sqlite3 = require('sqlite3').verbose();

// Initialize SQLite database
const db = new sqlite3.Database('database.db', (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to SQLite database.');

    // Update database schema
    db.serialize(() => {
      // Create agents table with gpuId field
      db.run(`
        CREATE TABLE IF NOT EXISTS agents (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          walletAddress TEXT NOT NULL,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          visibility TEXT NOT NULL,
          gpuLevel INTEGER NOT NULL,
          expertise TEXT NOT NULL,
          status TEXT NOT NULL,
          agentQuery TEXT,
          agentDescription TEXT,
          tools TEXT,
          features TEXT,
          gpuId INTEGER NOT NULL,
          databases TEXT,
          imagePath TEXT,
          FOREIGN KEY (gpuId) REFERENCES gpus(id)
        )
      `);

      // Create storages table
      db.run(`
        CREATE TABLE IF NOT EXISTS storages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          walletAddress TEXT NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          createdAt TEXT NOT NULL
        )
      `);

      // Create files table
      db.run(`
        CREATE TABLE IF NOT EXISTS files (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          storageId INTEGER NOT NULL,
          walletAddress TEXT NOT NULL,
          filename TEXT NOT NULL,
          filepath TEXT NOT NULL,
          size INTEGER NOT NULL,
          uploadedAt TEXT NOT NULL,
          FOREIGN KEY (storageId) REFERENCES storages(id)
        )
      `);

      // Create gpus table
      db.run(`
        CREATE TABLE IF NOT EXISTS gpus (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          maxAgents INTEGER NOT NULL,
          price REAL NOT NULL,
          description TEXT
        )
      `);

      // Create user_gpus table to track purchased GPUs
      db.run(`
        CREATE TABLE IF NOT EXISTS user_gpus (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          walletAddress TEXT NOT NULL,
          gpuId INTEGER NOT NULL,
          purchaseDate TEXT NOT NULL,
          FOREIGN KEY (gpuId) REFERENCES gpus(id)
        )
      `);

      // Create conversations table
      db.run(`
        CREATE TABLE IF NOT EXISTS conversations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          agentId INTEGER NOT NULL,
          walletAddress TEXT NOT NULL,
          startedAt TEXT NOT NULL,
          FOREIGN KEY (agentId) REFERENCES agents(id)
        )
      `);

      // Create messages table
      db.run(`
        CREATE TABLE IF NOT EXISTS messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          conversationId INTEGER NOT NULL,
          role TEXT NOT NULL,
          content TEXT NOT NULL,
          timestamp TEXT NOT NULL,
          FOREIGN KEY (conversationId) REFERENCES conversations(id)
        )
      `);

      // Seed initial GPUs if the table is empty
      db.get('SELECT COUNT(*) as count FROM gpus', (err, row) => {
        if (err) {
          console.error('Error checking gpus table:', err.message);
          return;
        }
        if (row.count === 0) {
          const initialGpus = [
            { name: "Basic GPU", maxAgents: 1, price: 0.0, description: "Free GPU for 1 agent" },
            { name: "NVIDIA A100", maxAgents: 5, price: 99.99, description: "High-performance GPU for up to 5 agents" },
            { name: "NVIDIA H100", maxAgents: 10, price: 199.99, description: "Advanced GPU for up to 10 agents" },
          ];
          const stmt = db.prepare('INSERT INTO gpus (name, maxAgents, price, description) VALUES (?, ?, ?, ?)');
          initialGpus.forEach(gpu => {
            stmt.run(gpu.name, gpu.maxAgents, gpu.price, gpu.description);
          });
          stmt.finalize();
          console.log('Initial GPUs seeded.');
        }
      });

      // Seed initial agents if the table is empty
      db.get('SELECT COUNT(*) as count FROM agents', (err, row) => {
        if (err) {
          console.error('Error checking agents table:', err.message);
          return;
        }
        if (row.count === 0) {
          // Get the ID of the Basic GPU (free GPU)
          db.get('SELECT id FROM gpus WHERE name = "Basic GPU"', (err, gpuRow) => {
            if (err || !gpuRow) {
              console.error('Error fetching Basic GPU for seeding agents:', err?.message);
              return;
            }
            const basicGpuId = gpuRow.id;
            const initialAgents = [
              { walletAddress: "0xInitial", name: "CryptoGenix", category: "Blockchain", visibility: "Public", gpuLevel: 3, expertise: "Advanced", status: "Active", gpuId: basicGpuId },
              { walletAddress: "0xInitial", name: "BlockBuster", category: "Blockchain", visibility: "Private", gpuLevel: 2, expertise: "Intermediate", status: "Idle", gpuId: basicGpuId },
            ];
            const stmt = db.prepare('INSERT INTO agents (walletAddress, name, category, visibility, gpuLevel, expertise, status, gpuId) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
            initialAgents.forEach(agent => {
              stmt.run(agent.walletAddress, agent.name, agent.category, agent.visibility, agent.gpuLevel, agent.expertise, agent.status, agent.gpuId);
            });
            stmt.finalize();
            console.log('Initial agents seeded with Basic GPU.');
          });
        }
      });
    });
  }
});

module.exports = { db };