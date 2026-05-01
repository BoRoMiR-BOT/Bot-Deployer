# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Artifacts

- **API Server** (`/api`) — Express 5 backend with OpenAI chat endpoints
- **Chatbot** (`/chatbot`) — Dark-themed AI chatbot frontend with streaming responses

## Features

- Persistent conversations stored in PostgreSQL (via Drizzle ORM)
- Streaming AI responses using Server-Sent Events (SSE)
- Conversation history sidebar with delete support
- Uses Replit AI Integrations (OpenAI-compatible, no API key required)
- System prompt configured for direct, uncensored responses

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
