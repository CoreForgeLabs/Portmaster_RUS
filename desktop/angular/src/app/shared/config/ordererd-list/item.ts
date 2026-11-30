import { coerceBooleanProperty } from '@angular/cdk/coercion';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { SfngDialogService } from '@safing/ui';
import { take } from 'rxjs/operators';
import { DirBrowserComponent } from '../dir-browser/dir-browser.component';

@Component({
  selector: 'app-ordered-list-item',
  templateUrl: './item.html',
  styleUrls: ['./item.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderedListItemComponent implements OnInit {
  @Input()
  set readonly(v: any) {
    this._readonly = coerceBooleanProperty(v);
  }
  get readonly() {
    return this._readonly;
  }
  private _readonly = false;

  @Input()
  set value(v: string) {
    this._value = v;
    this._savedValue = v;
  }
  get value() {
    return this._value;
  }
  _value = '';

  private _savedValue = '';

  @Output()
  readonly valueChange = new EventEmitter<string>();

  @Output()
  readonly delete = new EventEmitter<void>();

  @Input()
  set edit(v: any) {
    this._edit = coerceBooleanProperty(v);
  }
  get edit() {
    return this._edit;
  }
  _edit = false;

  @Output()
  readonly editChange = new EventEmitter<boolean>();

  /**
   * If true a "browse" button is shown next to the input field that opens
   * the folder picker dialog and fills in the selected path.
   */
  @Input()
  set browse(v: any) {
    this._browse = coerceBooleanProperty(v);
  }
  get browse() {
    return this._browse;
  }
  _browse = false;

  ngOnInit() {
    if (this._value === '' && this._savedValue === '') {
      this.edit = true;
    }
  }

  toggleEdit() {
    const wasEdit = this._edit;
    this._edit = !wasEdit;
    this.editChange.next(this._edit);

    if (!wasEdit) {
      return;
    }

    if (this._value !== this._savedValue) {
      this._value = this._value.trim()

      this.valueChange.next(this.value);
      this._savedValue = this._value;
    }
    this.changeDetectorRef.markForCheck();
  }

  reset() {
    if (this._edit) {
      if (this._value !== '' || this._savedValue !== '') {
        this._value = this._savedValue;
        this.changeDetectorRef.markForCheck();
        return;
      }
    }

    this.delete.next();
  }

  /** Opens the folder picker and stores the selected path in this entry. */
  openBrowser() {
    const dialogRef = this.dialog.create(DirBrowserComponent, {
      data: { path: this._value.trim() },
      autoclose: false,
    });

    dialogRef.onClose
      .pipe(take(1))
      .subscribe(path => {
        if (!path) {
          return;
        }

        this._value = path;
        // make sure the new value is saved even if the entry is still in edit mode
        this._savedValue = path;
        this.valueChange.next(path);
        this.changeDetectorRef.markForCheck();
      });
  }

  constructor(
    private changeDetectorRef: ChangeDetectorRef,
    private dialog: SfngDialogService,
  ) { }
}
