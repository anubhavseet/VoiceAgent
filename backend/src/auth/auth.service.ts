import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { UserDocument } from "../users/schemas/user.schema";
import { UsersService } from "../users/users.service";

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService
  ) {}

  async register(email: string, password: string, name?: string) {
    const existing = await this.usersService.findByEmail(email);
    if (existing) {
      throw new ConflictException("An account with this email already exists");
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.usersService.createUser({ email, passwordHash, name });
    return this.buildAuthResponse(user);
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException("Invalid email or password");
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Invalid email or password");
    }
    return this.buildAuthResponse(user);
  }

  private buildAuthResponse(user: UserDocument) {
    const userId = String(user._id);
    const accessToken = this.jwtService.sign({ sub: userId, email: user.email });
    return {
      accessToken,
      user: {
        id: userId,
        email: user.email,
        name: user.name,
        hitlLevel: user.hitlLevel,
        subscriptionPlan: user.subscriptionPlan,
        alwaysListenEnabled: user.alwaysListenEnabled
      }
    };
  }
}
