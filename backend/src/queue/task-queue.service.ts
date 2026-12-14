import { Injectable } from "@nestjs/common";
import { randomUUID } from "crypto";
import { HitlGateService } from "../actions/hitl-gate.service";
import { AgentService } from "../agent/agent.service";
import { TaskStatus } from "../common/types";
import { AgentGateway } from "../gateway/agent.gateway";
import { PLAN_LIMITS } from "../usage/usage.service";
import { UsersService } from "../users/users.service";

export interface QueuedTask {
  taskId: string;
  taskNumber: number;
  userId: string;
  tabId?: number;
  prompt: string;
  status: TaskStatus;
  lastStep: string;
  summary?: string;
  data?: unknown;
  createdAt: string;
}

/**
 * Parallel Task Queue Manager.
 * Enforces per-plan concurrency limits, isolates each task by `tabId`,
 * and supports instant voice interrupts ("cancel task 2" / "stop all").
 */
@Injectable()
export class TaskQueueService {
  private readonly tasks = new Map<string, QueuedTask>();
  private readonly cancelledIds = new Set<string>();
  private taskCounter = 0;

  constructor(
    private readonly agentService: AgentService,
    private readonly hitlGate: HitlGateService,
    private readonly gateway: AgentGateway,
    private readonly usersService: UsersService
  ) {}

  async enqueueTask(userId: string, prompt: string, tabId?: number): Promise<QueuedTask> {
    this.taskCounter += 1;
    const task: QueuedTask = {
      taskId: randomUUID(),
      taskNumber: this.taskCounter,
      userId,
      tabId,
      prompt,
      status: "queued",
      lastStep: "Queued",
      createdAt: new Date().toISOString()
    };

    this.tasks.set(task.taskId, task);
    this.emitTasks(userId);
    void this.drainQueue(userId);
    return task;
  }

  listTasksForUser(userId: string): QueuedTask[] {
    return Array.from(this.tasks.values())
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.taskNumber - a.taskNumber)
      .slice(0, 25);
  }

  /** Cancels a specific task by UUID or numeric taskNumber (e.g. "cancel task 2"). */
  cancelTask(userId: string, taskIdOrNumber: string | number): boolean {
    const target = Array.from(this.tasks.values()).find(
      (t) =>
        t.userId === userId &&
        (t.taskId === taskIdOrNumber || t.taskNumber === Number(taskIdOrNumber))
    );
    if (!target) return false;

    this.cancelledIds.add(target.taskId);
    target.status = "cancelled";
    target.lastStep = "Cancelled by user";
    this.hitlGate.cancelApprovalsForTask(target.taskId);
    this.emitTasks(userId);
    return true;
  }

  /** Cancels all active/queued tasks for a user ("stop all"). */
  cancelAllForUser(userId: string): number {
    let count = 0;
    for (const task of this.tasks.values()) {
      if (
        task.userId === userId &&
        (task.status === "queued" || task.status === "running" || task.status === "awaiting_approval")
      ) {
        this.cancelledIds.add(task.taskId);
        task.status = "cancelled";
        task.lastStep = "Stopped by voice interrupt";
        this.hitlGate.cancelApprovalsForTask(task.taskId);
        count += 1;
      }
    }
    this.emitTasks(userId);
    return count;
  }

  private async drainQueue(userId: string) {
    const user = await this.usersService.findById(userId);
    const maxParallel = PLAN_LIMITS[user.subscriptionPlan || "free"].maxParallelTasks;

    const runningCount = Array.from(this.tasks.values()).filter(
      (t) => t.userId === userId && (t.status === "running" || t.status === "awaiting_approval")
    ).length;

    if (runningCount >= maxParallel) return;

    const next = Array.from(this.tasks.values())
      .filter((t) => t.userId === userId && t.status === "queued")
      .sort((a, b) => a.taskNumber - b.taskNumber)[0];

    if (!next) return;

    next.status = "running";
    next.lastStep = "Starting...";
    this.emitTasks(userId);

    try {
      const result = await this.agentService.runTask({
        taskId: next.taskId,
        userId,
        tabId: next.tabId,
        prompt: next.prompt,
        isCancelled: () => this.cancelledIds.has(next.taskId),
        onStep: (msg) => {
          if (!this.cancelledIds.has(next.taskId)) {
            next.lastStep = msg;
            this.emitTasks(userId);
          }
        }
      });

      if (!this.cancelledIds.has(next.taskId)) {
        next.status = "completed";
        next.summary = result.summary;
        next.data = result.data;
        next.lastStep = result.summary;
      }
    } catch (err) {
      if (!this.cancelledIds.has(next.taskId)) {
        next.status = "failed";
        next.lastStep = err instanceof Error ? err.message : "Task failed";
      }
    } finally {
      this.emitTasks(userId);
      void this.drainQueue(userId);
    }
  }

  private emitTasks(userId: string) {
    this.gateway.emitToUser(userId, "tasks:updated", this.listTasksForUser(userId));
  }
}
