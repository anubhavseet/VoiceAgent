import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { UserProfile, UserProfileDocument } from "./schemas/user-profile.schema";

export interface UpdateProfileInput {
  fullName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  resumeSummary?: string;
  customFields?: Record<string, string>;
}

@Injectable()
export class ProfileService {
  constructor(
    @InjectModel(UserProfile.name) private readonly profileModel: Model<UserProfileDocument>
  ) {}

  async getOrCreateProfile(userId: string): Promise<UserProfileDocument> {
    const oid = new Types.ObjectId(userId);
    let profile = await this.profileModel.findOne({ userId: oid }).exec();
    if (!profile) {
      profile = await this.profileModel.create({ userId: oid });
    }
    return profile;
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<UserProfileDocument> {
    const oid = new Types.ObjectId(userId);
    const updated = await this.profileModel
      .findOneAndUpdate(
        { userId: oid },
        { $set: input },
        { new: true, upsert: true }
      )
      .exec();
    return updated;
  }

  /**
   * Returns a flat key-value dictionary of non-empty user fields so the
   * form-filling action can map DOM inputs without exposing empty placeholders.
   */
  async getFormFillContext(userId: string): Promise<Record<string, string>> {
    const profile = await this.getOrCreateProfile(userId);
    const base: Record<string, string> = {
      fullName: profile.fullName,
      email: profile.email,
      phone: profile.phone,
      address: profile.address,
      city: profile.city,
      country: profile.country,
      linkedinUrl: profile.linkedinUrl,
      githubUrl: profile.githubUrl,
      portfolioUrl: profile.portfolioUrl,
      resumeSummary: profile.resumeSummary
    };

    const result: Record<string, string> = {};
    for (const [k, v] of Object.entries(base)) {
      if (v && v.trim()) result[k] = v.trim();
    }
    if (profile.customFields) {
      for (const [k, v] of profile.customFields.entries()) {
        if (v && v.trim()) result[k] = v.trim();
      }
    }
    return result;
  }
}
