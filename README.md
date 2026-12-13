# PulseChat — Real-Time Chat Application

A full-stack real-time messaging application built with **React**, **Tailwind CSS**, **Node.js**, **Express**, **PostgreSQL**, and **Socket.IO**.

---

## Features

- **Secure Authentication**: User registration and login with `bcryptjs` password hashing and JWT (`jsonwebtoken`) authentication.
- **User Search & Discovery**: Search registered users by username when starting a new conversation.
- **Direct & Group Conversations**:
  - Start 1-to-1 chats (automatically prevents duplicate 1-to-1 conversations).
  - Create named group chats with multiple participants.
  - Sidebar shows last message previews, timestamps, unread counts, and automatically moves active chats to the top.
- **Instant Real-Time Messaging**:
  - Live message delivery via Socket.IO with PostgreSQL persistence and HTTP fallback.
  - Duplicate message prevention, error handling, typing indicators, date dividers, and auto-scrolling.
- **Accurate Online/Offline Presence**:
  - Tracks multiple browser tabs per user and syncs currently online users immediately on connection.
- **User Profiles**:
  - Display usernames and profile pictures across the app.
  - Update username and upload or link a profile picture from the profile settings modal.
- **Security & Validation**:
  - Input validation for registration, login, messages, conversations, and profile updates.
  - Protected private API routes and automatic handling of expired/invalid tokens.
- **Responsive UI**:
  - Split-pane desktop view and mobile-friendly single-pane navigation with a Back button.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, Tailwind CSS v4, Axios, Socket.IO Client, Lucide Icons |
| Backend | Node.js, Express 5, Socket.IO, `bcryptjs`, `jsonwebtoken`, `dotenv` |
| Database | PostgreSQL (`pg`) |

---

## Project Structure

```text
real-time-chat/
├── backend/
│   ├── config/
│   │   ├── db.js              # PostgreSQL connection pool
│   │   └── initDb.js          # Schema initialization & indexes
│   ├── controller/
│   │   ├── userController.js
│   │   ├── conversationController.js
│   │   └── messageController.js
│   ├── middleware/
│   │   └── authMiddleware.js  # JWT verification & user lookup
│   ├── routes/
│   │   ├── userRoutes.js
│   │   ├── conversationRoutes.js
│   │   └── messageRoutes.js
│   ├── socket/
│   │   └── socket.js          # Socket.IO auth, rooms, presence, typing, messaging
│   └── server.js              # Express + HTTP + Socket.IO entry point
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Avatar.jsx
│   │   │   ├── ChatDashboard.jsx
│   │   │   ├── ChatWindow.jsx
│   │   │   ├── ConversationList.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── MessageInput.jsx
│   │   │   ├── NewConversation.jsx
│   │   │   ├── ProfileModal.jsx
│   │   │   └── Register.jsx
│   │   ├── services/
│   │   │   ├── api.js         # Axios instance + auth/401 interceptors
│   │   │   └── socket.js      # Socket.IO client connector
│   │   ├── App.jsx
│   │   └── index.css
│   └── vite.config.js
└── README.md
```

---

## Database Schema

Tables are initialized automatically on backend startup (`backend/config/initDb.js`):

- `users` (`id`, `username`, `email`, `password`, `profile_image`, `created_at`)
- `conversations` (`id`, `name`, `is_group`, `created_at`)
- `conversation_members` (`id`, `conversation_id`, `user_id`)
- `messages` (`id`, `conversation_id`, `sender_id`, `message`, `created_at`)

---

## Getting Started

### 1. Configure Backend Environment

Create or verify `backend/.env`:

```env
PORT=5000
JWT_SECRET=your_jwt_secret
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_NAME=chat_app
```

### 2. Start the Backend Server

```bash
cd backend
npm start
```

The API and Socket.IO server run on `http://localhost:5000`.

### 3. Start the Frontend App

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## API & Socket Events

### REST API (`/api`)

- `POST /api/users` — Register a new user
- `POST /api/users/login` — Authenticate and receive JWT token
- `GET /api/users?search=...` — Search/list other users (protected)
- `GET /api/users/profile` — Get current user profile (protected)
- `PUT /api/users/profile` — Update username & profile image (protected)
- `GET /api/conversations` — List current user's conversations with last message & members (protected)
- `POST /api/conversations` — Create or retrieve 1-to-1 or group conversation (protected)
- `GET /api/conversations/:id/messages` — Get conversation message history (protected)
- `POST /api/conversations/:id/messages` — Send a message via REST fallback (protected)

### Socket.IO Events

- **Client -> Server**: `join_conversation`, `send_message`, `typing`, `stop_typing`
- **Server -> Client**: `online_users`, `user_status`, `new_message`, `conversation_created`, `user_typing`, `user_stop_typing`, `chat_error`
