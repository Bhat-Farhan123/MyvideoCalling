import React, { useEffect, useState, useCallback } from "react";
import { useSocket } from "../providers/Socket";
import { useNavigate } from "react-router-dom";

const Home = () => {
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [roomId, setRoomId] = useState("");

  const handelRoomJoined = useCallback(
    (data) => {
      const { roomId } = data;
      // Pass email as state to Room component
      navigate(`/room/${roomId}`, { state: { email, roomId } });
    },
    [navigate, email],
  );

  useEffect(() => {
    socket.on("joined-room", handelRoomJoined);

    return () => {
      socket.off("joined-room", handelRoomJoined);
    };
  }, [socket, handelRoomJoined]);

  const handleJoinRoom = () => {
    if (!email || !roomId) {
      alert("Please enter both email and room code");
      return;
    }
    socket.emit("join-room", { emailId: email, roomId: roomId });
  };

  return (
    <div className="homepage-container">
      <div className="input-container">
        <input
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
          }}
          type="email"
          placeholder="Enter Your email here"
        />

        <input
          value={roomId}
          onChange={(e) => {
            setRoomId(e.target.value);
          }}
          type="text"
          placeholder="Enter Room Code"
        />
        <button onClick={handleJoinRoom}>Enter Room</button>
      </div>
    </div>
  );
};

export default Home;
