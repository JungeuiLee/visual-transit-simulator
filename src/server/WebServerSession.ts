import { GetRoutesCommand } from "../simulation/GetRoutesCommand.js";
import { GetVehiclesCommand } from "../simulation/GetVehiclesCommand.js";
import { getAsJsonObject, getMemberAsString, type JsonObject } from "../simulation/GsonCompat.js";
import { InitLinesCommand } from "../simulation/InitLinesCommand.js";
import type { JsonSession } from "../simulation/JsonSession.js";
import { LineIssueCommand } from "../simulation/LineIssueCommand.js";
import { PauseCommand } from "../simulation/PauseCommand.js";
import { RegisterVehicleCommand } from "../simulation/RegisterVehicleCommand.js";
import { StartCommand } from "../simulation/StartCommand.js";
import { UpdateCommand } from "../simulation/UpdateCommand.js";
import { VisualTransitSimulator } from "../simulation/VisualTransitSimulator.js";
import type { Session } from "./Session.js";
import { WebServerSessionState } from "./WebServerSessionState.js";

/**
 * One WebSocket connection: its own simulator and commands (WebServerSession.java).
 * The @OnOpen / @OnMessage / @OnError / @OnClose methods are called by SimulatorEndpoint,
 * which plays Tomcat's role.
 */
export class WebServerSession implements JsonSession {
  private session: Session | null = null;
  private webServerState: WebServerSessionState | null = null;
  /** Java takes the path from the classpath in onOpen (:40); the port gets it from main.ts. */
  private configFile: string;

  public constructor(configFile: string) {
    this.configFile = configFile;
    console.log("class loaded class edu.umn.cs.csci3081w.project.webserver.WebServerSession");
  }

  /**
   * Function which runs when client connection is made.
   *
   * @param session session object
   */
  public onOpen(session: Session): void {
    console.log("session opened");
    //save session object
    this.session = session;
    const webServerState = new WebServerSessionState();
    this.webServerState = webServerState;
    const simulator = new VisualTransitSimulator(this.configFile, this);
    webServerState.getCommands().set("getRoutes", new GetRoutesCommand(simulator));
    webServerState.getCommands().set("getVehicles", new GetVehiclesCommand(simulator));
    webServerState.getCommands().set("start", new StartCommand(simulator));
    webServerState.getCommands().set("update", new UpdateCommand(simulator));
    webServerState.getCommands().set("initLines", new InitLinesCommand(simulator));
    webServerState.getCommands().set("pause", new PauseCommand(simulator));
    // line issue and observed vehicle commands (no Java class)
    webServerState.getCommands().set("lineIssue", new LineIssueCommand(simulator));
    webServerState.getCommands().set("registerVehicle", new RegisterVehicleCommand(simulator));
  }

  /**
   * Function which executes when a simulation command is received from the client.
   * Java's `if (command != null)` has no counterpart: getAsString never returns null.
   * Every exception leaves this method, as in Java (no try/catch).
   *
   * @param message incoming message
   */
  public onMessage(message: string): void {
    const commandJson = getAsJsonObject(JSON.parse(message));
    const command = getMemberAsString(commandJson, "command");
    const commands = this.getWebServerState().getCommands();
    const myC = commands.get(command);
    if (myC !== undefined) {
      myC.execute(this, commandJson);
    }
  }

  /**
   * sends simulation information to the client.
   * Java catches the IOException of sendText here; with ws a send error arrives later in the
   * send callback, so SimulatorEndpoint's Session prints it.
   *
   * @param message incoming data
   */
  public sendJson(message: JsonObject): void {
    if (this.session === null) {
      throw new Error("java.lang.NullPointerException: session is null");
    }
    this.session.sendText(message.toString());
  }

  public onError(e: unknown): void {
    console.error(e);
  }

  /** Runs when session is closed by the client. Java's unused Session parameter is left out. */
  public onClose(): void {
    console.log("session closed");
    //make session null as the session is closed
    this.session = null;
  }

  /** For tests: the command map (Java reaches it through the private field). */
  public getWebServerState(): WebServerSessionState {
    if (this.webServerState === null) {
      throw new Error("java.lang.NullPointerException: webServerState is null");
    }
    return this.webServerState;
  }

  /** For tests: the current session, null after onClose. */
  public getSession(): Session | null {
    return this.session;
  }
}
