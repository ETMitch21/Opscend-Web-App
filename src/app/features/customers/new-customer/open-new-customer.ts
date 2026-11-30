import { MatDialog } from '@angular/material/dialog';
import { NewCustomer } from './new-customer';

export function openNewCustomer(dialog: MatDialog, data?: { name?: string | null; email?: string | null; phone?: string | null }) {
  return dialog.open<NewCustomer, typeof data, boolean>(NewCustomer, {
    data, panelClass: 'ops-new-customer-panel', exitAnimationDuration: 180, width: '400px', maxWidth: '100vw',
    height: '100dvh', maxHeight: '100dvh', position: { right: '0', top: '0' },
    ariaLabelledBy: 'ops-new-customer-title', enterAnimationDuration: 220, disableClose: true, autoFocus: 'first-tabbable',
  });
}
