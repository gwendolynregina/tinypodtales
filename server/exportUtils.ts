/**
 * Pure-Node utilities for:
 *  - ID3v2.3 MP3 metadata tagging (so Spotify Local Files, Yoto MYO, Toniebox show clean titles)
 *  - Uncompressed STORE ZIP archive creation (ideal for already-compressed MP3 tracks)
 *  - Standards-compliant Podcast RSS 2.0 + iTunes XML feed generation (Yoto & podcast apps)
 */

export interface Mp3TagOptions {
  title: string;
  artist?: string;
  album?: string;
  trackNumber?: number;
  totalTracks?: number;
}

function encodeSyncsafeInt(value: number): Buffer {
  const buf = Buffer.alloc(4);
  buf[0] = (value >> 21) & 0x7f;
  buf[1] = (value >> 14) & 0x7f;
  buf[2] = (value >> 7) & 0x7f;
  buf[3] = value & 0x7f;
  return buf;
}

function createId3TextFrame(frameId: string, text: string): Buffer {
  // ID3v2.3 UTF-16 with BOM (encoding byte 0x01) for full French/Chinese/Unicode support
  const bom = Buffer.from([0xff, 0xfe]);
  const textBuf = Buffer.from(text, 'utf16le');
  const payload = Buffer.concat([Buffer.from([0x01]), bom, textBuf]);

  const header = Buffer.alloc(10);
  header.write(frameId, 0, 4, 'ascii');
  header.writeUInt32BE(payload.length, 4);
  header.writeUInt16BE(0, 8);
  return Buffer.concat([header, payload]);
}

/**
 * Prepends an ID3v2.3 tag block to a raw MP3 buffer (strips any leading ID3v2 header if present).
 */
export function prependId3v2Tags(mp3: Buffer, tags: Mp3TagOptions): Buffer {
  let audioData = mp3;
  if (
    mp3.length >= 10 &&
    mp3[0] === 0x49 &&
    mp3[1] === 0x44 &&
    mp3[2] === 0x33
  ) {
    const existingSize =
      ((mp3[6] & 0x7f) << 21) |
      ((mp3[7] & 0x7f) << 14) |
      ((mp3[8] & 0x7f) << 7) |
      (mp3[9] & 0x7f);
    const offset = 10 + existingSize;
    if (offset < mp3.length) {
      audioData = mp3.subarray(offset);
    }
  }

  const frames: Buffer[] = [
    createId3TextFrame('TIT2', tags.title.slice(0, 120)),
    createId3TextFrame('TPE1', (tags.artist || 'TinyPod Tales').slice(0, 80)),
  ];

  if (tags.album) {
    frames.push(createId3TextFrame('TALB', tags.album.slice(0, 120)));
  }
  if (tags.trackNumber && tags.trackNumber > 0) {
    const trackStr =
      tags.totalTracks && tags.totalTracks >= tags.trackNumber
        ? `${tags.trackNumber}/${tags.totalTracks}`
        : String(tags.trackNumber);
    frames.push(createId3TextFrame('TRCK', trackStr));
  }

  const body = Buffer.concat(frames);
  const header = Buffer.concat([
    Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]), // "ID3", v2.3.0, flags=0
    encodeSyncsafeInt(body.length),
  ]);

  return Buffer.concat([header, body, audioData]);
}

// Precomputed CRC-32 table (IEEE 802.3 polynomial)
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  filename: string;
  data: Buffer;
}

/**
 * Builds a valid ZIP archive using STORE (method 0, no re-compression for MP3 files).
 */
export function buildStoreZip(entries: ZipEntryInput[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((Math.floor(now.getSeconds() / 2)) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const safeName = entry.filename.replace(/^\/+/, '').replace(/\.\./g, '');
    const nameBuf = Buffer.from(safeName, 'utf8');
    const data = entry.data;
    const checksum = crc32(data);

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local header signature
    localHeader.writeUInt16LE(20, 4); // Version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(0, 8); // Compression method 0 (STORE)
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localChunks.push(localHeader, nameBuf, data);

    // Central directory file header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central dir signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // STORE
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra length
    centralHeader.writeUInt16LE(0, 32); // Comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number start
    centralHeader.writeUInt16LE(0, 36); // Internal file attributes
    centralHeader.writeUInt32LE(0, 38); // External file attributes
    centralHeader.writeUInt32LE(offset, 42); // Relative offset of local header

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const endOfCentralDir = Buffer.alloc(22);
  endOfCentralDir.writeUInt32LE(0x06054b50, 0); // EOCD signature
  endOfCentralDir.writeUInt16LE(0, 4); // Disk number
  endOfCentralDir.writeUInt16LE(0, 6); // Disk with central dir
  endOfCentralDir.writeUInt16LE(entries.length, 8);
  endOfCentralDir.writeUInt16LE(entries.length, 10);
  endOfCentralDir.writeUInt32LE(centralDir.length, 12);
  endOfCentralDir.writeUInt32LE(offset, 16);
  endOfCentralDir.writeUInt16LE(0, 20); // Comment length

  return Buffer.concat([...localChunks, centralDir, endOfCentralDir]);
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface PodcastEpisodeItem {
  guid: string;
  title: string;
  description: string;
  audioUrl: string;
  byteLength: number;
  durationSeconds: number;
  pubDate: Date;
  episodeNumber: number;
}

export interface PodcastFeedOptions {
  title: string;
  description: string;
  siteUrl: string;
  feedUrl: string;
  coverImageUrl: string;
  language: string;
  items: PodcastEpisodeItem[];
}

export function buildPodcastRssXml(opts: PodcastFeedOptions): string {
  const itemsXml = opts.items
    .map((item) => {
      return `    <item>
      <title>${escapeXml(item.title)}</title>
      <description>${escapeXml(item.description)}</description>
      <guid isPermaLink="false">${escapeXml(item.guid)}</guid>
      <pubDate>${item.pubDate.toUTCString()}</pubDate>
      <enclosure url="${escapeXml(item.audioUrl)}" length="${Math.max(1, item.byteLength)}" type="audio/mpeg" />
      <itunes:title>${escapeXml(item.title)}</itunes:title>
      <itunes:episode>${item.episodeNumber}</itunes:episode>
      <itunes:duration>${Math.max(1, Math.round(item.durationSeconds))}</itunes:duration>
      <itunes:explicit>false</itunes:explicit>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(opts.title)}</title>
    <link>${escapeXml(opts.siteUrl)}</link>
    <atom:link href="${escapeXml(opts.feedUrl)}" rel="self" type="application/rss+xml" />
    <description>${escapeXml(opts.description)}</description>
    <language>${escapeXml(opts.language)}</language>
    <itunes:author>TinyPod Tales</itunes:author>
    <itunes:summary>${escapeXml(opts.description)}</itunes:summary>
    <itunes:explicit>false</itunes:explicit>
    <itunes:block>yes</itunes:block>
    <itunes:image href="${escapeXml(opts.coverImageUrl)}" />
    <image>
      <url>${escapeXml(opts.coverImageUrl)}</url>
      <title>${escapeXml(opts.title)}</title>
      <link>${escapeXml(opts.siteUrl)}</link>
    </image>
${itemsXml}
  </channel>
</rss>
`;
}

export function slugifyAscii(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'story'
  );
}
