// Load .env first, before any other file reads process.env
require('dotenv').config();

const express = require('express');

const http = require('http');

const path = require('path');

const fs = require('fs');

const connectDB = require("./config/database");

const app = express();

// On Render, every request reaches us through Render's proxy, so the connection
// comes from the proxy's address. The proxy adds the visitor's real address in the
// X-Forwarded-For header; this tells Express to trust one proxy and use that address
// for req.ip, which the rate limiter counts by. Only in production: on your computer
// there's no proxy, and anyone could fake that header.
if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

const cookieParser = require('cookie-parser');

const authRouter = require("./routes/authRouter");

const requestRouter = require("./routes/request");

const profileRouter = require("./routes/profile");

const userRouter = require("./routes/user");

const chatRouter = require("./routes/chat");

const cors = require("cors");

const initializeSocket = require("./utils/socket");

const helmet = require("helmet");

const compression = require("compression");

const FRONTEND_URL = require("./config/frontendUrl");

// Adds standard security headers to every response.
// contentSecurityPolicy lists what our pages may load. We keep helmet's safe defaults
// (scripts only from our own server) and change two rules:
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            // Profile photos are links to other websites, so allow any https image
            "img-src": ["'self'", "data:", "https:"],
            // Turns http:// requests into https://. Render has https, but your
            // computer doesn't, so only in production (null removes the rule).
            "upgrade-insecure-requests": process.env.NODE_ENV === "production" ? [] : null,
        },
    },
}));

// Gzips responses, so JSON lists like the feed and chat history download faster
app.use(compression());

app.use(cors({
    origin: FRONTEND_URL,
    credentials: true,
}));

app.use(cookieParser());

app.use(express.json());


// Every API route starts with /api, so it can't clash with the React app's page addresses
app.use("/api", userRouter);

app.use("/api", authRouter);

app.use("/api", requestRouter);

app.use("/api", profileRouter);

app.use("/api", chatRouter);

// The built React app (from Pairly Web's `npm run build`) goes in the public folder.
// Only on the deployed server: on your computer the frontend runs on Vite instead.
const publicDir = path.join(__dirname, "..", "public");
if (fs.existsSync(publicDir)) {
    // Files that exist, like /assets/index-abc123.js or /favicon.svg, are sent as they are
    app.use(express.static(publicDir));

    // Any other GET is a page address like /chat/123 or /profile. React Router shows the
    // right page, so send index.html for all of them. Unknown /api addresses still get a 404.
    app.get("/{*splat}", (req, res, next) => {
        if (req.path.startsWith("/api")) {
            return next();
        }
        res.sendFile(path.join(publicDir, "index.html"));
    });
}




// Socket.IO needs the underlying HTTP server, so create it from the Express app
const server = http.createServer(app);

// Attach Socket.IO to the same server
initializeSocket(server);

connectDB().then(() => {
    console.log("Database connected successfully!");

    // Hosts like Render choose the port and pass it in the PORT environment variable.
    // On your computer PORT isn't set, so it falls back to 3000.
    const PORT = process.env.PORT || 3000;

    // server.listen (not app.listen), so Express and Socket.IO share the same port
    server.listen(PORT, () => {
        console.log("server is up and running on port " + PORT)
    })

}).catch((err) => {
    console.log("Database connection failed!", err);
});

