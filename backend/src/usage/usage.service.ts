import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { UsersService } from "../users/users.service";
import { UsageRecord, UsageRecordDocument } from "./schemas/usage.schema";

export const PLAN_LIMITS = {
  free: {
    maxTasksPerMonth: 100,
    maxVoiceSecondsPerMonth: 1800, // 30 mins
    maxParallelTasks: 2
  },
  pro: {
    maxTasksPerMonth: 5000,
    maxVoiceSecondsPerMonth: 36000, // 10 hours
    maxParallelTasks: 5
  }
} as const;

@Injectable()
export class UsageService {
  constructor(
    @InjectModel(UsageRecord.name) private readonly usageModel: Model<UsageRecordDocument>,
    private readonly usersService: UsersService
  ) {}

  private currentPeriod(): string {
    return new Date().toISOString().slice(0, 7);
  }

  async getMonthlySummary(userId: string) {
    const user = await this.usersService.findById(userId);
    const period = this.currentPeriod();
    const oid = new Types.ObjectId(userId);

    let record = await this.usageModel.findOne({ userId: oid, period }).exec();
    if (!record) {
      record = await this.usageModel.create({ userId: oid, period });
    }

    const plan = user.subscriptionPlan || "free";
    return {
      period,
      plan,
      limits: PLAN_LIMITS[plan],
      usage: {
        tasksExecuted: record.tasksExecuted,
        llmTokensUsed: record.llmTokensUsed,
        voiceSecondsUsed: record.voiceSecondsUsed
      }
    };
  }

  async incrementUsage(
    userId: string,
    delta: { tasksExecuted?: number; llmTokensUsed?: number; voiceSecondsUsed?: number }
  ) {
    const oid = new Types.ObjectId(userId);
    const period = this.currentPeriod();
    await this.usageModel
      .findOneAndUpdate(
        { userId: oid, period },
        {
          $inc: {
            tasksExecuted: delta.tasksExecuted || 0,
            llmTokensUsed: delta.llmTokensUsed || 0,
            voiceSecondsUsed: delta.voiceSecondsUsed || 0
          }
        },
        { upsert: true, new: true }
      )
      .exec();
  }
}
