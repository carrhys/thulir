/**
 * Lets a phone's Back button close the open sheet instead of leaving the page.
 * One extra history entry stands in for however many sheets are open.
 */
type Entry = { back: () => void };
const open: Entry[] = [];
const MARK = 'thulirSheet';
const marked = () => typeof history !== 'undefined' && !!(history.state as Record<string, unknown> | null)?.[MARK];
const mark = () => { if (!marked()) history.pushState({ [MARK]: true }, ''); };

/** Going back ourselves must not look like the person pressing Back. */
let leaving: (() => void) | null = null;
let listening = false;

function onPop() {
  if (leaving) {
    leaving();
    leaving = null;
    // A sheet may have opened while the old entry was on its way out.
    if (open.length) mark();
    return;
  }
  const top = open.at(-1);
  if (!top || marked()) return;
  top.back();
  // It may have stayed open to ask about unsent work, or have another sheet under it.
  setTimeout(() => { if (open.length) mark(); });
}

/** Takes the extra entry away, so the next Back leaves the page as usual. */
export function dropSheetEntry(): Promise<void> {
  if (!marked() || leaving) return Promise.resolve();
  return new Promise((done) => {
    leaving = done;
    history.back();
  });
}

export function sheetOpened(back: () => void): () => void {
  if (!listening) {
    listening = true;
    addEventListener('popstate', onPop);
  }
  const entry = { back };
  open.push(entry);
  if (!leaving) mark();
  return () => {
    open.splice(open.indexOf(entry), 1);
    // One sheet often hands over to the next, so look again once that has happened.
    setTimeout(() => { if (!open.length) void dropSheetEntry(); });
  };
}
