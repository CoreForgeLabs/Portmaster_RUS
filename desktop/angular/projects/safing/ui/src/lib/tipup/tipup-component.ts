import { ChangeDetectionStrategy, Component, Inject, OnInit } from "@angular/core";
import { TranslateService } from "@ngx-translate/core";
import { SfngDialogRef, SFNG_DIALOG_REF } from "../dialog";
import { SfngTipUpService } from "./tipup";
import { ActionRunner, Button, SFNG_TIP_UP_ACTION_RUNNER, TipUp } from './translations';
import { TIPUP_TOKEN } from "./utils";

@Component({
  selector: 'sfng-tipup-container',
  templateUrl: './tipup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SfngTipUpComponent implements OnInit, TipUp<any> {
  title: string = 'N/A';
  content: string = 'N/A';
  nextKey?: string;
  buttons?: Button<any>[];
  url?: string;
  /** Fallback text for the link, replaced by the translated version in ngOnInit(). */
  urlText: string = 'Read More';

  constructor(
    @Inject(TIPUP_TOKEN) public readonly token: string,
    @Inject(SFNG_DIALOG_REF) private readonly dialogRef: SfngDialogRef<SfngTipUpComponent>,
    @Inject(SFNG_TIP_UP_ACTION_RUNNER) private runner: ActionRunner<any>,
    private tipupService: SfngTipUpService,
    private translate: TranslateService,
  ) { }

  ngOnInit() {
    // The link text has a sensible English default that is replaced by the
    // translated version if a translation is available.
    this.urlText = this.translateOrDefault('ui.tipup.readMore', this.urlText);

    const doc = this.tipupService.getTipUp(this.token);
    if (!!doc) {
      Object.assign(this, doc);
      this.urlText = doc.urlText || this.translateOrDefault('ui.tipup.readMore', 'Read More');
    }
  }

  /** Returns the translation of `key` or `fallback` if there is none. */
  private translateOrDefault(key: string, fallback: string): string {
    const translated = this.translate.instant(key);
    return !!translated && translated !== key ? translated : fallback;
  }

  async next() {
    if (!this.nextKey) {
      return;
    }

    this.tipupService.open(this.nextKey);
    this.dialogRef.close();
  }

  async runAction(btn: Button<any>) {
    await this.runner.performAction(btn.action);

    // if we have a nextKey for the button but do not do in-app
    // routing we should be able to open the next tipup as soon
    // as the action finished
    if (!!btn.nextKey) {
      this.tipupService.waitFor(btn.nextKey!)
        .subscribe({
          next: () => {
            this.dialogRef.close();
            this.tipupService.open(btn.nextKey!);
          },
          error: console.error
        })
    } else {
      this.close();
    }
  }

  close() {
    this.dialogRef.close();
  }
}
