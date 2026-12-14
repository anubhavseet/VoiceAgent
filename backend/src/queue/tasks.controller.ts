import { Body, Controller, Get, Param, Post, Request, UseGuards } from "@nestjs/common";
import { IsNumber, IsOptional, IsString } from "class-validator";
import { HitlGateService } from "../actions/hitl-gate.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { TaskQueueService } from "./task-queue.service";

class EnqueueTaskDto {
  @IsString()
  prompt: string;

  @IsOptional()
  @IsNumber()
  tabId?: number;
}

class ResolveHitlDto {
  approved: boolean;

  @IsOptional()
  editedPayload?: Record<string, unknown>;
}

@UseGuards(JwtAuthGuard)
@Controller("tasks")
export class TasksController {
  constructor(
    private readonly queueService: TaskQueueService,
    private readonly hitlGate: HitlGateService
  ) {}

  @Get()
  list(@Request() req: { user: { userId: string } }) {
    return this.queueService.listTasksForUser(req.user.userId);
  }

  @Post()
  enqueue(
    @Request() req: { user: { userId: string } },
    @Body() dto: EnqueueTaskDto
  ) {
    return this.queueService.enqueueTask(req.user.userId, dto.prompt, dto.tabId);
  }

  @Post(":idOrNumber/cancel")
  cancelOne(
    @Request() req: { user: { userId: string } },
    @Param("idOrNumber") idOrNumber: string
  ) {
    return { cancelled: this.queueService.cancelTask(req.user.userId, idOrNumber) };
  }

  @Post("cancel-all")
  cancelAll(@Request() req: { user: { userId: string } }) {
    return { cancelledCount: this.queueService.cancelAllForUser(req.user.userId) };
  }

  @Get("approvals/pending")
  listApprovals(@Request() req: { user: { userId: string } }) {
    return this.hitlGate.listPendingForUser(req.user.userId);
  }

  @Post("approvals/:approvalId")
  resolveApproval(
    @Param("approvalId") approvalId: string,
    @Body() dto: ResolveHitlDto
  ) {
    const resolved = this.hitlGate.resolveApproval(approvalId, Boolean(dto.approved), dto.editedPayload);
    return { ok: Boolean(resolved), approval: resolved };
  }
}
