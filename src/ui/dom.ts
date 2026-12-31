type Child = Node | string | null | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: { class?: string; id?: string } = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.id) node.id = props.id;
  for (const c of children) if (c) node.append(c);
  return node;
}

export function button(label: string, onClick: () => void, id: string, kind = ""): HTMLButtonElement {
  const b = el("button", { class: kind, id }, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

export const byId = (id: string): HTMLElement => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} がありません`);
  return node;
};
