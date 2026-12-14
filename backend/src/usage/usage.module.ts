import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { UsersModule } from "../users/users.module";
import { UsageRecord, UsageRecordSchema } from "./schemas/usage.schema";
import { UsageController } from "./usage.controller";
import { UsageService } from "./usage.service";

@Module({
  imports: [
    MongooseModule.forFeature([{ name: UsageRecord.name, schema: UsageRecordSchema }]),
    UsersModule
  ],
  providers: [UsageService],
  controllers: [UsageController],
  exports: [UsageService]
})
export class UsageModule {}
