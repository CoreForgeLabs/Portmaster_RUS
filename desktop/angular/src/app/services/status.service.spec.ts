import { TestBed } from '@angular/core/testing';
import { PortapiService } from '@safing/portmaster-api';
import { EMPTY } from 'rxjs';

import { StatusService } from './status.service';

describe('StatusService', () => {
  let service: StatusService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        // StatusService starts watching "runtime:system/status" while it is created
        { provide: PortapiService, useValue: { qsub: () => EMPTY } },
      ],
    });
    service = TestBed.inject(StatusService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
