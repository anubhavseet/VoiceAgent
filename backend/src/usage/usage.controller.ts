import { Body, Controller, Get, Post, Request, UseGuards } from "@nestjs/common";
import { IsIn } from "class-validator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { UsersService } from "../users/users.service";
import { UsageService } from "./usage.service";

class UpgradePlanDto {
  @IsIn(["free", "pro"])
  plan: "free" | "pro";
}

@UseGuards(JwtAuthGuard)
@Controller("usage")
export class UsageController {
  constructor(
    private readonly usageService: UsageService,
    private readonly usersService: UsersService
  ) {}

  @Get()
  getSummary(@Request() req: { user: { userId: string } }) {
    return this.usageService.getMonthlySummary(req.user.userId);
  }

  @Post("plan")
  async switchPlan(
    @Request() req: { user: { userId: string } },
    @Body() dto: UpgradePlanDto
  ) {
    await this.usersService.updatePreferences(req.user.userId, {
      subscriptionPlan: dto.plan
    });
    return this.usageService.getMonthlySummary(req.user.userId);
  }
}
