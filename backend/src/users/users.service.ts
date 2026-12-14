import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { HitlLevel } from "../common/types";
import { User, UserDocument } from "./schemas/user.schema";

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private readonly userModel: Model<UserDocument>) {}

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.toLowerCase().trim() }).exec();
  }

  async findById(userId: string): Promise<UserDocument> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) throw new NotFoundException("User not found");
    return user;
  }

  async createUser(params: { email: string; passwordHash: string; name?: string }): Promise<UserDocument> {
    const created = new this.userModel({
      email: params.email.toLowerCase().trim(),
      passwordHash: params.passwordHash,
      name: params.name || "VoiceAgent User"
    });
    return created.save();
  }

  async updatePreferences(
    userId: string,
    patch: Partial<Pick<User, "hitlLevel" | "alwaysListenEnabled" | "subscriptionPlan" | "name">>
  ): Promise<UserDocument> {
    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: patch }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException("User not found");
    return updated;
  }

  async getHitlLevel(userId: string): Promise<HitlLevel> {
    const user = await this.findById(userId);
    return user.hitlLevel ?? HitlLevel.BALANCED;
  }
}
