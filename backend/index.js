require('dotenv').config();

const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();

const PORT = process.env.PORT || 3001;
const HF_TOKEN = process.env.HF_TOKEN;
const HF_SPACE_URL = process.env.HF_SPACE_URL;

const isGradioSpace = (url) => typeof url === 'string' && url.includes('.hf.space');
const isGradioCall = (url) => typeof url === 'string' && url.includes('/call/');

const defaultHeaders = () => ({
  'Content-Type': 'application/json',
  ...(HF_TOKEN ? { Authorization: `Bearer ${HF_TOKEN}` } : {})
});

function extractReply(data) {
  if (data == null) return null;
  if (typeof data === 'string') return data;
  if (Array.isArray(data) && data.length > 0) {
    const first = data[0];
    if (typeof first === 'string') return first;
    if (first && typeof first.generated_text === 'string') return first.generated_text;
    if (first && typeof first.reply === 'string') return first.reply;
    if (first && typeof first.message === 'string') return first.message;
  }
  if (data && typeof data.generated_text === 'string') return data.generated_text;
  if (data && typeof data.reply === 'string') return data.reply;
  if (data && typeof data.message === 'string') return data.message;
  if (data && Array.isArray(data.data) && data.data.length > 0) {
    const first = data.data[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object' && first.message) return first.message;
    return typeof first === 'object' ? JSON.stringify(first) : String(first);
  }
  return null;
}

async function callGradioPredict(url, message) {
  const body = { data: [message] };
  const res = await axios.post(url, body, {
    headers: defaultHeaders(),
    timeout: 60000,
    validateStatus: () => true
  });

  if (res.status !== 200) {
    const err = new Error(res.data?.error || res.data?.detail || `HTTP ${res.status}`);
    err.response = res;
    throw err;
  }

  const data = res.data;
  if (data && Array.isArray(data.data) && data.data.length > 0) {
    const out = data.data[0];
    if (typeof out === 'string') return out;
    if (out && typeof out === 'object') {
      if (typeof out.message === 'string') return out.message;
      if (typeof out.response === 'string') return out.response;
      if (Array.isArray(out) && out.length > 0) {
        const last = out[out.length - 1];
        if (last && typeof last === 'object' && typeof last[1] === 'string') return last[1];
        if (typeof last === 'string') return last;
      }
      return JSON.stringify(out);
    }
  }
  return extractReply(data) || JSON.stringify(data);
}

async function callGradioCallPredict(url, message) {
  const postRes = await axios.post(
    url,
    { data: [message] },
    { headers: defaultHeaders(), timeout: 30000 }
  );

  const eventId = postRes.data?.event_id;
  if (!eventId) {
    const err = new Error(postRes.data?.error || 'No event_id from Gradio');
    err.response = postRes;
    throw err;
  }

  const baseUrl = url.replace(/\/call\/[^/]+$/, '');
  const getUrl = `${baseUrl}/call/${url.match(/\/call\/([^/]+)/)?.[1] || 'predict'}/${eventId}`;

  const getRes = await axios.get(getUrl, {
    headers: defaultHeaders(),
    timeout: 120000,
    responseType: 'text',
    validateStatus: () => true
  });

  if (getRes.status !== 200) {
    const err = new Error(getRes.data || `GET failed ${getRes.status}`);
    err.response = { status: getRes.status, data: getRes.data };
    throw err;
  }

  const text = getRes.data;
  const dataMatch = text.match(/data:\s*(\[[\s\S]*?\])\s*$/m) || text.match(/data:\s*(\{[^}]+\})/m);
  if (dataMatch) {
    try {
      const parsed = JSON.parse(dataMatch[1]);
      const arr = Array.isArray(parsed) ? parsed : (parsed?.data ? parsed.data : [parsed]);
      const first = arr[0];
      if (typeof first === 'string') return first;
      if (first && typeof first === 'object' && first.message) return first.message;
      if (first && Array.isArray(first) && first.length > 0) {
        const last = first[first.length - 1];
        if (last && typeof last === 'object' && typeof last[1] === 'string') return last[1];
      }
      return typeof first === 'object' ? JSON.stringify(first) : String(first);
    } catch (_) {
      return dataMatch[1];
    }
  }
  return text || 'No response from model.';
}

async function callInferenceApi(url, message) {
  const res = await axios.post(
    url,
    { inputs: message },
    { headers: defaultHeaders(), timeout: 60000 }
  );
  const reply = extractReply(res.data);
  return reply || (typeof res.data === 'object' ? JSON.stringify(res.data) : String(res.data));
}

app.use(cors());
app.use(express.json());

app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body || {};

    if (typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Invalid request: `message` must be a non-empty string.' });
    }

    if (!HF_SPACE_URL) {
      console.error('HF_SPACE_URL is not set in environment variables.');
      return res.status(500).json({ error: 'HuggingFace Space endpoint is not configured on the server.' });
    }

    let reply;
    if (isGradioSpace(HF_SPACE_URL)) {
      if (isGradioCall(HF_SPACE_URL)) {
        reply = await callGradioCallPredict(HF_SPACE_URL, message);
      } else {
        reply = await callGradioPredict(HF_SPACE_URL, message);
      }
    } else {
      if (!HF_TOKEN) {
        console.error('HF_TOKEN is not set (required for Inference API).');
        return res.status(500).json({ error: 'HuggingFace token is not configured on the server.' });
      }
      reply = await callInferenceApi(HF_SPACE_URL, message);
    }

    return res.json({ reply });
  } catch (err) {
    const status = err.response?.status;
    const body = err.response?.data;
    console.error('Error calling HuggingFace:', status, body || err.message);

    if (status === 401) {
      return res.status(502).json({ error: 'Invalid HuggingFace token. Check HF_TOKEN.' });
    }
    if (status === 404) {
      return res.status(502).json({
        error: 'Model or Space not found (404). Check HF_SPACE_URL and that the Space is running.'
      });
    }
    if (status === 503) {
      return res.status(502).json({
        error: 'Model is loading. Please try again in a minute.'
      });
    }
    if (err.response) {
      const msg = body?.error || body?.detail || (typeof body === 'string' ? body : null);
      return res.status(502).json({
        error: msg || 'Failed to get a valid response from the AI model.',
        status
      });
    }
    if (err.code === 'ECONNABORTED') {
      return res.status(504).json({ error: 'The AI model request timed out.' });
    }
    return res.status(500).json({ error: err.message || 'Unexpected server error.' });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Backend server listening on port ${PORT}`);
  });
}

module.exports = app;

