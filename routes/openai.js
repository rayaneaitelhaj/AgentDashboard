const express = require('express');
const { OpenAI } = require('openai');

const router = express.Router();



const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});


// API Route for OpenAI Chat Completions using the OpenAI library
router.post('/chat', async (req, res) => {
  const { messages } = req.body;
  if (!messages || !Array.isArray(messages)) {
    res.status(400).json({ error: 'Messages array is required' });
    return;
  }

  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages,
      max_tokens: 500,
      temperature: 0.7,
    });

    res.json(completion);
  } catch (err) {
    console.error('Error calling OpenAI API:', err.message);
    res.status(500).json({ error: 'Failed to communicate with OpenAI: ' + err.message });
  }
});

module.exports = router;