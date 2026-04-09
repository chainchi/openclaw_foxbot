# 🛠️ OpenClaw Monitor

A sleek, real-time multi-agent workspace for monitoring and communicating with local and remote OpenClaw agents.

## 🚀 Painless Installation

Follow these steps to get the monitor running on your local machine:

### 1. Prerequisites
- **Node.js** (v18 or higher)
- **npm** (usually comes with Node.js)

### 2. Clone the Repository
```bash
git clone <YOUR_REPOSITORY_URL>
cd openclaw-monitor
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Configure Environment Variables
The monitor requires tokens to communicate with your remote agents securely.
1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
2. Open `.env` in your text editor and fill in your tokens:
   - `VITE_REMOTE_GATEWAY_TOKEN`: Your remote OpenClaw gateway token.
   - `VITE_ZEABUR_TOKEN`: Your Zeabur proxy authorization token.

### 5. Start the Monitor
```bash
npm run dev
```
The monitor will be available at `http://localhost:5173`.

## 🧠 Features
- **Smart Grid Tiling**: Automatically arranges agent windows to fit your screen.
- **Thinking Indicator**: Real-time visual feedback when agents are processing.
- **Smart Scroll**: Keeps your place in history while auto-scrolling for active chat.
- **Traffic Sniffer**: Monitor raw WebSocket traffic directly in the activity feed.

## 🛡️ Security
This project uses environment variables (`.env`) to keep your private tokens safe. **Never commit your `.env` file to Git.**
