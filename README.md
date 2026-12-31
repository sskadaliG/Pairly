# pairly

A Tinder-inspired dating application built from scratch to demonstrate full-stack development skills, including user authentication, profile management, swipe-based matching, real-time messaging, and REST APIs.

This is the backend: an Express REST API with a Socket.IO server for live chat, backed by MongoDB. The React frontend lives in the separate `Pairly Web` project.

## Tech stack

- [Express 5](https://expressjs.com) for the REST API
- [MongoDB](https://www.mongodb.com) with [Mongoose](https://mongoosejs.com)
- [Socket.IO](https://socket.io) for live chat
- [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) and [bcrypt](https://github.com/kelektiv/node.bcrypt.js) for login and password hashing
- [validator](https://github.com/validatorjs/validator.js) for input checks
- [helmet](https://helmetjs.github.io), [express-rate-limit](https://express-rate-limit.mintlify.app) and [compression](https://github.com/expressjs/compression)
- [nodemon](https://nodemon.io) for development (a dev dependency, installed by `npm install`)

## Getting started

Requires [Node.js](https://nodejs.org) (current LTS) and a MongoDB database.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in your values (`.env` is git-ignored, never commit it):

   ```bash
   cp .env.example .env
   ```

   | Variable               | Required | Description                                                                         |
   | ---------------------- | -------- | ----------------------------------------------------------------------------------- |
   | `DB_CONNECTION_STRING` | Yes      | MongoDB connection string                                                           |
   | `JWT_SECRET`           | Yes      | A long random string that signs the login tokens                                    |
   | `FRONTEND_URL`         | No       | The frontend's address, for CORS and reset links. Default `http://localhost:5173`   |
   | `NODE_ENV`             | No       | `production` on the live server: secure cookies, trust proxy, https upgrade         |
   | `PORT`                 | No       | Default `3000`; hosting services like Render set it themselves                      |

3. Start the server:

   ```bash
   npm run dev
   ```

The API and the Socket.IO server both run on http://localhost:3000. CORS allows the frontend at `FRONTEND_URL` (`http://localhost:5173` by default), with credentials, so the login cookie is sent.

## Scripts

| Command       | Description                           |
| ------------- | ------------------------------------- |
| `npm run dev` | Start with nodemon (restarts on save) |
| `npm start`   | Start with node                       |
| `npm run build` | Download the frontend from GitHub and build it into `public/` (see [Deployment](#deployment)) |

## Project structure

```
src/
├── app.js                    # Express app, middleware, routes; starts the HTTP + Socket.IO server
├── config/
│   ├── database.js           # MongoDB connection
│   ├── frontendUrl.js        # FRONTEND_URL, with the local default
│   └── cookieOptions.js      # Login cookie settings (httpOnly, secure, sameSite)
├── middlewares/
│   ├── auth.js               # userAuth for routes, getUserFromToken shared with the socket
│   └── rateLimiter.js        # Login, signup and forgot password limits
├── models/
│   ├── user.js               # User, password hashing helpers, JWT and reset tokens
│   ├── connectionRequest.js  # Requests between two users and their status
│   └── message.js            # Chat messages
├── routes/
│   ├── authRouter.js         # Signup, login, logout, forgot and reset password
│   ├── profile.js            # View and edit profile, change password
│   ├── request.js            # Send and review connection requests
│   ├── user.js               # Received requests, connections, feed
│   └── chat.js               # Chat history
└── utils/
    ├── socket.js             # Socket.IO: login check, rooms, sendMessage, markRead
    ├── validateSignUpData.js # Signup checks
    └── isValidToUpdate.js    # Allowed profile edit fields
scripts/
└── build-frontend.sh         # npm run build: downloads and builds the frontend
public/                       # The built frontend (git-ignored, created by npm run build)
```

## API Endpoints

Base URL: `http://localhost:3000/api`. Every endpoint is under `/api`, so API addresses never clash with the React app's page addresses (like `/chat/:userId`) when Express serves both.

Routes marked 🔒 require login. After `POST /api/login`, the server sets a `token` cookie (JWT, valid for 1 hour) that is sent automatically with later requests.

### Auth

| Method | Endpoint           | Auth | Description                                          |
| ------ | ------------------ | ---- | ---------------------------------------------------- |
| POST   | `/api/signup`          |      | Create a new account                                 |
| POST   | `/api/login`           |      | Log in and receive the `token` cookie                |
| POST   | `/api/logout`          |      | Log out by clearing the `token` cookie               |
| POST   | `/api/forgot-password` |      | Request a password reset link (valid for 15 minutes) |
| POST   | `/api/reset-password`  |      | Set a new password using the reset token             |

**Request bodies**

- `POST /api/signup`: `firstName`, `lastName`, `email`, `password`, `gender` (`Male`, `Female` or `Other`) are required. Optional: `age`, `phoneNumber`, `address`, `city`, `state`, `zipCode`, `country`, `photoURL`, `bio`, `interests`.
- `POST /api/login`: `{ "email": "...", "password": "..." }`
- `POST /api/forgot-password`: `{ "email": "..." }`. The response is the same whether or not the email is registered.
- `POST /api/reset-password`: `{ "resetToken": "...", "newPassword": "..." }`

Passwords must be at least 8 characters and include an uppercase letter, a lowercase letter, a number and a symbol.

### Profile

| Method | Endpoint            | Auth | Description                          |
| ------ | ------------------- | ---- | ------------------------------------ |
| GET    | `/api/profile/view`     | 🔒   | Get the logged-in user's profile     |
| PATCH  | `/api/profile/edit`     | 🔒   | Update the logged-in user's profile  |
| PATCH  | `/api/profile/password` | 🔒   | Change the logged-in user's password |

**Request body**

- `PATCH /api/profile/edit`: any of `firstName`, `lastName`, `age`, `gender`, `phoneNumber`, `address`, `city`, `state`, `zipCode`, `country`, `photoURL`, `bio`, `interests`. Any other field is rejected with `400`. Use `/api/profile/password` to change the password.
- `PATCH /api/profile/password`: `{ "currentPassword": "...", "newPassword": "..." }`

### Connection Requests

| Method | Endpoint                             | Auth | Description                                                                   |
| ------ | ------------------------------------ | ---- | ----------------------------------------------------------------------------- |
| POST   | `/api/request/send/:status/:userId`      | 🔒   | Send a request to another user. `status` is `interested` or `not_interested`  |
| POST   | `/api/request/review/:status/:requestId` | 🔒   | Accept or reject a request you received. `status` is `accepted` or `rejected` |

### User

| Method | Endpoint                  | Auth | Description                                                               |
| ------ | ------------------------- | ---- | ------------------------------------------------------------------------- |
| GET    | `/api/user/requests/received` | 🔒   | Get pending `interested` requests sent to the logged-in user              |
| GET    | `/api/user/connections`       | 🔒   | Get the logged-in user's accepted connections, each with an `unreadCount` and a `lastMessage`, most recent chat first |
| GET    | `/api/user/unread-count`      | 🔒   | Get your total number of unread messages: `{ count }`                     |
| GET    | `/api/feed`                   | 🔒   | Get users the logged-in user has not interacted with yet                  |

**Connections response**

- `lastMessage` is the newest message between you, in either direction: `{ text, fromUserId, createdAt }`, or `null` if you haven't messaged each other.
- Connections are sorted by `lastMessage.createdAt`, newest first. People with no messages come last.

**Query parameters**

- `GET /api/feed`: `page` (default `1`) and `limit` (default `10`, max `50`). Example: `/api/feed?page=2&limit=10`. Excludes the logged-in user and anyone they have already sent a request to or received a request from.

### Chat

| Method | Endpoint        | Auth | Description                                                             |
| ------ | --------------- | ---- | ----------------------------------------------------------------------- |
| GET    | `/api/chat/:userId` | 🔒   | Get the other user and your latest 100 messages with them, oldest first |

Only connections can chat. Returns `400` for an invalid ID, `404` if the user doesn't exist, and `403` if you aren't connected.

## Live chat (Socket.IO)

The Socket.IO server shares port 3000 with the API. It lives at the server root (`/socket.io`), not under `/api`: in Socket.IO, a path in the connection address means a *namespace*, so clients connect to `http://localhost:3000`.

- **Login check:** before accepting a connection, the server reads the `token` cookie and checks it with the same `getUserFromToken` as the API. Without a valid login, the connection is refused with `Please login again`.
- **Rooms:** each connection joins a room named after its user ID, so a user with several tabs or devices receives every message in all of them.

| Direction        | Event          | Data                   | Description                                                                                                         |
| ---------------- | -------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Client → server  | `sendMessage`  | `{ toUserId, text }`   | Send a message. Reply via callback: `{ ok: true }` or `{ ok: false, error }`. Text is 1–1000 characters.            |
| Server → clients | `newMessage`   | The saved message      | Sent to both the sender's and the receiver's rooms                                                                  |
| Client → server  | `markRead`     | `{ fromUserId }`       | Mark the unread messages this user sent you as read (sets `readAt`). Only your own received messages can be marked. |
| Server → clients | `messagesRead` | `{ readerId, readAt }` | Sent to the original sender's room when messages were actually marked read                                          |
| Server → clients | `unreadCount`  | `{ count }`            | The user's total unread messages: sent to a new connection, to the receiver after a message, and to the reader's room after `markRead` changes something |

A message is only sent between connections, and it's saved before it's delivered.

The server always sends the **real total** from the database (`countUnread`, the same query as `GET /api/user/unread-count`), not "+1" or "-1", so every tab and device shows the same correct number even if one missed an event.

Each message has a `readAt` date, `null` until the receiver reads it. `GET /api/chat/:userId` returns it, so read receipts also show after a refresh.

## Security

- **Passwords** are hashed with bcrypt and never returned by the API.
- **Login cookie:** the JWT is stored in an `httpOnly` cookie, so page scripts can't read it. It's `sameSite: "lax"`, so other websites can't send requests with it (CSRF protection), and `secure` (https only) in production.
- **Sessions end on a password change:** changing or resetting a password sets `passwordChangedAt`, and tokens issued before it are rejected, on both the API and the socket. Changing your password keeps your current session logged in with a new cookie.
- **Rate limits:** login allows 5 attempts per 15 minutes, signup 5 per hour, and forgot password 3 per hour, per IP address.
- **Input checks:** emails are trimmed and lowercased, and values are type-checked before they reach the database, bcrypt or crypto, which also blocks NoSQL injection like `{ "$ne": null }`.
- **Login and forgot password don't reveal accounts:** login says "Invalid credentials" whether the email or the password is wrong, and forgot password gives the same reply for unknown emails. (Signup does say "Email already registered", which most apps accept; the signup rate limit slows down anyone checking many emails.)
- **Reset tokens** are random, stored only as a SHA-256 hash, valid for 15 minutes, and single-use.
- **Safe errors:** unexpected errors return a generic `500` message; details are only logged on the server.
- **helmet** adds standard security headers, including a Content Security Policy: scripts only from this server (no inline scripts), and images from this server or any `https://` address, for profile photos.
- **Behind a proxy:** in production, `trust proxy` is set, so the rate limits count each visitor's real IP address instead of the hosting proxy's.

## Performance

- **Indexes:** connection requests are indexed by `fromUserId + toUserId` (also unique) and by `toUserId + status`, for the "sent to me" queries. Messages are indexed by sender, receiver and time (loading a chat, marking read) and by `toUserId + readAt` (unread counts).
- **Lean queries:** read-only routes use `.lean()`, which returns plain objects instead of full Mongoose documents.
- **Compression:** responses over 1 kB are gzipped.
- **Chat history** is limited to the latest 100 messages.
- **One query for all latest messages:** `GET /api/user/connections` finds every connection's newest message with a single aggregation (`$match` → `$sort` → `$group` with `$first`), instead of one query per connection.

## Deployment

The plan is one address for everything: Express serves the API (`/api`), the chat socket (`/socket.io`) and the built React app. The cookie then belongs to the same site as the page, so browsers that block third-party cookies still send it.

- **Serving the app:** if `public/` exists, Express sends its files, and any other non-`/api` address gets `index.html`, so React Router can show the right page on a refresh.
- **Building it:** the frontend is a separate repo, so `npm run build` clones it from GitHub (`--depth 1`), installs with `npm ci --include=dev` (Vite is a dev dependency, which `NODE_ENV=production` would skip), and builds into `public/`.
- **Hosting:** [Render](https://render.com) for the server and [MongoDB Atlas](https://www.mongodb.com/atlas) for the database (not live yet):
  - Build command: `npm install && npm run build`
  - Start command: `npm start`
  - Environment variables: `NODE_ENV=production`, `FRONTEND_URL` (the Render address), `DB_CONNECTION_STRING`, and a new `JWT_SECRET` (not the local one)
  - Atlas Network Access must allow Render to connect

## Next steps

- Send password reset links by email (they're only logged to the terminal for now)
- Deploy to Render with MongoDB Atlas
- Photo upload
- Load older chat messages on scroll
