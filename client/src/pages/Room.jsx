import React, { useEffect, useCallback, useState, useRef } from "react";
import { useSocket } from "../providers/Socket";
import { usePeer } from "../providers/peer";
import { useLocation } from "react-router-dom";

const Room = () => {
  const { socket } = useSocket();
  const location = useLocation();
  const { email: myEmail, roomId } = location.state || {};

  const {
    peer,
    createOffer,
    createAnswer,
    setRemoteAnswer,
    sendStream,
    remoteStream,
  } = usePeer();
  const [myStream, setStream] = useState(null);
  const [remoteEmail, setRemoteEmail] = useState(null);
  const [callState, setCallState] = useState("idle");

  const myVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const pendingCandidates = useRef([]);
  const pendingCall = useRef(null); // Store pending incoming call

  console.log("🎬 ROOM RENDER - My Email:", myEmail, "Room:", roomId);

  const handleNewUserJoined = useCallback(
    async (emailId) => {
      console.log("═══════════════════════════════════");
      console.log("🟢 EVENT: user-joined");
      console.log("🟢 New user:", emailId);
      console.log("🟢 My email:", myEmail);
      console.log("═══════════════════════════════════");

      if (emailId === myEmail) {
        console.log("⚠️ SKIPPING - This is my own join event");
        return;
      }

      setRemoteEmail(emailId);
      setCallState("initiating");

      // Wait for stream if not ready
      let streamToSend = myStream;
      if (!streamToSend) {
        console.log("⏳ Waiting for local stream...");
        let attempts = 0;
        while (!streamToSend && attempts < 50) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          streamToSend = myStream;
          attempts++;
        }
      }

      if (streamToSend) {
        console.log("🟢 Adding tracks to peer connection");
        sendStream(streamToSend);
        console.log("🟢 After sendStream, senders:", peer.getSenders().length);
      } else {
        console.log("❌ NO STREAM AVAILABLE AFTER WAITING!");
      }

      console.log("🟢 Creating offer...");
      const offer = await createOffer();
      console.log("🟢 Offer created");

      socket.emit("call-user", { emailId, offer });
      console.log("🟢 Offer sent to:", emailId);
    },
    [createOffer, socket, myStream, sendStream, myEmail, peer],
  );

  const handleIncomingCall = useCallback(
    async (data) => {
      const { from, offer } = data;
      console.log("═══════════════════════════════════");
      console.log("🔵 EVENT: incoming-call");
      console.log("🔵 From:", from);
      console.log("🔵 My email:", myEmail);
      console.log("═══════════════════════════════════");

      if (from === myEmail) {
        console.log("⚠️ SKIPPING - Call from myself");
        return;
      }

      setRemoteEmail(from);
      setCallState("answering");

      // If stream not ready, store the call and wait
      if (!myStream) {
        console.log("⏳ Stream not ready, storing pending call");
        pendingCall.current = { from, offer };
        return;
      }

      console.log("🔵 Stream ready, processing call immediately");

      console.log("🔵 Adding tracks to peer connection");
      sendStream(myStream);
      console.log("🔵 After sendStream, senders:", peer.getSenders().length);

      console.log("🔵 Creating answer...");
      const answer = await createAnswer(offer);
      console.log("🔵 Answer created");

      socket.emit("call-accepted", { emailId: from, answer });
      console.log("🔵 Answer sent to:", from);

      // Process pending ICE candidates
      if (pendingCandidates.current.length > 0) {
        console.log(
          "🔵 Processing",
          pendingCandidates.current.length,
          "pending candidates",
        );
        for (const candidate of pendingCandidates.current) {
          try {
            await peer.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (e) {
            console.error("Error adding pending candidate:", e);
          }
        }
        pendingCandidates.current = [];
      }
    },
    [createAnswer, socket, myStream, sendStream, myEmail, peer],
  );

  // Process pending call when stream becomes available
  useEffect(() => {
    if (myStream && pendingCall.current) {
      console.log("✅ Stream ready! Processing pending call");
      const { from, offer } = pendingCall.current;
      pendingCall.current = null;

      (async () => {
        console.log("🔵 Adding tracks to peer connection");
        sendStream(myStream);
        console.log("🔵 After sendStream, senders:", peer.getSenders().length);

        console.log("🔵 Creating answer...");
        const answer = await createAnswer(offer);
        console.log("🔵 Answer created");

        socket.emit("call-accepted", { emailId: from, answer });
        console.log("🔵 Answer sent to:", from);

        // Process pending ICE candidates
        if (pendingCandidates.current.length > 0) {
          console.log(
            "🔵 Processing",
            pendingCandidates.current.length,
            "pending candidates",
          );
          for (const candidate of pendingCandidates.current) {
            try {
              await peer.addIceCandidate(new RTCIceCandidate(candidate));
            } catch (e) {
              console.error("Error adding pending candidate:", e);
            }
          }
          pendingCandidates.current = [];
        }
      })();
    }
  }, [myStream, sendStream, peer, createAnswer, socket]);

  const handleCallAccepted = useCallback(
    async (data) => {
      const { answer } = data;
      console.log("═══════════════════════════════════");
      console.log("✅ EVENT: call-accepted");
      console.log("═══════════════════════════════════");

      await setRemoteAnswer(answer);
      setCallState("connected");
      console.log("✅ Remote answer set");

      // Process pending ICE candidates
      if (pendingCandidates.current.length > 0) {
        console.log(
          "✅ Processing",
          pendingCandidates.current.length,
          "pending candidates",
        );
        for (const candidate of pendingCandidates.current) {
          try {
            await peer.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (e) {
            console.error("Error adding pending candidate:", e);
          }
        }
        pendingCandidates.current = [];
      }
    },
    [setRemoteAnswer, peer],
  );

  const handleIceCandidate = useCallback(
    async (data) => {
      const { candidate } = data;
      console.log("🧊 Received ICE candidate");

      try {
        if (candidate) {
          if (peer.remoteDescription) {
            await peer.addIceCandidate(new RTCIceCandidate(candidate));
            console.log("✅ ICE candidate added");
          } else {
            console.log("⚠️ Queueing candidate (no remote description yet)");
            pendingCandidates.current.push(candidate);
          }
        }
      } catch (error) {
        console.error("❌ Error adding ICE candidate:", error);
      }
    },
    [peer],
  );

  const getUserMediaStream = useCallback(async () => {
    console.log("📹 Requesting user media...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      console.log(
        "📹 Got local stream with tracks:",
        stream.getTracks().length,
      );
      stream.getTracks().forEach((track) => {
        console.log("  - Track:", track.kind, track.enabled, track.readyState);
      });
      setStream(stream);
    } catch (error) {
      console.error("❌ Error accessing media devices:", error);
      alert("Could not access camera/microphone: " + error.message);
    }
  }, []);

  const handleNegotiation = useCallback(() => {
    console.log("🔄 NEGOTIATION NEEDED");
  }, []);

  // Listen for ICE candidates from peer
  useEffect(() => {
    const handlePeerICECandidate = (event) => {
      if (event.candidate && remoteEmail) {
        console.log("🧊 Sending ICE candidate to:", remoteEmail);
        socket.emit("ice-candidate", {
          emailId: remoteEmail,
          candidate: event.candidate,
        });
      } else if (!event.candidate) {
        console.log("🧊 ICE gathering complete");
      }
    };

    peer.addEventListener("icecandidate", handlePeerICECandidate);
    return () => {
      peer.removeEventListener("icecandidate", handlePeerICECandidate);
    };
  }, [peer, socket, remoteEmail]);

  // Socket event listeners
  useEffect(() => {
    console.log("🔌 Setting up socket listeners");

    socket.on("user-joined", handleNewUserJoined);
    socket.on("incoming-call", handleIncomingCall);
    socket.on("call-accepted", handleCallAccepted);
    socket.on("ice-candidate", handleIceCandidate);

    return () => {
      console.log("🔌 Cleaning up socket listeners");
      socket.off("user-joined", handleNewUserJoined);
      socket.off("incoming-call", handleIncomingCall);
      socket.off("call-accepted", handleCallAccepted);
      socket.off("ice-candidate", handleIceCandidate);
    };
  }, [
    socket,
    handleNewUserJoined,
    handleIncomingCall,
    handleCallAccepted,
    handleIceCandidate,
  ]);

  // Negotiation
  useEffect(() => {
    peer.addEventListener("negotiationneeded", handleNegotiation);
    return () => {
      peer.removeEventListener("negotiationneeded", handleNegotiation);
    };
  }, [peer, handleNegotiation]);

  // Get user media on mount
  useEffect(() => {
    getUserMediaStream();
  }, [getUserMediaStream]);

  // Attach local stream
  useEffect(() => {
    if (myStream && myVideoRef.current) {
      console.log("📺 Attaching local stream to video");
      myVideoRef.current.srcObject = myStream;
    }
  }, [myStream]);

  // Attach remote stream
  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      console.log("📺 Attaching REMOTE stream to video!");
      console.log("📺 Remote stream tracks:", remoteStream.getTracks().length);
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Debug state changes
  useEffect(() => {
    console.log("📊 STATE UPDATE:", {
      myEmail,
      myStream: !!myStream,
      remoteStream: !!remoteStream,
      remoteEmail,
      callState,
      peerState: peer.connectionState,
      iceState: peer.iceConnectionState,
      signalingState: peer.signalingState,
    });
  }, [myEmail, myStream, remoteStream, remoteEmail, callState, peer]);

  return (
    <div className="room-container" style={{ padding: "20px" }}>
      <h1>Room: {roomId}</h1>
      <h4>My Email: {myEmail}</h4>
      <h4>Remote Email: {remoteEmail || "Waiting..."}</h4>
      <h4>Call State: {callState}</h4>

      <div
        style={{
          display: "flex",
          gap: "20px",
          marginTop: "20px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h3>My Video</h3>
          <video
            ref={myVideoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: "400px",
              height: "300px",
              backgroundColor: "#000",
              border: "2px solid #ccc",
            }}
          />
          <p>Status: {myStream ? "✅ Active" : "⏳ Loading..."}</p>
        </div>
        <div>
          <h3>Remote Video</h3>
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{
              width: "400px",
              height: "300px",
              backgroundColor: "#000",
              border: "2px solid #ccc",
            }}
          />
          <p>Status: {remoteStream ? "✅ Connected" : "⏳ Waiting..."}</p>
        </div>
      </div>

      <div
        style={{
          marginTop: "20px",
          padding: "10px",
          backgroundColor: "#f0f0f0",
        }}
      >
        <h4>Debug Info:</h4>
        <p>Peer Connection: {peer.connectionState}</p>
        <p>ICE Connection: {peer.iceConnectionState}</p>
        <p>Signaling State: {peer.signalingState}</p>
        <p>Local Tracks: {peer.getSenders().length}</p>
        <p>Remote Tracks: {peer.getReceivers().length}</p>
      </div>
    </div>
  );
};

export default Room;
