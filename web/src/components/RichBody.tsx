import type { DefaultNodeTypes, SerializedBlockNode } from '@payloadcms/richtext-lexical'
import { type JSXConvertersFunction, LinkJSXConverter, RichText } from '@payloadcms/richtext-lexical/react'
import React from 'react'
import type { Knowledge } from '@/payload-types'
import { LANGUAGES, TONES } from '@/lib/blocks'
import { parseEmbed } from '@/lib/embeds'
import { CodeView } from './CodeView'
import { Icon } from './Icon'

type Code = { blockType: 'code'; language: string; filename?: string; code: string }
type Callout = { blockType: 'callout'; tone: string; title?: string; text: string }
type Embed = { blockType: 'embed'; url: string; title: string; description?: string }
type Nodes = DefaultNodeTypes | SerializedBlockNode<Code | Callout | Embed>
const label = (l: { label: string; value: string }[], v: string) => l.find((x) => x.value === v)?.label ?? v

function EmbedView({ url, title, description }: Embed) {
  const ownHost = typeof window !== 'undefined'
    ? window.location.hostname
    : process.env.APP_URL ? new URL(process.env.APP_URL).hostname : ''
  const e = parseEmbed(url, ownHost)
  if (!e) return null
  return (
    <figure className="embed">
      {e.frame && (
        <iframe
          src={e.frame}
          title={title}
          loading="lazy"
          sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )}
      <figcaption>
        <a href={e.href} target="_blank" rel="noopener noreferrer">{title} ↗</a>
        {description && <span>{description}</span>}
        <small>{e.host}</small>
      </figcaption>
    </figure>
  )
}

const converters: JSXConvertersFunction<Nodes> = ({ defaultConverters }) => ({
  ...defaultConverters,
  ...LinkJSXConverter({
    internalDocToHref: ({ linkNode }) => {
      const v = linkNode.fields.doc?.value
      return v && typeof v === 'object' && 'shortId' in v ? `/k/${v.shortId}` : '#'
    },
  }),
  blocks: {
    code: ({ node }) => <CodeView code={node.fields.code} label={[label(LANGUAGES, node.fields.language), node.fields.filename].filter(Boolean).join(' · ')} />,
    callout: ({ node }) => (
      <div role="note" className={`callout ${node.fields.tone}`}>
        <Icon name={node.fields.tone === 'info' || node.fields.tone === 'tip' ? 'info' : 'warning'} />
        <div>
          <strong>{node.fields.title || label(TONES, node.fields.tone)}</strong>
          <p>{node.fields.text}</p>
        </div>
      </div>
    ),
    embed: ({ node }) => <EmbedView {...node.fields} />,
  },
})

export const RichBody = ({ data }: { data: NonNullable<Knowledge['body']> }) => (
  <RichText className="prose" converters={converters} data={data as React.ComponentProps<typeof RichText>['data']} />
)
