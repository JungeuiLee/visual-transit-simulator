/**
 * The part of javax.websocket.Session that WebServerSession uses:
 * session.getBasicRemote().sendText(text) (WebServerSession.java:74).
 * SimulatorEndpoint gives each WebServerSession an object with this method on top of a ws socket.
 */
export interface Session {
  sendText(text: string): void;
}
