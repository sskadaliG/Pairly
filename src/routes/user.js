const express = require('express');
const userRouter = express.Router();

const User = require("../models/user");

const { userAuth } = require("../middlewares/auth");

const ConnectionRequest = require("../models/connectionRequest");

const Message = require("../models/message");

const USER_SAFE_DATA = 'firstName lastName photoURL age gender bio';

userRouter.get("/user/requests/received", userAuth, async (req, res) => {
    try {
        const userId = req.user._id;
        const interestedRequests = await ConnectionRequest.find({ toUserId: userId, status: "interested" }).populate('fromUserId', USER_SAFE_DATA).lean();
        res.status(200).json({ message: "Interested requests fetched successfully.", data: interestedRequests });
    } catch (err) {
        console.error("Error fetching interested requests:", err);
        res.status(500).send({ message: "Something went wrong. Please try again later." });
    }
});

userRouter.get("/user/connections", userAuth, async (req, res) => {
    try {
        const userId = req.user._id;
        const acceptedRequests = await ConnectionRequest.find({
            $or: [
                { fromUserId: userId, status: "accepted" },
                { toUserId: userId, status: "accepted" }
            ]
        }).populate('fromUserId toUserId', USER_SAFE_DATA).lean();
        const connections = acceptedRequests
            .map(request =>
                request.fromUserId?._id.toString() === userId.toString()
                    ? request.toUserId
                    : request.fromUserId
            )
            .filter(user => user !== null);

        // Count my unread messages, grouped by who sent them:
        // [{ _id: <sender id>, count: 2 }, ...]
        const unreadCounts = await Message.aggregate([
            { $match: { toUserId: userId, readAt: null } },
            { $group: { _id: "$fromUserId", count: { $sum: 1 } } },
        ]);
        // Turn the list into a Map, so each connection's count is a quick lookup
        const unreadBySender = new Map(
            unreadCounts.map(({ _id, count }) => [_id.toString(), count])
        );

        // The newest message with each person, in either direction, in one query:
        // [{ _id: <other user's id>, lastMessage: { text, fromUserId, createdAt } }, ...]
        const lastMessages = await Message.aggregate([
            // Every message I sent or received
            { $match: { $or: [{ fromUserId: userId }, { toUserId: userId }] } },
            // Newest first, so $first below picks the newest one in each group
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    // Group by the other person: the receiver if I sent it, else the sender
                    _id: { $cond: [{ $eq: ["$fromUserId", userId] }, "$toUserId", "$fromUserId"] },
                    // Only the fields the card needs, not the whole message
                    lastMessage: { $first: { text: "$text", fromUserId: "$fromUserId", createdAt: "$createdAt" } },
                },
            },
        ]);
        const lastMessageByUser = new Map(
            lastMessages.map(({ _id, lastMessage }) => [_id.toString(), lastMessage])
        );

        const connectionsWithChatInfo = connections.map(user => ({
            ...user,
            unreadCount: unreadBySender.get(user._id.toString()) || 0,
            // null when you haven't messaged each other yet
            lastMessage: lastMessageByUser.get(user._id.toString()) || null,
        }));

        // Most recent chat first, like chat apps. People with no messages go last.
        // sort() calls this with two connections: a negative result puts a first,
        // positive puts b first. b - a (newer minus older) means newest first.
        const timeOf = (connection) =>
            connection.lastMessage ? new Date(connection.lastMessage.createdAt).getTime() : 0;
        connectionsWithChatInfo.sort((a, b) => timeOf(b) - timeOf(a));

        res.status(200).json({ message: "Connections fetched successfully.", data: connectionsWithChatInfo });
    } catch (err) {
        console.error("Error fetching connections:", err);
        res.status(500).send({ message: "Something went wrong. Please try again later." });
    }
});

// Total unread messages across all chats, for the navbar badge
userRouter.get("/user/unread-count", userAuth, async (req, res) => {
    try {
        // countDocuments returns just the number, without loading the messages
        const count = await Message.countDocuments({ toUserId: req.user._id, readAt: null });
        res.status(200).json({ message: "Unread count fetched successfully.", data: { count } });
    } catch (err) {
        console.error("Error fetching unread count:", err);
        res.status(500).send({ message: "Something went wrong. Please try again later." });
    }
});

userRouter.get("/feed", userAuth, async (req, res) => {
    try {
        const userId = req.user._id;

        const page = Math.max(parseInt(req.query.page) || 1, 1);
        let limit = Math.max(parseInt(req.query.limit) || 10, 1);
        limit = Math.min(limit, 50);
        const skip = (page - 1) * limit;

        // Fetch all connection requests involving the authenticated user to exclude them from the feed
        const excludedRequests = await ConnectionRequest.find({
            $or: [
                { fromUserId: userId },
                { toUserId: userId }
            ]
        }).select('fromUserId toUserId').lean();

        // Create a set of user IDs to exclude from the feed
        const excludedUserIds = new Set([userId.toString()]);
        excludedRequests.forEach(request => {
            excludedUserIds.add(request.fromUserId.toString());
            excludedUserIds.add(request.toUserId.toString());
        });
        // Fetch users not involved in any connection requests with the authenticated user
        const feedUsers = await User.find({ _id: { $nin: [...excludedUserIds] } }).sort({ _id: 1 }).select(USER_SAFE_DATA).skip(skip).limit(limit).lean();
        res.status(200).json({ message: "Feed fetched successfully.", data: feedUsers });
    }
    catch (err) {
        console.error("Error fetching feed:", err);
        res.status(500).send({ message: "Something went wrong. Please try again later." });
    }
});


module.exports = userRouter;