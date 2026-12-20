// A real .docx built in the browser: a tiny zip writer and four XML parts.
// Nothing is sent anywhere; the speech never leaves the device.
import { de, t } from './i18n'

import { pauseLabel, pauseOf, rich, type Doc } from './store'

const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
const crc32 = (u: Uint8Array) => {
  let c = 0xffffffff
  for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function zip(files: { name: string; data: string }[]) {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const cd: Uint8Array[] = []
  let off = 0
  for (const f of files) {
    const name = enc.encode(f.name)
    const data = enc.encode(f.data)
    const crc = crc32(data)
    const h = new DataView(new ArrayBuffer(30))
    h.setUint32(0, 0x04034b50, true)
    h.setUint16(4, 20, true)
    h.setUint16(6, 0x0800, true)
    h.setUint16(12, 0x21, true)
    h.setUint32(14, crc, true)
    h.setUint32(18, data.length, true)
    h.setUint32(22, data.length, true)
    h.setUint16(26, name.length, true)
    parts.push(new Uint8Array(h.buffer), name, data)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(4, 20, true)
    c.setUint16(6, 20, true)
    c.setUint16(8, 0x0800, true)
    c.setUint16(14, 0x21, true)
    c.setUint32(16, crc, true)
    c.setUint32(20, data.length, true)
    c.setUint32(24, data.length, true)
    c.setUint16(28, name.length, true)
    c.setUint32(42, off, true)
    cd.push(new Uint8Array(c.buffer), name)
    off += 30 + name.length + data.length
  }
  const cdSize = cd.reduce((a, x) => a + x.length, 0)
  const e = new DataView(new ArrayBuffer(22))
  e.setUint32(0, 0x06054b50, true)
  e.setUint16(8, files.length, true)
  e.setUint16(10, files.length, true)
  e.setUint32(12, cdSize, true)
  e.setUint32(16, off, true)
  return new Blob([...parts, ...cd, new Uint8Array(e.buffer)] as BlobPart[], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

const xe = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
const run = (t: string, rpr = '') =>
  `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}${t
    .split('\n')
    .map((x) => `<w:t xml:space="preserve">${xe(x)}</w:t>`)
    .join('<w:br/>')}</w:r>`
/** A paragraph; in spoken text, [directions] are set in grey italics, as scripts do. */
const para = (t: string, style = '') =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${
    style
      ? run(t)
      : rich(t)
          .map((s) =>
            s.k === -2
              ? run('•\t')
              : run(s.t, (s.b ? '<w:b/>' : '') + (s.i || s.k === -1 ? '<w:i/>' : '') + (s.u ? '<w:u w:val="single"/>' : '') + (s.k === -1 ? '<w:color w:val="767676"/>' : '')),
          )
          .join('')
  }</w:p>`

export function docx(d: Doc) {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  let body = para(d.title || t('Untitled', 'Ohne Titel'), 'Title')
  d.blocks.filter((b) => !b.p).forEach((b) => (body += pauseOf(b.text) ? para(`[${pauseLabel(pauseOf(b.text))}]`) : para(b.text, b.h ? 'Heading1' : '')))
  const parked = d.blocks.filter((b) => b.p)
  if (parked.length) {
    body += para(t('Parked ideas', 'Geparkte Ideen'), 'Heading1')
    parked.forEach((b) => (body += para(b.text, 'Parked')))
  }
  body += '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>'
  const st = (id: string, name: string, ppr: string, rpr: string) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`
  return zip([
    {
      name: '[Content_Types].xml',
      data:
        X +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      data: X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    },
    {
      name: 'word/_rels/document.xml.rels',
      data: X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    },
    {
      name: 'word/styles.xml',
      data:
        X +
        `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="${de ? 'de-DE' : 'en-US'}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="200" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
        st('Title', 'Title', '<w:spacing w:after="320"/>', '<w:b/><w:sz w:val="52"/><w:szCs w:val="52"/>') +
        st('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="400" w:after="120"/><w:outlineLvl w:val="0"/>', '<w:b/><w:color w:val="1A6CFF"/><w:sz w:val="32"/><w:szCs w:val="32"/>') +
        st('Parked', 'Parked idea', '', '<w:i/><w:color w:val="767676"/>') +
        '</w:styles>',
    },
    { name: 'word/document.xml', data: X + `<w:document ${W}><w:body>${body}</w:body></w:document>` },
  ])
}

export const asText = (d: Doc) =>
  d.blocks
    .filter((b) => !b.p)
    .map((b) => (b.h ? `## ${b.text}` : pauseOf(b.text) ? `[${pauseLabel(pauseOf(b.text))}]` : b.text))
    .join('\n\n')

/** Hand a file to the person: the share sheet on phones (to Files, Mail, Word), a download elsewhere. */
export async function saveFile(blob: Blob, filename: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], filename, { type: blob.type })
  const phone = matchMedia('(pointer:coarse)').matches
  if (phone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'saved'
}

export const fileName = (title: string, ext: string) => `${(title || 'Timi').replace(/[\\/:*?"<>|\u0000-\u001F]/g, '').trim() || 'Timi'}.${ext}`
