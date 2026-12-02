import { ChangeDetectionStrategy, Component, Inject, TemplateRef, ViewChild, inject } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { Step, StepRef, STEP_REF } from "@safing/ui";
import { of } from "rxjs";

@Component({
  templateUrl: './step-1-welcome.html',
  styleUrls: ['../step.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Step1WelcomeComponent implements Step {
  private translate = inject(TranslateService);

  validChange = of(true)

  /** The label of the primary button, see overlay-stepper-container. */
  get nextButtonLabel(): string {
    return this.translate.instant('intro.step1.quickSetup');
  }

  @ViewChild('buttonTemplate', { static: true })
  buttonTemplate!: TemplateRef<any>;

  constructor(
    @Inject(STEP_REF) public stepRef: StepRef<void>,
  ) { }
}

