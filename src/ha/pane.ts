/* Pane: one popup at a time, in the top layer of the page. It unfolds from the key that asked for it. */
import { fold, last, unfold } from "../kit/motion";
import { html } from "./html";
import { sheets } from "./style";

export interface Pane {
  readonly body: HTMLElement;
  readonly open: boolean;
  /** Without a connection the body shows its last values and cannot be used. */
  offline(off: boolean): void;
  close(): void;
}
export interface PaneOptions {
  title: string;
  small?: boolean;
  /** Fills the body. Updates later are up to the card that opened it. */
  build?(body: HTMLElement): void;
  keys: [name: string, run: (() => void) | null][];
}
class PaperPane extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).adoptedStyleSheets = sheets;
  }
}
customElements.define("paper-pane", PaperPane);

let current: Pane | undefined;
export function openPane(o: PaneOptions): Pane {
  current?.close();
  const host = document.createElement("paper-pane");
  const from = last().el;
  const root = host.shadowRoot!;
  root.innerHTML = html`<dialog class="g blur stack pane${o.small ? " small" : ""}" aria-labelledby="t">
    <b class="n big" id="t">${o.title}</b>
    <div class="body"></div>
    <div class="keys"></div>
  </dialog>`.s;
  const dialog = root.querySelector("dialog")!;
  const body = root.querySelector<HTMLElement>(".body")!;
  const keys = root.querySelector(".keys")!;
  let open = true;
  const pane: Pane = {
    body,
    get open() {
      return open;
    },
    offline(off) {
      body.toggleAttribute("data-off", off);
      body.inert = off;
    },
    close() {
      if (!open) return;
      open = false;
      if (current === pane) current = undefined;
      dialog.setAttribute("data-shut", "");
      fold(dialog, from).then(() => {
        dialog.close();
        host.remove();
      });
    },
  };
  for (const [name, run] of o.keys) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "g key";
    b.textContent = name;
    b.onclick = run ?? pane.close;
    keys.append(b);
  }
  o.build?.(body);
  body.hidden = !body.childElementCount;
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    pane.close();
  });
  dialog.addEventListener("pointerdown", (e) => {
    const r = dialog.getBoundingClientRect();
    if (e.target == dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom))
      pane.close();
  });
  document.body.append(host);
  dialog.showModal();
  (keys.lastElementChild as HTMLElement | null)?.focus({ preventScroll: true });
  unfold(dialog, from, body.children);
  current = pane;
  return pane;
}
