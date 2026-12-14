import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";

export type UserProfileDocument = HydratedDocument<UserProfile>;

/**
 * User-level data vault used exclusively by form-filling actions.
 * Keeping this in its own collection allows users to manage personal,
 * professional, and custom key-value fields from the Web Dashboard.
 */
@Schema({ timestamps: true })
export class UserProfile {
  @Prop({ type: Types.ObjectId, ref: "User", required: true, unique: true })
  userId: Types.ObjectId;

  @Prop({ default: "" })
  fullName: string;

  @Prop({ default: "" })
  email: string;

  @Prop({ default: "" })
  phone: string;

  @Prop({ default: "" })
  address: string;

  @Prop({ default: "" })
  city: string;

  @Prop({ default: "" })
  country: string;

  @Prop({ default: "" })
  linkedinUrl: string;

  @Prop({ default: "" })
  githubUrl: string;

  @Prop({ default: "" })
  portfolioUrl: string;

  @Prop({ default: "" })
  resumeSummary: string;

  @Prop({ type: Map, of: String, default: {} })
  customFields: Map<string, string>;
}

export const UserProfileSchema = SchemaFactory.createForClass(UserProfile);
