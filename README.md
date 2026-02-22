## AI Chat Web Application

This project is a full-stack AI chat web application built with:

- **Frontend**: React (Vite)
- **Backend**: Node.js + Express
- **AI Provider**: HuggingFace Inference API (Space model endpoint)

The backend handles all calls to HuggingFace and keeps secrets on the server using environment variables.

---

### Project Structure

- **`backend/`**: Express API server exposing `POST /api/chat`
- **`frontend/`**: React + Vite single-page application
- **`.env.example`**: Example environment variables (copy and adjust per environment)

---

### Backend Setup (`backend`)

1. **Install dependencies**

   ```bash
   cd backend
   npm install
   ```

2. **Create environment file**

   In the `backend` directory, create a `.env` file (do **not** commit this) and set:

   ```bash
   HF_TOKEN=your_huggingface_token_here
   HF_SPACE_URL=https://api-inference.huggingface.co/models/your-model-id-or-space-endpoint
   PORT=3001
   ```

   - **`HF_TOKEN`** is your HuggingFace access token.
   - **`HF_SPACE_URL`** should be your Space or model inference endpoint URL.
     - **Gradio Spaces (e.g. Gradio 6):** Open your Space → click **“View API”** in the footer → use the URL that includes `/gradio_api/call/<api_name>` (e.g. `https://username-space.hf.space/gradio_api/call/query_llm`).
     - **Inference API:** Use `https://api-inference.huggingface.co/models/<model-id>`.
   - Do **not** hardcode these values in code; only use environment variables.

3. **Run the backend locally**

   ```bash
   cd backend
   node index.js
   ```

   The server will start on `http://localhost:3001` (or the port from `PORT`).

   - Health check: `GET http://localhost:3001/health`
   - Chat endpoint: `POST http://localhost:3001/api/chat` with JSON body:

     ```json
     {
       "message": "Hello"
     }
     ```

   Response shape:

   ```json
   {
     "reply": "Model reply text"
   }
   ```

---

### Frontend Setup (`frontend`)

1. **Install dependencies**

   ```bash
   cd frontend
   npm install
   ```

2. **Configure API base URL for local development**

   In the `frontend` directory, create a `.env.local` (ignored by Vite by default) and set:

   ```bash
   VITE_API_BASE_URL=http://localhost:3001
   ```

   - The frontend will call `POST {VITE_API_BASE_URL}/api/chat`.
   - In production on Vercel, you can either:
     - Omit `VITE_API_BASE_URL` and rely on the same domain (`/api/chat`), or
     - Point it to your deployed backend URL.

3. **Run the frontend locally**

   ```bash
   cd frontend
   npm run dev
   ```

   By default, Vite runs on `http://localhost:5173`.

4. **Using the app**

   - Open `http://localhost:5173` in your browser.
   - Type a message in the input box and click **Send**.
   - The UI shows:
     - Your message
     - The AI reply from the backend
     - Loading state while waiting
     - Error messages if something goes wrong

---

### Security Notes

- **Never expose your HuggingFace token in the frontend**.
  - Only the backend reads `process.env.HF_TOKEN`.
  - The frontend never has direct access to HuggingFace or the token.
- **Do not commit `.env` files**.
  - Use `.env` locally and environment variables configured in your deployment platform.
- **All external API calls are made from the backend** (`backend/index.js`), not from the browser.

---

### Vercel Deployment (Overview)

You can deploy this as two projects on Vercel:

- **Frontend project**
  - Root directory: `frontend`
  - Framework preset: Vite
  - Environment variables:
    - `VITE_API_BASE_URL=https://your-backend-domain` (or leave empty if using the same domain)

- **Backend project**
  - Root directory: `backend`
  - Deploy as a Node.js/Express server or adapt it into Vercel serverless functions.
  - Environment variables:
    - `HF_TOKEN=your_huggingface_token_here`
    - `HF_SPACE_URL=https://api-inference.huggingface.co/models/your-model-id-or-space-endpoint`
    - `PORT` (Vercel may override this; follow Vercel’s Node/Serverless guidelines)

Make sure you keep the `/api/chat` route and response shape consistent so the frontend continues to work without changes.

