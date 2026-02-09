// this file will handle webRTC peer connection and all the related stuff
import React, { useMemo, useEffect, useState, useCallback } from "react";

const PeerContext = React.createContext(null);

export const PeerProvider = (props) => {
  const [remoteStream, setRemoteStream] = useState(null);

  const peer = useMemo(() => {
    return new RTCPeerConnection({
      iceServers: [
        {
          urls: [
            "stun:stun.l.google.com:19302",
            "stun:global.stun.twilio.com:3478",
          ],
        },
      ],
    });
  }, []);

  const createOffer = async () => {
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    return offer;
  };

  const createAnswer = async (offer) => {
    await peer.setRemoteDescription(offer);
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    return answer;
  };

  const setRemoteAnswer = async (answer) => {
    await peer.setRemoteDescription(answer);
  };

  const sendStream = async (stream) => {
    const tracks = stream.getTracks();
    for (const track of tracks) {
      peer.addTrack(track, stream);
    }
  };

  const handleTrackEvent = useCallback((e) => {
    console.log("Received remote track:", e.streams);
    const streams = e.streams;
    setRemoteStream(streams[0]);
  }, []);

  const handleICEConnectionStateChange = useCallback(() => {
    console.log("ICE Connection State:", peer.iceConnectionState);
    console.log("Connection State:", peer.connectionState);
  }, [peer]);

  const handleConnectionStateChange = useCallback(() => {
    console.log("Peer Connection State:", peer.connectionState);
  }, [peer]);

  useEffect(() => {
    peer.addEventListener("track", handleTrackEvent);
    peer.addEventListener(
      "iceconnectionstatechange",
      handleICEConnectionStateChange,
    );
    peer.addEventListener("connectionstatechange", handleConnectionStateChange);

    return () => {
      peer.removeEventListener("track", handleTrackEvent);
      peer.removeEventListener(
        "iceconnectionstatechange",
        handleICEConnectionStateChange,
      );
      peer.removeEventListener(
        "connectionstatechange",
        handleConnectionStateChange,
      );
    };
  }, [
    peer,
    handleTrackEvent,
    handleICEConnectionStateChange,
    handleConnectionStateChange,
  ]);

  return (
    <PeerContext.Provider
      value={{
        peer,
        createOffer,
        createAnswer,
        setRemoteAnswer,
        sendStream,
        remoteStream,
      }}
    >
      {props.children}
    </PeerContext.Provider>
  );
};

export const usePeer = () => {
  return React.useContext(PeerContext);
};
