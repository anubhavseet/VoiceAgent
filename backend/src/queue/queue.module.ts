import { Module } from "@nestjs/common";
import { ActionsModule } from "../actions/actions.module";
import { AgentService } from "../agent/agent.service";
import { GatewayModule } from "../gateway/gateway.module";
import { PerceptionModule } from "../perception/perception.module";
import { ProfileModule } from "../profile/profile.module";
import { UsageModule } from "../usage/usage.module";
import { UsersModule } from "../users/users.module";
import { TaskQueueService } from "./task-queue.service";
import { TasksController } from "./tasks.controller";

@Module({
  imports: [
    UsersModule,
    ProfileModule,
    UsageModule,
    PerceptionModule,
    ActionsModule,
    GatewayModule
  ],
  providers: [AgentService, TaskQueueService],
  controllers: [TasksController],
  exports: [TaskQueueService]
})
export class QueueModule {}
