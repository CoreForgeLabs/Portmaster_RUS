import { animate, query, stagger, style, transition, trigger } from '@angular/animations';

export const fadeInAnimation = trigger(
  'fadeIn',
  [
    transition(
      ':enter',
      [
        style({ opacity: 0, transform: 'translateY(-5px)' }),
        animate('120ms cubic-bezier(0, 0, 0.2, 1)',
          style({ opacity: 1, transform: 'translateY(0px)' }))
      ]
    ),
  ]
);

export const fadeOutAnimation = trigger(
  'fadeOut',
  [
    transition(
      ':leave',
      [
        style({ opacity: 1, transform: 'translateY(0px)' }),
        animate('120ms cubic-bezier(0, 0, 0.2, 1)',
          style({ opacity: 0, transform: 'translateY(-5px)' }))
      ]
    ),
  ]
);

export const fadeInListAnimation = trigger(
  'fadeInList',
  [
    transition(':enter, * => 0, * => -1', []),
    transition(':increment', [
      query(':enter', [
        style({ opacity: 0 }),
        stagger(5, [
          animate('300ms ease-out', style({ opacity: 1 })),
        ]),
      ], { optional: true })
    ]),
  ]
)

// NOTE: the slide animations below move along the inline axis. The multiplier
// --dir-sign (1 for LTR, -1 for RTL; defined in src/styles.scss) keeps the
// motion direction correct for both writing directions.
export const moveInOutLeftAnimation = trigger(
  'moveInOutLeft',
  [
    transition(
      ':enter',
      [
        style({ opacity: 0, transform: 'translateX(calc(-100% * var(--dir-sign, 1)))' }),
        animate('.1s ease-in',
          style({ opacity: 1, transform: 'translateX(0%)' }))
      ]
    ),
    transition(
      ':leave',
      [
        style({ opacity: 1, 'z-index': -100 }),
        animate('.1s ease-out',
          style({ opacity: 0, transform: 'translateX(calc(-100% * var(--dir-sign, 1)))' }))
      ]
    )
  ]
)


export const moveInOutAnimation = trigger(
  'moveInOut',
  [
    transition(
      ':enter',
      [
        style({ opacity: 0, transform: 'translateX(calc(100% * var(--dir-sign, 1)))' }),
        animate('.2s ease-in',
          style({ opacity: 1, transform: 'translateX(0%)' }))
      ]
    ),
    transition(
      ':leave',
      [
        style({ opacity: 1 }),
        animate('.2s ease-out',
          style({ opacity: 0, transform: 'translateX(calc(100% * var(--dir-sign, 1)))' }))
      ]
    )
  ]
)

export const moveInOutListAnimation = trigger(
  'moveInOutList',
  [
    transition(':enter, * => 0, * => -1', []),
    transition(':increment', [
      query(':enter', [
        style({ opacity: 0, transform: 'translateX(calc(100% * var(--dir-sign, 1)))' }),
        stagger(50, [
          animate('200ms ease-out', style({ opacity: 1, transform: 'translateX(0%)' })),
        ]),
      ], { optional: true })
    ]),
    transition(':decrement', [
      query(':leave', [
        stagger(-50, [
          animate('200ms ease-out', style({ opacity: 0, transform: 'translateX(calc(100% * var(--dir-sign, 1)))' })),
        ]),
      ], { optional: true })
    ]),
  ]
)
