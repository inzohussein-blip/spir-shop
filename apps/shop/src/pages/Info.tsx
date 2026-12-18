import type { ComponentChildren } from "preact"
import { useCatalog } from "../lib/catalog"
import { channels, infoOf, PAGES } from "../lib/info"
import { type Block, blocks, pageText } from "../lib/info-texts"
import type { PageId } from "../lib/types"
import { ChannelIcon } from "../components/ui"

/** "**bold**" inside a line. */
function Inline({ text }: { text: string }) {
  return <>{text.split(/\*\*(.+?)\*\*/g).map((t, i) => (i % 2 ? <strong key={i}>{t}</strong> : t))}</>
}

function Body({ list }: { list: Block[] }) {
  return (
    <>
      {list.map((b, i) =>
        b.kind === "h" ? (
          <h2 key={i}>{b.text}</h2>
        ) : b.kind === "ul" ? (
          <ul key={i}>
            {b.items.map((t, j) => (
              <li key={j}>
                <Inline text={t} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <Inline text={b.text} />
          </p>
        ),
      )}
    </>
  )
}

/** Questions ("## ...") folded under each other. */
function Faq({ list }: { list: Block[] }) {
  const groups: { q: string; a: Block[] }[] = []
  const intro: Block[] = []
  for (const b of list) {
    if (b.kind === "h") groups.push({ q: b.text, a: [] })
    else if (groups.length) groups[groups.length - 1].a.push(b)
    else intro.push(b)
  }
  return (
    <>
      <Body list={intro} />
      <div class="faq">
        {groups.map((g, i) => (
          <details key={i} class="fold">
            <summary>{g.q}</summary>
            <div class="fold-body">
              <Body list={g.a} />
            </div>
          </details>
        ))}
      </div>
    </>
  )
}

function Contact() {
  const info = infoOf(useCatalog())
  const list = channels(info)
  if (!list.length && !info.address && !info.hours) return null
  return (
    <div class="contact">
      {list.length ? (
        <div class="contact-grid">
          {list.map((ch) => (
            <a key={ch.id} class={`contact-card ch-${ch.id}`} href={ch.href} target={ch.href.startsWith("http") ? "_blank" : undefined} rel="noopener">
              <ChannelIcon id={ch.id} />
              <span>
                <strong>{ch.label}</strong>
                <span class="muted small" dir="ltr">
                  {ch.value}
                </span>
              </span>
            </a>
          ))}
        </div>
      ) : null}
      {info.hours || info.address ? (
        <dl class="contact-facts">
          {info.hours ? (
            <>
              <dt>أوقات العمل</dt>
              <dd>{info.hours}</dd>
            </>
          ) : null}
          {info.address ? (
            <>
              <dt>العنوان</dt>
              <dd>{info.address}</dd>
            </>
          ) : null}
        </dl>
      ) : null}
    </div>
  )
}

export function InfoLayout({ id, children }: { id: PageId; children?: ComponentChildren }) {
  const c = useCatalog()
  const page = PAGES.find((p) => p.id === id)!
  const list = blocks(pageText(c, id))
  return (
    <main class="page info-page">
      <nav class="crumbs" aria-label="المسار">
        <a href="/">الرئيسية</a>
        <span aria-hidden="true">‹</span>
        <span>{page.title}</span>
      </nav>
      <div class="info-wrap">
        <aside class="info-nav" aria-label="صفحات المتجر">
          {PAGES.map((p) => (
            <a key={p.id} href={p.path} class={p.id === id ? "on" : ""} aria-current={p.id === id ? "page" : undefined}>
              {p.title}
            </a>
          ))}
        </aside>
        <article class="prose" data-testid={`page-${id}`}>
          <h1>{page.title}</h1>
          {id === "contact" ? <Contact /> : null}
          {id === "faq" ? <Faq list={list} /> : <Body list={list} />}
          {children}
          {id !== "contact" ? (
            <p class="info-help">
              عندچ سؤال ثاني؟ <a href="/contact">تواصلي ويانا</a>
            </p>
          ) : null}
        </article>
      </div>
    </main>
  )
}

export const AboutPage = () => <InfoLayout id="about" />
export const ContactPage = () => <InfoLayout id="contact" />
export const ShippingPage = () => <InfoLayout id="shipping" />
export const ReturnsPage = () => <InfoLayout id="returns" />
export const FaqPage = () => <InfoLayout id="faq" />
export const PrivacyPage = () => <InfoLayout id="privacy" />
export const TermsPage = () => <InfoLayout id="terms" />
