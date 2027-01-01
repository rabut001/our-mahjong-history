export const fieldClass =
  "mt-1 w-full rounded-ui border border-line bg-field px-3 py-2 text-base text-ink disabled:bg-page disabled:text-muted";
export const searchFieldClass =
  "w-full rounded-ui border border-line bg-field px-3 py-2 text-base text-ink";
export const textareaClass =
  "mt-1 w-full min-h-[5.5rem] resize-y rounded-ui border border-line bg-field px-3 py-2 text-base leading-6 text-ink disabled:bg-page disabled:text-muted";
export const TEXTAREA_ROWS = 3;
export const labelClass = "block text-sm";
export const gridLabelClass =
  "flex items-center text-xs leading-tight text-muted wrap-anywhere";
export const cellInputClass =
  "w-full min-w-0 rounded-ui border border-line bg-field px-0.5 py-1 text-center text-sm tabular-nums disabled:border-transparent disabled:bg-transparent disabled:text-muted";
export const cellSelectClass =
  "w-full min-w-0 rounded-ui border border-line bg-field px-0 py-1 text-center text-xs";
export const cellTitleClass =
  "w-full min-w-0 rounded-ui border border-line bg-field px-0.5 py-1 text-xs";
export const rowTitleClass = "text-sm font-medium";
export const pressableClass =
  "shadow-[0_1px_1px_rgb(26_46_36/0.16)] active:translate-y-px active:shadow-none disabled:translate-y-0 disabled:shadow-none";
export const pressableStrongClass =
  "shadow-[0_1px_1px_rgb(26_46_36/0.28)] active:translate-y-px active:shadow-none disabled:translate-y-0 disabled:shadow-none";
export const compactButtonClass = `inline-flex shrink-0 items-center justify-center rounded-ui border border-ink px-3 py-1 text-sm disabled:border-line disabled:text-muted ${pressableClass}`;
export const headerIconButtonClass = `inline-flex h-header-icon w-header-icon shrink-0 items-center justify-center rounded-ui border border-ink ${pressableClass}`;
export const blockButtonClass = `block w-full rounded-ui border border-accent bg-accent px-4 py-3 text-center text-sm text-accent-fg ${pressableStrongClass}`;
export const outlineBlockButtonClass = `block w-full rounded-ui border border-accent bg-transparent px-4 py-3 text-center text-sm text-accent disabled:text-muted ${pressableClass}`;
export const outlineBlockButtonClassSm = `block w-full rounded-ui border border-accent bg-transparent px-4 py-2 text-center text-sm text-accent disabled:text-muted ${pressableClass}`;
