/* Line icons from the design file, drawn in the current text colour. */

export function IconHistory() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.67V8l2 1.33" />
    </svg>
  );
}

export function IconSettings() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6 2h4l.67 2 2 1v2L14 8l-1.33 1v2l-2 1L10 14H6l-.67-2-2-1V9L2 8l1.33-1V5l2-1L6 2Z" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  );
}

/** Tuck back to the screen edge. Points toward the side the tab lives on. */
export function IconCollapse() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.33 2.67v10.66M6.67 8h6.66M9.33 10.67 6.67 8l2.66-2.67" />
    </svg>
  );
}

export function IconExpand() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M12.67 6.67V3.33H9.33M12.67 3.33l-4 4M3.33 9.33v3.34h3.34M3.33 12.67l4-4" />
    </svg>
  );
}

export function IconBack() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M9.33 4 5.33 8l4 4" />
    </svg>
  );
}

export function IconDown() {
  return (
    <svg className="icon-down" viewBox="0 0 11 11" aria-hidden="true">
      <path d="M2.75 4.13 5.5 6.88l2.75-2.75" />
    </svg>
  );
}

export function IconChevron() {
  return (
    <svg className="icon-chevron" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6.67 4 10.67 8l-4 4" />
    </svg>
  );
}
