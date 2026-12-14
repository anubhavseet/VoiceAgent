import { Body, Controller, Get, Patch, Post, Request, UseGuards } from "@nestjs/common";
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from "class-validator";
import { HitlLevel } from "../common/types";
import { UsersService } from "../users/users.service";
import { AuthService } from "./auth.service";
import { JwtAuthGuard } from "./jwt-auth.guard";

class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsOptional()
  @IsString()
  name?: string;
}

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;
}

class UpdatePreferencesDto {
  @IsOptional()
  @IsEnum(HitlLevel)
  hitlLevel?: HitlLevel;

  @IsOptional()
  @IsBoolean()
  alwaysListenEnabled?: boolean;

  @IsOptional()
  @IsString()
  name?: string;
}

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService
  ) {}

  @Post("register")
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto.email, dto.password, dto.name);
  }

  @Post("login")
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  @UseGuards(JwtAuthGuard)
  @Get("me")
  async me(@Request() req: { user: { userId: string } }) {
    const user = await this.usersService.findById(req.user.userId);
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      hitlLevel: user.hitlLevel,
      subscriptionPlan: user.subscriptionPlan,
      alwaysListenEnabled: user.alwaysListenEnabled
    };
  }

  @UseGuards(JwtAuthGuard)
  @Patch("preferences")
  async updatePreferences(
    @Request() req: { user: { userId: string } },
    @Body() dto: UpdatePreferencesDto
  ) {
    const updated = await this.usersService.updatePreferences(req.user.userId, dto);
    return {
      id: updated.id,
      hitlLevel: updated.hitlLevel,
      alwaysListenEnabled: updated.alwaysListenEnabled,
      name: updated.name
    };
  }
}
