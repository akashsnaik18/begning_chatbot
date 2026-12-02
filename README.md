# Cookie chatbot

A friendly React chatbot. Maths, time and date work instantly in the browser.
General knowledge and news questions are answered through a small Node backend.

## Setup
1. Install Node.js 18 or newer.
2. In this folder run: `npm install`
3. Copy `.env.example` to `.env` and put your Anthropic API key in it.

## Run (two terminals)
- Terminal 1 (backend): `npm run server`
- Terminal 2 (website):  `npm run dev`

Open the address Vite prints (usually http://localhost:5173).

Without the backend, maths, time and date still work.
Keep your API key in `.env` only. Never put it in the React code.
