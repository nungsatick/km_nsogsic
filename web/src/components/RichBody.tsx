import type { DefaultNodeTypes, SerializedBlockNode, SerializedParagraphNode, SerializedTextNode } from '@payloadcms/richtext-lexical'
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

function EmbedView({ embed, title, description }: { embed: NonNullable<ReturnType<typeof parseEmbed>>; title: string; description?: string }) {
  return (
    <figure className="embed">
      {embed.frame && (
        <iframe
          src={embed.frame}
          title={title}
          loading="lazy"
          sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )}
      <figcaption>
        <a href={embed.href} target="_blank" rel="noopener noreferrer">{title} ↗</a>
        {description && <span>{description}</span>}
        <small>{embed.host}</small>
      </figcaption>
    </figure>
  )
}

function standaloneVideo(node: SerializedParagraphNode<DefaultNodeTypes | SerializedTextNode>) {
  const children = node.children.filter((child) => child.type !== 'text' || child.text.trim())
  if (children.length !== 1) return null

  const child = children[0]
  if (child.type === 'text') {
    const embed = parseEmbed(child.text)
    return embed?.frame?.startsWith('https://www.youtube-nocookie.com/embed/')
      ? { embed, title: 'เปิดวิดีโอบน YouTube' }
      : null
  }
  if ((child.type !== 'link' && child.type !== 'autolink') || child.fields.linkType !== 'custom') return null

  const embed = parseEmbed(child.fields.url)
  if (!embed?.frame?.startsWith('https://www.youtube-nocookie.com/embed/')) return null
  const label = child.children.map((part) => part.type === 'text' && 'text' in part ? part.text : '').join('').trim()
  return { embed, title: label && label !== child.fields.url ? label : 'เปิดวิดีโอบน YouTube' }
}

const converters: JSXConvertersFunction<Nodes> = ({ defaultConverters }) => ({
  ...defaultConverters,
  ...LinkJSXConverter({
    internalDocToHref: ({ linkNode }) => {
      const v = linkNode.fields.doc?.value
      return v && typeof v === 'object' && 'shortId' in v ? `/k/${v.shortId}` : '#'
    },
  }),
  paragraph: (args) => {
    const video = args.parent?.type === 'root'
      ? standaloneVideo(args.node as SerializedParagraphNode<DefaultNodeTypes | SerializedTextNode>)
      : null
    if (video) return <EmbedView {...video} />
    const renderParagraph = defaultConverters.paragraph
    return typeof renderParagraph === 'function' ? renderParagraph(args) : renderParagraph
  },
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
    embed: ({ node }) => {
      const ownHost = typeof window !== 'undefined'
        ? window.location.hostname
        : process.env.APP_URL ? new URL(process.env.APP_URL).hostname : ''
      const embed = parseEmbed(node.fields.url, ownHost)
      return embed && <EmbedView embed={embed} title={node.fields.title} description={node.fields.description} />
    },
  },
})

export const RichBody = ({ data }: { data: NonNullable<Knowledge['body']> }) => (
  <RichText className="prose" converters={converters} data={data as React.ComponentProps<typeof RichText>['data']} />
)
