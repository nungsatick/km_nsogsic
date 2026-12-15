'use client'
import { useForm } from '@payloadcms/ui'
import React, { useEffect, useRef } from 'react'
import { blockSnapshots } from './editorSnapshot'

/** Reads the inline block form before its asynchronous update reaches Lexical. */
export function BlockSnapshot() {
  const marker = useRef<HTMLSpanElement>(null)
  const { getData } = useForm()
  useEffect(() => {
    const el = marker.current
    if (!el) return
    blockSnapshots.set(el, getData)
    return () => { blockSnapshots.delete(el) }
  }, [getData])
  return <span ref={marker} data-km-block-snapshot hidden />
}
