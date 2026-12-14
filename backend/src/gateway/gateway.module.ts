import { Module } from "@nestjs/common";
import { ActionsModule } from "../actions/actions.module";
import { AuthModule } from "../auth/auth.module";
import { AgentGateway } from "./agent.gateway";

@Module({
  imports: [AuthModule, ActionsModule],
  providers: [AgentGateway],
  exports: [AgentGateway]
})
export class GatewayModule {}
