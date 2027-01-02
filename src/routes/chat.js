const express = require('express');
const mongoose = require('mongoose');
const chatRouter = express.Router();

const { userAuth } = require("../middlewares/auth");
const User = require("../models/user");
const ConnectionRequest = require("../models/connectionRequest");
const Message = require("../models/message");

const USER_SAFE_DATA = 'firstName lastName photoURL age gender bio';

// How many messages to send at a time: the latest ones when a chat opens,
// then this many older ones each time the page asks with ?before=
const PAGE_SIZE = 50;

chatRouter.get("/chat/:userId", userAuth, async (req, res) => {
    const { userId } = req.params;
    try {
        const myId = req.user._id;

        // Validate the userId format
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ message: "Invalid user id." });
        }

        // Optional cursor: ?before=<createdAt of the oldest message the page has>.
        // Without it, the chat is just opening, so send the latest messages.
        const { before } = req.query;
        let beforeDate = null;
        if (before !== undefined) {
            // ?before=a&before=b arrives as an array, so check it's one string
            beforeDate = typeof before === "string" ? new Date(before) : null;
            // An invalid date string gives an "Invalid Date", whose getTime() is NaN
            if (!beforeDate || isNaN(beforeDate.getTime())) {
                return res.status(400).json({ message: "Invalid before date." });
            }
        }

        // Check that the other user exists
        const otherUser = await User.findById(userId).select(USER_SAFE_DATA).lean();
        if (!otherUser) {
            return res.status(404).json({ message: "User not found." });
        }

        // Only connections can chat: an accepted request in either direction
        const connection = await ConnectionRequest.findOne({
            status: "accepted",
            $or: [
                { fromUserId: myId, toUserId: userId },
                { fromUserId: userId, toUserId: myId },
            ],
        });
        if (!connection) {
            return res.status(403).json({ message: "You can only chat with your connections." });
        }

        const filter = {
            $or: [
                { fromUserId: myId, toUserId: userId },
                { fromUserId: userId, toUserId: myId },
            ],
        };
        if (beforeDate) {
            // Only messages older than the oldest one the page already has
            filter.createdAt = { $lt: beforeDate };
        }

        // Newest first, to take the latest page of messages.
        // Ask for one extra: if it comes back, there are more older messages to load.
        const found = await Message.find(filter)
            .sort({ createdAt: -1 })
            .limit(PAGE_SIZE + 1)
            .lean();
        const hasMore = found.length > PAGE_SIZE;
        // Drop the extra one (the oldest), then reverse so the chat reads oldest to newest
        const messages = found.slice(0, PAGE_SIZE).reverse();

        res.status(200).json({ message: "Chat fetched successfully.", data: { user: otherUser, messages, hasMore } });
    } catch (err) {
        console.error("Error fetching chat:", err);
        res.status(500).json({ message: "Something went wrong. Please try again later." });
    }
});

module.exports = chatRouter;
