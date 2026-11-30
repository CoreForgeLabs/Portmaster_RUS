import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { DirBrowserComponent } from './dir-browser.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    TranslateModule,
  ],
  declarations: [
    DirBrowserComponent,
  ],
  exports: [
    DirBrowserComponent,
  ],
})
export class DirBrowserModule { }
