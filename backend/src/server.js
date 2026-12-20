
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const { supabaseAdmin } = require("./supabase");

const app = express();
const server = http.createServer(app);

const allowedOrigin =
  process.env.FRONTEND_URL || "http://localhost:3000";

app.use(cors({ origin: allowedOrigin }));
app.use(express.json());

app.get("/", (req, res) => {
  res.json({ message: "MentorSpace API is running" });
});

const io = new Server(server, {
  cors: {
    origin: allowedOrigin,
    methods: ["GET", "POST"],
  },
});

const DEFAULT_CODE =
  "// Start coding together\nconsole.log('Hello, MentorSpace!');";

// Each meeting has its own temporary live state.
// Chat history is stored in Supabase, scoped to the assigned student.
const meetingRooms = new Map();

function getMeetingRoom(meetingId) {
  if (!meetingRooms.has(meetingId)) {
    meetingRooms.set(meetingId, {
      users: new Map(),
      cursors: new Map(),
      studentId: null,
      code: DEFAULT_CODE,
    });
  }

  return meetingRooms.get(meetingId);
}

function validUuid(value) {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

async function getMeeting(meetingId) {
  const { data, error } = await supabaseAdmin
    .from("meetings")
    .select("id, mentor_id, student_id, status")
    .eq("id", meetingId)
    .maybeSingle();

  if (error) {
    console.error("Meeting lookup error:", error);
    throw new Error("Could not verify this meeting.");
  }

  return data;
}

function clearSocketMeeting(socket) {
  socket.meetingId = null;
  socket.roomName = null;
  socket.assignedStudentId = null;
}

// Authenticate every Socket.IO connection.
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const { data, error } =
      await supabaseAdmin.auth.getUser(token);

    if (error || !data.user) {
      return next(new Error("Invalid or expired login session"));
    }

    const { data: profile, error: profileError } =
      await supabaseAdmin
        .from("profiles")
        .select("id, full_name, role")
        .eq("id", data.user.id)
        .single();

    if (profileError || !profile) {
      console.error("Profile lookup failed:", profileError);
      return next(new Error("User profile not found"));
    }

    if (!["mentor", "student"].includes(profile.role)) {
      return next(new Error("Invalid account role"));
    }

    socket.user = {
      id: data.user.id,
      full_name: profile.full_name,
      role: profile.role,
    };

    next();
  } catch (err) {
    console.error("Socket authentication error:", err);
    next(new Error("Could not authenticate socket connection"));
  }
});

