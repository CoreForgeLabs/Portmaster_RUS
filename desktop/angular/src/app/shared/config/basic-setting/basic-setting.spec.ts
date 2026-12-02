import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { SfngSelectModule, SfngToggleSwitchModule } from '@safing/ui';
import { BasicSettingComponent } from './basic-setting';

/** A setting as the core delivers it: the unit is what the suffix position needs. */
function numberSetting(withUnit = true): any {
  const setting: any = {
    Key: 'core/testNumber',
    Name: 'Test number',
    Description: 'Only used by the tests.',
    ValueType: 'number',
    DefaultValue: 42,
    Annotations: {},
  };

  if (withUnit) {
    // see WellKnown.Unit
    setting.Annotations['safing/portbase:ui:unit'] = '%';
  }

  return setting;
}

@Component({
  template: '<app-basic-setting [setting]="setting"></app-basic-setting>',
})
class HostComponent {
  setting = numberSetting();
}

describe('BasicSettingComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let component: BasicSettingComponent<any>;

  /** The suffix that shows the unit of the setting. */
  function suffix(): HTMLElement | null {
    return fixture.nativeElement.querySelector('.suffix');
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [HostComponent, BasicSettingComponent],
      imports: [FormsModule, SfngSelectModule, SfngToggleSwitchModule],
    }).compileComponents();

    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    component = fixture.debugElement.query(By.directive(BasicSettingComponent)).componentInstance;
  });

  it('positions the unit suffix behind the value', () => {
    component.writeValue(42);
    fixture.detectChanges();

    const element = suffix();
    expect(element).withContext('the unit of the setting is rendered').not.toBeNull();

    // The node before the suffix is not the input but the comment of the "*ngIf"
    // of the template: getComputedStyle() throws for a comment, which made every
    // check of the component throw and left the position unset.
    const start = (element as HTMLElement).style.insetInlineStart;
    expect(start).toMatch(/^\d+(\.\d+)?px$/);
    expect(parseFloat(start)).toBeGreaterThan(0);
  });

  it('updates the position when the value becomes wider', () => {
    component.writeValue(1);
    fixture.detectChanges();
    const narrow = parseFloat((suffix() as HTMLElement).style.insetInlineStart);

    component.writeValue(123456);
    fixture.detectChanges();
    const wide = parseFloat((suffix() as HTMLElement).style.insetInlineStart);

    expect(wide).toBeGreaterThan(narrow);
  });

  it('does not render a suffix for a setting without a unit', () => {
    component.setting = numberSetting(false);
    fixture.detectChanges();

    component.writeValue(42);
    fixture.detectChanges();

    expect(suffix()).toBeNull();
  });
});
