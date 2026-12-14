import { Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { HitlGateService } from "../actions/hitl-gate.service";
import { ActionExecutionResult, BrowserActionInstruction, PageSnapshot } from "../common/types";

interface ClientSocketMeta {
  userId: string;
  clientType: "extension" | "dashboard";
}

/**
 * Real-time WebSocket Gateway bridging:
 * 1. Browser Extension <-> Backend (DOM snapshots, action dispatch, task updates)
 * 2. Web Dashboard PWA <-> Backend (HITL approval requests & decisions)
 */
@WebSocketGateway({ cors: { origin: "*" } })
export class AgentGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(AgentGateway.name);
  private readonly socketMeta = new Map<string, ClientSocketMeta>();
  private readonly userExtensionSockets = new Map<string, Set<string>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly hitlGate: HitlGateService
  ) {
    this.hitlGate.registerBroadcasters({
      onCreated: (req) => this.emitToUser(req.userId, "hitl:pending", req),
      onResolved: (req) => this.emitToUser(req.userId, "hitl:resolved", req)
    });
  }

  handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string) ||
        (client.handshake.query?.token as string);
      if (!token) {
        client.disconnect(true);
        return;
      }
      const payload = this.jwtService.verify<{ sub: string }>(token);
      const clientType =
        client.handshake.auth?.clientType === "extension" ? "extension" : "dashboard";

      this.socketMeta.set(client.id, { userId: payload.sub, clientType });
      client.join(`user:${payload.sub}`);

      if (clientType === "extension") {
        if (!this.userExtensionSockets.has(payload.sub)) {
          this.userExtensionSockets.set(payload.sub, new Set());
        }
        this.userExtensionSockets.get(payload.sub)!.add(client.id);
      }

      // Send any already-pending HITL approvals immediately on connect.
      const pending = this.hitlGate.listPendingForUser(payload.sub);
      if (pending.length > 0) {
        client.emit("hitl:sync", pending);
      }
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const meta = this.socketMeta.get(client.id);
    if (meta?.clientType === "extension") {
      this.userExtensionSockets.get(meta.userId)?.delete(client.id);
    }
    this.socketMeta.delete(client.id);
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server.to(`user:${userId}`).emit(event, payload);
  }

  /** Sends an action instruction to the user's connected browser extension and awaits the result. */
  async dispatchToExtension(
    userId: string,
    instruction: BrowserActionInstruction
  ): Promise<ActionExecutionResult> {
    const sockets = this.userExtensionSockets.get(userId);
    if (!sockets || sockets.size === 0) {
      return { ok: false, message: "No active browser extension connected for this user" };
    }
    const targetSocketId = Array.from(sockets)[0];
    const socket = this.server.sockets.sockets.get(targetSocketId);
    if (!socket) {
      return { ok: false, message: "Extension socket disconnected" };
    }

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        resolve({ ok: false, message: `Extension timed out executing ${instruction.action}` });
      }, 20000);

      socket.emit("extension:execute", instruction, (result: ActionExecutionResult) => {
        clearTimeout(timeout);
        resolve(result || { ok: false, message: "Empty response from extension" });
      });
    });
  }

  /** Requests a fresh DOM snapshot of a specific tabId from the extension. */
  async requestPageSnapshot(userId: string, tabId?: number): Promise<PageSnapshot | null> {
    const sockets = this.userExtensionSockets.get(userId);
    if (!sockets || sockets.size === 0) return null;
    const socket = this.server.sockets.sockets.get(Array.from(sockets)[0]);
    if (!socket) return null;

    return new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(null), 10000);
      socket.emit("extension:snapshot", { tabId }, (snapshot: PageSnapshot | null) => {
        clearTimeout(timeout);
        resolve(snapshot || null);
      });
    });
  }

  @SubscribeMessage("hitl:respond")
  handleHitlResponse(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: { approvalId: string; approved: boolean; editedPayload?: Record<string, unknown> }
  ) {
    const meta = this.socketMeta.get(client.id);
    if (!meta) return { ok: false };
    const resolved = this.hitlGate.resolveApproval(
      body.approvalId,
      Boolean(body.approved),
      body.editedPayload
    );
    return { ok: Boolean(resolved) };
  }
}
