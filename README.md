# Growth Lab Chat Frontend (`growth-lab-chat-fe`)

Standalone Real-Time Chat frontend extracted from **Project Go (Growth Lab)** — contains only the Chat & Channels UI (`src/features/chat`, `src/features/channels`, `app/(workspace)/chat`, `app/(workspace)/channels`, `app/chat-document-viewer`) plus a minimal standalone shell and demo account login.

## Tech Stack
- Next.js 16.3.8 (App Router), React 19.3.0, TypeScript 5 (strict), Tailwind CSS v4
- Radix UI, Lucide Icons, STOMP (`@stomp/stompjs`) + SockJS, DOMPurify, Emoji Picker, Lottie, Mammoth/XLSX document preview

## Quick Start
1. Make sure [`growth-lab-chat-be`](https://github.com/HakaRyi/growth-lab-chat-be) is running on `http://localhost:8080` (or set `NEXT_PUBLIC_API_URL`).
2. Install dependencies and start the dev server:
   ```powershell
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000`, pick one of the demo accounts (`Alice Nguyen`, `Bob Tran`, `Charlie Le`), and start chatting!

## Verification Commands
```powershell
npm run lint
npm run build
```
