type Node = { children?: Node[]; type?: string; fields?: Record<string, unknown> }
type EditorState = { root: Node }

// The Lexical editor and its block subforms write into the parent form asynchronously.
export const editorSnapshots = new WeakMap<HTMLElement, () => EditorState>()
export const blockSnapshots = new WeakMap<HTMLElement, () => Record<string, unknown>>()

export function currentBody(form: HTMLFormElement | null): unknown {
  const editor = form?.querySelector<HTMLElement>('[data-field-path="body"] [data-lexical-editor="true"]')
  const state = editor && editorSnapshots.get(editor)?.()
  if (!state) return undefined

  const blocks = new Map<string, Record<string, unknown>>()
  for (const marker of editor.querySelectorAll<HTMLElement>('[data-km-block-snapshot]')) {
    const fields = blockSnapshots.get(marker)?.()
    if (fields && typeof fields.id === 'string') blocks.set(fields.id, fields)
  }
  const nodes = [state.root]
  while (nodes.length) {
    const node = nodes.pop()!
    const fields = node.type === 'block' && typeof node.fields?.id === 'string' ? blocks.get(node.fields.id) : undefined
    if (fields) node.fields = { ...node.fields, ...fields }
    if (node.children) nodes.push(...node.children)
  }
  return state
}
