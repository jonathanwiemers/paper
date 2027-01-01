/** A slider that is sent once, when the finger lets go. aim is the value under the finger, or null. */
export function slide(
  r: HTMLInputElement,
  o: { aim(v: number | null): void; draw(): void; go(v: number): void },
): void {
  let held = false;
  r.oninput = () => {
    held = true;
    o.aim(+r.value);
    o.draw();
  };
  r.onchange = () => {
    held = false;
    o.aim(null);
    o.go(+r.value);
  };
  /* Some browsers send no change when the finger returns to where it began. */
  r.onpointerup = r.onpointercancel = () =>
    setTimeout(() => {
      if (!held) return;
      held = false;
      o.aim(null);
      o.draw();
    }, 80);
}
