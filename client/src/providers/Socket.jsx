import React, { useMemo } from "react";
import { io } from "socket.io-client";

const socketContext = React.createContext(null); //creteContext gives us a provider and consumer component

export const SocketProvider = (props) => {
  const socket = useMemo(() => io("https://myvideocalling.onrender.com/"), []);

  return (
    <socketContext.Provider value={{ socket }}>
      {props.children}
    </socketContext.Provider>
  );
};

export const useSocket = () => {
  return React.useContext(socketContext);
};
