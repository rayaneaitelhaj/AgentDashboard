const { db } = require('../db');

// Helper function to get current timestamp
const getCurrentTimestamp = () => new Date().toISOString();

// Helper function to assign Basic GPU to a user if not already assigned
const assignBasicGpuToUser = (walletAddress, callback) => {
  // Check if the user already has the Basic GPU
  db.get('SELECT id FROM user_gpus WHERE walletAddress = ? AND gpuId = (SELECT id FROM gpus WHERE name = "Basic GPU")', [walletAddress], (err, row) => {
    if (err) {
      console.error('Error checking user_gpus for Basic GPU:', err.message);
      callback(err);
      return;
    }
    if (row) {
      // User already has the Basic GPU
      callback(null);
      return;
    }

    // Fetch the Basic GPU ID
    db.get('SELECT id FROM gpus WHERE name = "Basic GPU"', (err, gpuRow) => {
      if (err || !gpuRow) {
        console.error('Error fetching Basic GPU for user_gpus:', err?.message);
        callback(err || new Error('BasicGPU not found'));
        return;
      }
      const basicGpuId = gpuRow.id;

      // Assign the Basic GPU to the user
      const stmt = db.prepare('INSERT INTO user_gpus (walletAddress, gpuId, purchaseDate) VALUES (?, ?, ?)');
      stmt.run(walletAddress, basicGpuId, getCurrentTimestamp(), (err) => {
        if (err) {
          console.error('Error assigning Basic GPU to user:', err.message);
          callback(err);
          return;
        }
        console.log(`Assigned Basic GPU to user ${walletAddress}`);
        callback(null);
      });
      stmt.finalize();
    });
  });
};

module.exports = { getCurrentTimestamp, assignBasicGpuToUser };