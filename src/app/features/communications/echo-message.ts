// Adapted from BuilderKit Echo ui/message/message.ts.
import { Directive, input } from '@angular/core';

@Directive({
  selector: '[buiMessage]',
  standalone: true,
  host: {
    '[attr.data-slot]': '"bui-message"',
    '[attr.data-align]': 'align()',
  },
})
export class BuiMessage {
  readonly align = input<'start' | 'end'>('start');
}

@Directive({
  selector: '[buiMessageBubble]',
  standalone: true,
  host: { 'data-slot': 'bui-message-bubble' },
})
export class BuiMessageBubble {}
