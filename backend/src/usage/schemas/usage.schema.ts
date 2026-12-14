import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";

export type UsageRecordDocument = HydratedDocument<UsageRecord>;

@Schema({ timestamps: true })
export class UsageRecord {
  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  userId: Types.ObjectId;

  /** Billing period key in YYYY-MM format (e.g. "2026-12"). */
  @Prop({ required: true })
  period: string;

  @Prop({ default: 0 })
  tasksExecuted: number;

  @Prop({ default: 0 })
  llmTokensUsed: number;

  @Prop({ default: 0 })
  voiceSecondsUsed: number;
}

export const UsageRecordSchema = SchemaFactory.createForClass(UsageRecord);
UsageRecordSchema.index({ userId: 1, period: 1 }, { unique: true });
