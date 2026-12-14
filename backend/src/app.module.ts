import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { ActionsModule } from "./actions/actions.module";
import { AuthModule } from "./auth/auth.module";
import { GatewayModule } from "./gateway/gateway.module";
import { PerceptionModule } from "./perception/perception.module";
import { ProfileModule } from "./profile/profile.module";
import { QueueModule } from "./queue/queue.module";
import { UsageModule } from "./usage/usage.module";
import { UsersModule } from "./users/users.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>("MONGODB_URI") || "mongodb://localhost:27017/voice_agent"
      })
    }),
    UsersModule,
    AuthModule,
    ProfileModule,
    UsageModule,
    PerceptionModule,
    ActionsModule,
    GatewayModule,
    QueueModule
  ]
})
export class AppModule {}