io.on("connection", (socket) => {
  console.log("User connected:", socket.user.full_name);

  // Join one specific mentor/student meeting.
  socket.on("join-room", async ({ roomId } = {}) => {
    try {
      if (!validUuid(roomId)) {
        return socket.emit("room-error", "Invalid meeting ID.");
      }

      const meeting = await getMeeting(roomId);

      if (!meeting) {
        return socket.emit("room-error", "Meeting not found.");
      }

      const isMentor = meeting.mentor_id === socket.user.id;
      const isStudent = meeting.student_id === socket.user.id;

      if (!isMentor && !isStudent) {
        return socket.emit(
          "room-error",
          "You are not a participant in this meeting."
        );
      }

      if (meeting.status !== "active") {
        return socket.emit(
          "room-error",
          "This meeting is not active."
        );
      }

      if (socket.user.role === "mentor" && !isMentor) {
        return socket.emit("room-error", "This is not your meeting.");
      }

      if (socket.user.role === "student" && !isStudent) {
        return socket.emit(
          "room-error",
          "You are not the student assigned to this meeting."
        );
      }

      const room = getMeetingRoom(roomId);
      const roomName = `meeting:${roomId}`;

      // A new student assignment gets a fresh editor and cursor state.
      if (room.studentId !== meeting.student_id) {
        room.studentId = meeting.student_id;
        room.code = DEFAULT_CODE;
        room.cursors.clear();

        // Update the mentor socket if the mentor stayed connected.
        for (const existingSocketId of room.users.values()) {
          const existingSocket = io.sockets.sockets.get(existingSocketId);

          if (existingSocket) {
            existingSocket.assignedStudentId = meeting.student_id;
          }
        }
      }

      // Replace an older socket for this same account.
      const oldSocketId = room.users.get(socket.user.id);

      if (oldSocketId && oldSocketId !== socket.id) {
        const oldSocket = io.sockets.sockets.get(oldSocketId);

        if (oldSocket) {
          oldSocket.disconnect(true);
        }
      }

      if (
        !room.users.has(socket.user.id) &&
        room.users.size >= 2
      ) {
        return socket.emit(
          "room-error",
          "This meeting already has two participants."
        );
      }

      room.users.set(socket.user.id, socket.id);
      socket.meetingId = roomId;
      socket.roomName = roomName;
      socket.assignedStudentId = meeting.student_id;

      socket.join(roomName);

      // Only show messages belonging to the currently assigned student.
      const { data: history, error: historyError } =
        await supabaseAdmin
          .from("messages")
          .select(
            "id, meeting_id, user_id, full_name, text, created_at"
          )
          .eq("meeting_id", roomId)
          .eq("participant_student_id", meeting.student_id)
          .order("created_at", { ascending: true })
          .limit(100);

      if (historyError) {
        console.error("Message history error:", historyError);
        socket.leave(roomName);
        room.users.delete(socket.user.id);
        clearSocketMeeting(socket);

        return socket.emit(
          "room-error",
          "Could not load private message history."
        );
      }

      socket.emit("room-ready", {
        history: history || [],
        code: room.code,
        meetingId: roomId,
      });

      // If the other participant already has a cursor, show it.
      for (const cursor of room.cursors.values()) {
        if (cursor.userId !== socket.user.id) {
          socket.emit("remote-cursor", cursor);
        }
      }

      // Notify both sides.
     if (room.users.size === 2) {
  io.to(roomName).emit("peer-ready");
}
      console.log(
        `${socket.user.full_name} joined meeting ${roomId}`
      );
    } catch (err) {
      console.error("Join room error:", err);
      socket.emit(
        "room-error",
        err.message || "Could not join meeting room."
      );
    }
  });

  // Save a message under the student assignment active for this room.
  socket.on("send-message", async ({ text } = {}) => {
    const roomId = socket.meetingId;
    const roomName = socket.roomName;
    const assignedStudentId = socket.assignedStudentId;

    if (!roomId || !roomName || !assignedStudentId) return;

    const cleanText =
      typeof text === "string" ? text.trim().slice(0, 2000) : "";

    if (!cleanText) return;

    try {
      const meeting = await getMeeting(roomId);

      if (
        !meeting ||
        meeting.status !== "active" ||
        meeting.student_id !== assignedStudentId ||
        (meeting.mentor_id !== socket.user.id &&
          meeting.student_id !== socket.user.id)
      ) {
        return socket.emit(
          "room-error",
          "This meeting assignment is no longer active."
        );
      }

      const { data, error } = await supabaseAdmin
        .from("messages")
        .insert({
          meeting_id: roomId,
          participant_student_id: assignedStudentId,
          user_id: socket.user.id,
          full_name: socket.user.full_name,
          text: cleanText,
        })
        .select(
          "id, meeting_id, user_id, full_name, text, created_at"
        )
        .single();

      if (error) {
        console.error("Message save error:", error);
        return socket.emit(
          "room-error",
          "Message could not be saved."
        );
      }

      io.to(roomName).emit("receive-message", data);
    } catch (err) {
      console.error("Send message error:", err);
      socket.emit("room-error", "Message could not be saved.");
    }
  });

  // Shared editor content for this assigned student/mentor pair.
  socket.on("code-update", async (code) => {
    if (
      !socket.meetingId ||
      !socket.roomName ||
      typeof code !== "string"
    ) {
      return;
    }

    const room = meetingRooms.get(socket.meetingId);
    if (!room) return;

    try {
      const meeting = await getMeeting(socket.meetingId);

      if (
        !meeting ||
        meeting.status !== "active" ||
        meeting.student_id !== socket.assignedStudentId ||
        (meeting.mentor_id !== socket.user.id &&
          meeting.student_id !== socket.user.id)
      ) {
        return;
      }

      room.code = code.slice(0, 100000);
      socket.to(socket.roomName).emit("code-update", room.code);
    } catch (err) {
      console.error("Code update error:", err);
    }
  });

  // Broadcast the participant's Monaco cursor to the other participant.
  socket.on("cursor-update", ({ lineNumber, column } = {}) => {
    if (!socket.meetingId || !socket.roomName) return;

    if (
      !Number.isInteger(lineNumber) ||
      !Number.isInteger(column) ||
      lineNumber < 1 ||
      column < 1 ||
      lineNumber > 100000 ||
      column > 100000
    ) {
      return;
    }

    const room = meetingRooms.get(socket.meetingId);
    if (!room) return;

    const cursor = {
      userId: socket.user.id,
      full_name: socket.user.full_name,
      role: socket.user.role,
      lineNumber,
      column,
    };

    room.cursors.set(socket.user.id, cursor);
    socket.to(socket.roomName).emit("remote-cursor", cursor);
  });

  // Student explicitly leaves: release this assignment for another student.
  socket.on("leave-meeting", async () => {
    const roomId = socket.meetingId;
    const roomName = socket.roomName;

    if (!roomId || !roomName) return;

    if (socket.user.role !== "student") {
      return socket.emit(
        "room-error",
        "Only a student can leave without ending the meeting. The mentor must end it."
      );
    }

    try {
      const { data: updated, error } = await supabaseAdmin
        .from("meetings")
        .update({
          student_id: null,
          status: "pending",
        })
        .eq("id", roomId)
        .eq("student_id", socket.user.id)
        .eq("status", "active")
        .select("id")
        .maybeSingle();

      if (error) {
        console.error("Student leave update error:", error);
        return socket.emit(
          "room-error",
          "Could not release this meeting. Please try again."
        );
      }

      if (!updated) {
        return socket.emit(
          "room-error",
          "This meeting is no longer assigned to you."
        );
      }

      const room = meetingRooms.get(roomId);

      if (room) {
        room.users.delete(socket.user.id);
        room.cursors.delete(socket.user.id);
        room.studentId = null;
        room.code = DEFAULT_CODE;
      }

      socket.to(roomName).emit("student-left");
      socket.to(roomName).emit("remote-cursor-clear", {
        userId: socket.user.id,
      });

      socket.emit("meeting-left");
      socket.leave(roomName);
      clearSocketMeeting(socket);

      console.log(
        `${socket.user.full_name} left meeting ${roomId}; invitation is pending again`
      );
    } catch (err) {
      console.error("Student leave error:", err);
      socket.emit("room-error", "Could not leave this meeting.");
    }
  });

  // Only the mentor can permanently end the meeting.
  
  // Only the actual meeting owner with a mentor profile can end the meeting.
  socket.on("end-meeting", async () => {
    const roomId = socket.meetingId;
    const roomName = socket.roomName;

    if (!roomId || !roomName) return;

    try {
      // Verify the user's current role directly from Supabase.
      const { data: profile, error: profileError } =
        await supabaseAdmin
          .from("profiles")
          .select("id, role")
          .eq("id", socket.user.id)
          .single();

      if (profileError || !profile) {
        console.error("End meeting profile lookup error:", profileError);
        return socket.emit(
          "room-error",
          "Could not verify your account. Please log in again."
        );
      }

      if (profile.role !== "mentor") {
        console.error("End meeting rejected: user is not a mentor.", {
          userId: socket.user.id,
          role: profile.role,
        });

        return socket.emit(
          "room-error",
          "Your account is not registered as a mentor. Please check your profile."
        );
      }

      // Verify that this mentor owns this meeting.
      const { data: meeting, error: meetingError } =
        await supabaseAdmin
          .from("meetings")
          .select("id, mentor_id, status")
          .eq("id", roomId)
          .maybeSingle();

      if (meetingError) {
        console.error("End meeting lookup error:", meetingError);
        return socket.emit(
          "room-error",
          "Could not verify this meeting."
        );
      }

      if (!meeting || meeting.mentor_id !== socket.user.id) {
        return socket.emit(
          "room-error",
          "You are not the mentor who created this meeting."
        );
      }

      if (meeting.status !== "active") {
        return socket.emit(
          "room-error",
          "This meeting is not currently active."
        );
      }

      // Complete the meeting.
      const { data: updated, error: updateError } =
        await supabaseAdmin
          .from("meetings")
          .update({ status: "completed" })
          .eq("id", roomId)
          .eq("mentor_id", socket.user.id)
          .eq("status", "active")
          .select("id")
          .maybeSingle();

      if (updateError) {
        console.error("End meeting update error:", updateError);
        return socket.emit(
          "room-error",
          "Could not end the meeting. Please try again."
        );
      }

      if (!updated) {
        return socket.emit(
          "room-error",
          "This meeting has already ended or is no longer active."
        );
      }

      // Notify both participants.
      io.to(roomName).emit("meeting-ended");

      const room = meetingRooms.get(roomId);

      if (room) {
        room.users.clear();
        room.cursors.clear();
        meetingRooms.delete(roomId);
      }

      console.log(
        `${socket.user.full_name} ended meeting ${roomId}`
      );

    } catch (err) {
      console.error("End meeting error:", err);

      socket.emit(
        "room-error",
        "Could not end the meeting. Please try again."
      );
    }
  });


  function roomRoomsDeleteLater(roomId) {
    // The meeting is completed. Removing volatile state is safe;
    // messages remain in Supabase.
    meetingRooms.delete(roomId);
  }

  // WebRTC signaling is relayed only within this meeting's Socket.IO room.
  socket.on("webrtc-offer", (offer) => {
    if (socket.roomName) {
      socket.to(socket.roomName).emit("webrtc-offer", offer);
    }
  });

  socket.on("webrtc-answer", (answer) => {
    if (socket.roomName) {
      socket.to(socket.roomName).emit("webrtc-answer", answer);
    }
  });

  socket.on("webrtc-ice", (candidate) => {
    if (socket.roomName) {
      socket.to(socket.roomName).emit("webrtc-ice", candidate);
    }
  });

  // A disconnect does NOT release a student's assignment.
  // This avoids accidentally unassigning them during a page refresh/reconnect.
  socket.on("disconnect", () => {
    const roomId = socket.meetingId;
    const roomName = socket.roomName;

    if (!roomId) return;

    const room = meetingRooms.get(roomId);

    if (room && room.users.get(socket.user.id) === socket.id) {
      room.users.delete(socket.user.id);
      room.cursors.delete(socket.user.id);

      if (roomName) {
        socket.to(roomName).emit("remote-cursor-clear", {
          userId: socket.user.id,
        });
        socket.to(roomName).emit("peer-left");
      }
    }

    console.log(
      `${socket.user.full_name} disconnected from meeting ${roomId}`
    );
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`MentorSpace backend listening on port ${PORT}`);
});
