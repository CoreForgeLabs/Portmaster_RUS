import { Overlay } from '@angular/cdk/overlay';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { PortapiService } from '@safing/portmaster-api';
import { OverlayStepper, SfngDialogService } from '@safing/ui';
import { EMPTY } from 'rxjs';

import { AppComponent } from './app.component';
import { INTEGRATION_SERVICE } from './integration';
import { UIStateService } from './services';
import { ExitService } from './shared/exit-screen';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RouterTestingModule,
        NoopAnimationsModule,
      ],
      declarations: [
        AppComponent
      ],
      providers: [
        // the component only reads connected$ while it is created
        { provide: PortapiService, useValue: { connected$: EMPTY } },
        { provide: INTEGRATION_SERVICE, useValue: {} },
        { provide: ExitService, useValue: { showOverlay$: EMPTY } },
        { provide: OverlayStepper, useValue: {} },
        { provide: SfngDialogService, useValue: { create: () => ({}) } },
        { provide: Overlay, useValue: {} },
        { provide: UIStateService, useValue: {} },
      ],
    })
      // The real template is the whole application shell (side dash, intro,
      // netquery overlay, ...). These two tests only cover the component class,
      // so the view is replaced by the minimum it needs: the static ViewChild.
      .overrideComponent(AppComponent, {
        set: {
          template: '<div #mainContent></div>',
          styleUrls: [],
        },
      })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have as title 'portmaster'`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('portmaster');
  });
});
