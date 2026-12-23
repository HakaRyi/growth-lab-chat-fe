# Growth Lab Chat Frontend (`growth-lab-chat-fe`)

Standalone Real-Time Chat frontend extracted from **Project Go (Growth Lab)** — includes the full original **Auth UI** (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/check-email`, `/oauth/callback`, TOTP MFA) and the full **Chat & Channels UI** (`src/features/chat`, `src/features/channels`, `/chat`, `/channels`, `/chat-document-viewer`).

## Tech Stack
- Next.js 16.3.8 (App Router), React 19.3.0, TypeScript 5 (strict), Tailwind CSS v4
- Radix UI, Lucide Icons, STOMP (`@stomp/stompjs`) + SockJS, DOMPurify, Emoji Picker, Lottie, Mammoth/XLSX preview, `qrcode.react` (MFA)

## Quick Start
1. Make sure [`growth-lab-chat-be`](https://github.com/HakaRyi/growth-lab-chat-be) is running on `http://localhost:8080` (with PostgreSQL + MongoDB).
2. Install dependencies and start the dev server:
   ```powershell
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000`, register or sign in with your account, and start chatting.

## Verification Commands
```powershell
npm run lint
npm run build
```
