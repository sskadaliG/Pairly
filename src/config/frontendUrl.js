// Where the React app lives: used for CORS, the socket and links in emails.
// On your computer FRONTEND_URL isn't set, so it falls back to the Vite dev server.
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

module.exports = FRONTEND_URL;
