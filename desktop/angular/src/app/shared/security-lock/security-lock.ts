import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, Input, OnInit, inject } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { SecurityLevel } from "@safing/portmaster-api";
import { TranslateService } from "@ngx-translate/core";
import { StatusService, ModuleStateType, GetModuleState, ControlPauseStateData, CoreStatus } from "src/app/services";
import { fadeInAnimation, fadeOutAnimation } from "../animations";

interface SecurityOption {
  level: SecurityLevel;
  displayText: string;
  class: string;
  subText?: string;
}

@Component({
  selector: 'app-security-lock',
  templateUrl: './security-lock.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./security-lock.scss'],
  animations: [
    fadeInAnimation,
    fadeOutAnimation
  ]
})
export class SecurityLockComponent implements OnInit {
  private destroyRef = inject(DestroyRef);
  private translate = inject(TranslateService);

  /** The latest core status, kept to re-render the text on language changes. */
  private latestStatus: CoreStatus | null = null;

  lockLevel: SecurityOption | null = null;

  /** The display mode for the security lock */
  @Input()
  mode: 'small' | 'full' = 'full'

  constructor(
    private statusService: StatusService,
    private cdr: ChangeDetectorRef,
  ) { }

  ngOnInit(): void {
    this.statusService.status$.subscribe(status => {
      this.latestStatus = status;
      this.updateLockLevel(status);
    });

    // The text of the lock is translated imperatively, so it has to be
    // rebuilt when the user switches the interface language.
    this.translate.onLangChange
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.latestStatus) {
          this.updateLockLevel(this.latestStatus);
        }
      });
  }

  /** Maps the core status to a lock level with translated texts. */
  private updateLockLevel(status: CoreStatus) {
    // By default the lock is green and we are "Secure"
    this.lockLevel = {
      level: SecurityLevel.Normal,
      class: 'text-green-300',
      displayText: this.translate.instant('security.secure'),
    }

    // update the shield depending on the worst state.
    switch (status.WorstState.Type) {
      case ModuleStateType.Warning:
        this.lockLevel = {
          level: SecurityLevel.High,
          class: 'text-yellow-300',
          displayText: this.translate.instant('security.warning')
        }
        break;
      case ModuleStateType.Error:
        this.lockLevel = {
          level: SecurityLevel.Extreme,
          class: 'text-red-300',
          displayText: this.translate.instant('security.critical')
        }
        break;
    }

    // Checking for Control:Paused state
    const pausedState = GetModuleState(status, 'Control', 'control:paused');
    if (pausedState?.Data) {
      const pauseData = pausedState.Data as ControlPauseStateData;
      if (pauseData.Interception === true) {
        this.lockLevel.displayText = this.translate.instant('security.insecurePaused');
      } else if (pauseData.SPN === true) {
        this.lockLevel.displayText = this.translate.instant('security.secureSpnPaused');
      }
    }

    this.cdr.markForCheck();
  }
}
