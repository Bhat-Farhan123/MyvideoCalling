const express = require("express");
const bodyParser = require("body-parser");
const { Server } = require("socket.io");
const http = require("http");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

app.use(bodyParser.json());

const emailToSocketMapping = new Map();
const socketToEmailMapping = new Map();
const roomToUsersMapping = new Map(); // Track users in each room

app.get("/", (req, res) => {
  res.send("Backend is running successfully 🚀");
});

io.on("connection", (socket) => {
  console.log("✅ New connection:", socket.id);

  socket.on("join-room", (data) => {
    const { roomId, emailId } = data;
    console.log("👤 User:", emailId, "joining room:", roomId);

    // Store mappings
    emailToSocketMapping.set(emailId, socket.id);
    socketToEmailMapping.set(socket.id, emailId);

    // Get existing users in room
    const usersInRoom = roomToUsersMapping.get(roomId) || [];
    console.log("👥 Users already in room:", usersInRoom);

    // Join the room
    socket.join(roomId);

    // Notify the joining user they've joined
    socket.emit("joined-room", { roomId });

    // If there are existing users, notify them about the new user
    if (usersInRoom.length > 0) {
      console.log("📢 Broadcasting to existing users that", emailId, "joined");
      socket.broadcast.to(roomId).emit("user-joined", emailId);

      // Also notify the new user about existing users
      console.log(
        "📢 Telling",
        emailId,
        "about existing user:",
        usersInRoom[0],
      );
      socket.emit("user-joined", usersInRoom[0]);
    }

    // Add user to room tracking
    usersInRoom.push(emailId);
    roomToUsersMapping.set(roomId, usersInRoom);

    console.log("✅ Room", roomId, "now has users:", usersInRoom);
  });

  socket.on("call-user", (data) => {
    const { emailId, offer } = data;
    const fromEmail = socketToEmailMapping.get(socket.id);
    const socketId = emailToSocketMapping.get(emailId);

    console.log("📞 Call from", fromEmail, "to", emailId);

    if (socketId) {
      socket.to(socketId).emit("incoming-call", { from: fromEmail, offer });
      console.log("✅ Call forwarded to", emailId);
    } else {
      console.log("❌ User not found:", emailId);
    }
  });

  socket.on("call-accepted", (data) => {
    const { emailId, answer } = data;
    const fromEmail = socketToEmailMapping.get(socket.id);
    const socketId = emailToSocketMapping.get(emailId);

    console.log("✅ Call accepted by", fromEmail, "sending to", emailId);

    if (socketId) {
      socket.to(socketId).emit("call-accepted", { answer });
      console.log("✅ Answer forwarded");
    } else {
      console.log("❌ User not found:", emailId);
    }
  });

  socket.on("ice-candidate", (data) => {
    const { emailId, candidate } = data;
    const fromEmail = socketToEmailMapping.get(socket.id);
    const socketId = emailToSocketMapping.get(emailId);

    console.log("🧊 ICE candidate from", fromEmail, "to", emailId);

    if (socketId) {
      socket.to(socketId).emit("ice-candidate", { candidate });
      console.log("✅ ICE candidate forwarded");
    } else {
      console.log("❌ Cannot send ICE candidate, user not found:", emailId);
    }
  });

  socket.on("disconnect", () => {
    const emailId = socketToEmailMapping.get(socket.id);
    console.log("🔴 User disconnected:", emailId);

    if (emailId) {
      // Remove from mappings
      emailToSocketMapping.delete(emailId);
      socketToEmailMapping.delete(socket.id);

      // Remove from all rooms
      for (const [roomId, users] of roomToUsersMapping.entries()) {
        const index = users.indexOf(emailId);
        if (index > -1) {
          users.splice(index, 1);
          if (users.length === 0) {
            roomToUsersMapping.delete(roomId);
          } else {
            roomToUsersMapping.set(roomId, users);
          }
          console.log("🔴 Removed", emailId, "from room", roomId);
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3001;

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
