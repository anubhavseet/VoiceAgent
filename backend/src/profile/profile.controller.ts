import { Body, Controller, Get, Put, Request, UseGuards } from "@nestjs/common";
import { IsObject, IsOptional, IsString } from "class-validator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ProfileService } from "./profile.service";

class UpdateProfileDto {
  @IsOptional() @IsString() fullName?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() linkedinUrl?: string;
  @IsOptional() @IsString() githubUrl?: string;
  @IsOptional() @IsString() portfolioUrl?: string;
  @IsOptional() @IsString() resumeSummary?: string;
  @IsOptional() @IsObject() customFields?: Record<string, string>;
}

@UseGuards(JwtAuthGuard)
@Controller("profile")
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  getProfile(@Request() req: { user: { userId: string } }) {
    return this.profileService.getOrCreateProfile(req.user.userId);
  }

  @Put()
  updateProfile(
    @Request() req: { user: { userId: string } },
    @Body() dto: UpdateProfileDto
  ) {
    return this.profileService.updateProfile(req.user.userId, dto);
  }
}
