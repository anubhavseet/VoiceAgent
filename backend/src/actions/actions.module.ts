import { Module } from "@nestjs/common";
import { ProfileModule } from "../profile/profile.module";
import { ClickAction } from "./click.action";
import { ExtractDataAction } from "./extract-data.action";
import { ExtractLinksAction } from "./extract-links.action";
import { FillFormAction } from "./fill-form.action";
import { HitlGateService } from "./hitl-gate.service";
import { NavigateAction } from "./navigate.action";
import { ScrollAction } from "./scroll.action";
import { TypeAction } from "./type.action";

@Module({
  imports: [ProfileModule],
  providers: [
    HitlGateService,
    NavigateAction,
    ClickAction,
    TypeAction,
    FillFormAction,
    ScrollAction,
    ExtractDataAction,
    ExtractLinksAction
  ],
  exports: [
    HitlGateService,
    NavigateAction,
    ClickAction,
    TypeAction,
    FillFormAction,
    ScrollAction,
    ExtractDataAction,
    ExtractLinksAction
  ]
})
export class ActionsModule {}
