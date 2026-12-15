'use client'
import { createClientFeature } from '@payloadcms/richtext-lexical/client'
import { useLexicalComposerContext } from '@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext'
import { useEffect } from 'react'
import { editorSnapshots } from './editorSnapshot'

export const TEMPLATE_EVENT = 'km-template'

function Plugin() {
  const [editor] = useLexicalComposerContext()
  useEffect(() => {
    const apply = (e: Event) => editor.setEditorState(editor.parseEditorState(JSON.stringify((e as CustomEvent).detail)))
    window.addEventListener(TEMPLATE_EVENT, apply)
    return () => window.removeEventListener(TEMPLATE_EVENT, apply)
  }, [editor])
  useEffect(() => editor.registerRootListener((root, previousRoot) => {
    if (previousRoot) editorSnapshots.delete(previousRoot)
    if (root) editorSnapshots.set(root, () => editor.getEditorState().toJSON())
  }), [editor])
  return null
}

export const TemplateClientFeature = createClientFeature({ plugins: [{ Component: Plugin, position: 'normal' }] })
