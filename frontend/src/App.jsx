import React, { useState } from 'react';

// Default to backend on port 3001 so requests don't hit Vite (404)
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001';

function App() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    const newMessages = [
      ...messages,
      { role: 'user', content: trimmed }
    ];
    setMessages(newMessages);
    setInput('');
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message: trimmed })
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Request failed with status ${response.status}`);
      }

      const data = await response.json();
      const reply = typeof data.reply === 'string' ? data.reply : 'No reply from model.';

      setMessages([
        ...newMessages,
        { role: 'assistant', content: reply }
      ]);
    } catch (err) {
      console.error('Failed to send message:', err);
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>AI Chat</h1>
      </header>

      <main className="chat-container">
        <div className="messages">
          {messages.length === 0 && (
            <div className="message system">
              <div className="message-bubble">
                Start the conversation by typing a message below.
              </div>
            </div>
          )}

          {messages.map((msg, index) => (
            <div
              key={index}
              className={`message ${msg.role === 'user' ? 'user' : 'assistant'}`}
            >
              <div className="message-meta">
                {msg.role === 'user' ? 'You' : 'AI'}
              </div>
              <div className="message-bubble">
                {msg.content}
              </div>
            </div>
          ))}

          {loading && (
            <div className="message assistant">
              <div className="message-meta">AI</div>
              <div className="message-bubble loading-bubble">
                Thinking…
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="error-banner">
            {error}
          </div>
        )}

        <form className="input-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Type your message..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button type="submit" disabled={loading || !input.trim()}>
            {loading ? 'Sending...' : 'Send'}
          </button>
        </form>
      </main>
    </div>
  );
}

export default App;

