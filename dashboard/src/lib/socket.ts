import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { ApprovalRequest, QueuedTask } from "../types";
import { getApiBase, getToken } from "./api";

export function useAgentSocket(enabled: boolean) {
  const [connected, setConnected] = useState(false);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [tasks, setTasks] = useState<QueuedTask[]>([]);

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return;
    }

    const token = getToken();
    const apiBase = getApiBase();
    const socket: Socket = io(apiBase, {
      auth: { token, clientType: "dashboard" }
    });

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    socket.on("hitl:sync", (items: ApprovalRequest[]) => {
      setApprovals(Array.isArray(items) ? items : []);
    });

    socket.on("hitl:pending", (item: ApprovalRequest) => {
      setApprovals((prev) => [item, ...prev.filter((p) => p.approvalId !== item.approvalId)]);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("VoiceAgent Approval Needed", { body: item.summary });
      }
    });

    socket.on("hitl:resolved", (item: ApprovalRequest) => {
      setApprovals((prev) => prev.filter((p) => p.approvalId !== item.approvalId));
    });

    socket.on("tasks:updated", (list: QueuedTask[]) => {
      setTasks(Array.isArray(list) ? list : []);
    });

    return () => {
      socket.disconnect();
    };
  }, [enabled]);

  return { connected, approvals, setApprovals, tasks, setTasks };
}
