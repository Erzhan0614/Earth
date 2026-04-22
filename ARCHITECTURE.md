# BookMap — Auth & Data Architecture

## Overview

BookMap is a multi-user app with MongoDB persistence. Each user has their own books, tags, and book metadata (tags, comments).

## Stack

- **Frontend**: React + Vite + TypeScript
- **Backend**: Express + TypeScript
- **Database**: MongoDB with Mongoose
- **Auth**: Session-based (express-session + bcrypt)

## Flow

1. **Intro** — "Here is your Books" hero animation (~4.5s or click)
2. **Auth phase** — If not logged in, minimalist white-outline login/signup
3. **Main app** — Globe, sidebar, book collection (user-scoped)

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/auth/signup | Create account |
| POST | /api/auth/login | Log in |
| POST | /api/auth/logout | Log out |
| GET | /api/auth/me | Current user (requires auth) |
| GET | /api/books | User's books |
| POST | /api/books | Add book |
| PUT | /api/books/:id | Update book |
| DELETE | /api/books/:id | Delete book |
| GET | /api/tags | User's tags |
| POST | /api/tags | Create tag |
| PUT | /api/tags/:id | Update tag |
| DELETE | /api/tags/:id | Delete tag |
| GET | /api/user-data | Book tags & comments |
| PUT | /api/user-data/book-tags | Save book tags |
| PUT | /api/user-data/book-comments | Save book comments |
| POST | /api/save-cover | Save cover image locally |

## Data Models

- **User**: email, passwordHash, createdAt
- **Book**: userId, title, author, birthplace, city, country, lat, lng, publicationYear, genre, coverImage
- **Tag**: userId, name
- **UserData**: userId, bookTags (Record<bookId, tagIds[]>), bookComments (Record<bookId, comments[]>)

## Environment Variables

**Server** (`server/.env`):

- `MONGODB_URI` — MongoDB connection string
- `SESSION_SECRET` — Session signing secret
- `FRONTEND_ORIGIN` — CORS origin (default: http://localhost:5173)

## Running

1. Start MongoDB locally (or use Atlas)
2. Copy `server/.env.example` to `server/.env`
3. `npm run dev:all` — frontend + backend
4. Or: `npm run dev` (frontend) and `npm run dev:server` (backend) in separate terminals

Vite proxies `/api` to the backend (port 3001).
