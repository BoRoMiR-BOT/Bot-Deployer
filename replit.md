# ByteGhost — AI Personal de Cartier 👻

## Overview

pnpm workspace monorepo. ByteGhost is a full-stack AI chatbot with auth, per-user tracking, admin panel, and animated dark UI.

## Artifacts

- **API Server** (`/api`) — Express 5 backend with auth, chat, admin endpoints
- **Chatbot** (`/chatbot`) — Full-featured React frontend with auth gate, animated UI

## Features

- **Auth system**: Login/Register (no real data needed) + Guest mode (limited messages)
- **Admin panel**: Only ByteGhost/123 → `/settings`. Ban users, set limits, edit system prompt, set bot name, set guest limits
- **Per-user conversations**: Each user sees only their own chats
- **Session persistence**: express-session + connect-pg-simple (PostgreSQL sessions in `user_sessions` table)
- **Incognito mode**: Conversations not saved to DB
- **Streaming AI**: SSE-based streaming with animated typing indicator
- **Animated UI**: Dark background with floating orbs, glass morphism cards, gradient accents
- **Mobile responsive**: Sidebar collapses on mobile, full-width layout
- **Message formatting**: Inline markdown parsing (bold, italic, code, lists)
- **AI memory**: Per-user memory injected into system prompt via `userMemory` field
- **Usage limits**: Guest daily limit (default 10), per-user daily limit set by admin
- **Remember me**: 30-day session persistence toggle at login

## Admin Credentials

- **Username**: `ByteGhost`
- **Password**: `123`

## Stack

- **Monorepo**: pnpm workspaces
- **Node.js**: 24
- **API framework**: Express 5
- **Auth**: express-session + connect-pg-simple + bcryptjs
- **Database**: PostgreSQL + Drizzle ORM
- **AI**: Replit AI Integrations (OpenAI-compatible, no API key required)
- **Codegen**: Orval (OpenAPI → React Query hooks + Zod schemas)
- **Frontend**: React + Vite + TailwindCSS v4 + framer-motion
- **Build**: esbuild (server bundle)

## DB Tables

- `auth_users` — registered users + guests with limits, ban status, memory
- `conversations` — per-user conversations with incognito flag
- `messages` — chat messages
- `admin_settings` — bot name, system prompt, guest limit (key/value)
- `user_sessions` — express-session store (created manually)
- `app_users` — legacy UUID tracking (still used for IP tracking)

## Key Commands

- `pnpm run typecheck` — full typecheck
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Coming Soon (placeholder features)

- File uploads and sharing
- File generation (scripts, zip)
- Internet access
- Premium/upgrade tier
