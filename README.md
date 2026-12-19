# Coro AI

**One conversation. One shared AI. Everyone on the same page.**

Coro AI is a real-time collaborative chat and video communication platform where people can communicate in shared spaces and interact with a common AI assistant.

Unlike traditional AI chat applications, Coro AI brings AI into group conversations. Members can mention `@coroai` to ask questions, get explanations, and generate responses that everyone in the conversation can see.

## Features

- **Real-time Group Chat:** Communicate with multiple members in shared chat rooms using Socket.IO.
- **Shared AI Assistant:** Mention `@coroai` to interact with AI directly inside group conversations.
- **AI-powered Responses:** AI responses appear as regular shared messages, making them visible to every member.
- **Video Rooms:** Connect with other members through real-time video communication.
- **Chat History:** Access previous conversations and continue discussions.
- **Room Management:** Create and join collaborative spaces using invite links.
- **Message Pagination:** Load messages efficiently with cursor-based pagination.
- **Responsive UI:** Designed with a mobile-first approach.

## Tech Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS v4
- React Router
- Zustand
- Socket.IO Client
- GSAP
- Lucide React

### Backend
- Node.js
- Express 5
- TypeScript
- MongoDB
- Mongoose
- Socket.IO
- Google Gemini API

### Deployment & Tools
- Git & GitHub
- Render
- MongoDB Atlas
- Vercel (frontend deployment support)

## How It Works

1. Users create or join a shared chat room.
2. Members communicate through real-time messaging.
3. Anyone can mention `@coroai` to request assistance from the AI.
4. The backend processes the request using the Gemini API.
5. The AI response is broadcast to the room as a shared message.
6. Members can also connect through video rooms.

## Project Structure

```text
coro-ai/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── layouts/
│   │   ├── hooks/
│   │   ├── store/
│   │   ├── services/
│   │   └── ...
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── controllers/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── sockets/
│   │   └── ...
│   └── package.json
│
└── README.md
```

## Getting Started

### Prerequisites

Make sure you have the following installed:

- Node.js
- npm
- MongoDB database (local or MongoDB Atlas)
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone <repository-url>
cd coro-ai
```

### 2. Install Dependencies

Install frontend dependencies:

```bash
cd client
npm install
```

Install backend dependencies:

```bash
cd ../server
npm install
```

### 3. Configure Environment Variables

Create a `.env` file inside the `server` directory.

```env
PORT=3000
MONGODB_URI=your_mongodb_connection_string
AI_API_KEY=your_gemini_api_key
AI_MODEL=your_gemini_model
```

Never commit your environment variables or API keys to GitHub.

### 4. Run the Application

Start the backend:

```bash
cd server
npm run dev
```

Start the frontend in another terminal:

```bash
cd client
npm run dev
```

Open the local URL provided by Vite in your browser.

## AI Integration

Coro AI uses Google's Gemini API to provide AI assistance inside shared conversations.

Instead of opening a separate AI chat, users can simply mention:

```text
@coroai Explain how JavaScript promises work.
```

The backend processes the request and delivers the generated response to the shared conversation.

## Real-Time Communication

Socket.IO handles real-time communication between connected clients.

It supports:
- Joining chat rooms.
- Sending and receiving messages.
- Broadcasting AI responses.
- Keeping conversations synchronized across connected members.

## Video Communication

Coro AI also includes video communication through peer-to-peer connections, allowing members to communicate face-to-face inside shared rooms.

The current mesh-based implementation is designed for small groups.

## Future Improvements

- Improved room and member management.
- Better video communication experience.
- Screen sharing.
- Enhanced AI conversation context.
- More robust error handling and validation.
- Improved performance and scalability.

## Author

**Rahul Baghel**

- GitHub: [rahulbaghelp01](https://github.com/rahulbaghelp01)
- LinkedIn: [Rahul Baghel](https://linkedin.com/in/rahulbagheldeveloper)

---

*Built to make collaboration and AI assistance feel like one shared experience.*
