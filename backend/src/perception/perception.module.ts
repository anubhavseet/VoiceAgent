import { Module } from "@nestjs/common";
import { JevClassifierService } from "./jev-classifier.service";

@Module({
  providers: [JevClassifierService],
  exports: [JevClassifierService]
})
export class PerceptionModule {}
