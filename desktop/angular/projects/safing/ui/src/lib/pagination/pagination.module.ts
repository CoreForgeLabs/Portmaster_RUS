import { CommonModule } from "@angular/common";
import { NgModule } from "@angular/core";
import { TranslateModule } from "@ngx-translate/core";
import { SfngPaginationContentDirective } from ".";
import { SfngPaginationWrapperComponent } from "./pagination";

@NgModule({
  imports: [
    CommonModule,
    TranslateModule,
  ],
  declarations: [
    SfngPaginationContentDirective,
    SfngPaginationWrapperComponent,
  ],
  exports: [
    SfngPaginationContentDirective,
    SfngPaginationWrapperComponent,
  ],
})
export class SfngPaginationModule { }
