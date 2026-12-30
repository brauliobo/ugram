import {unzipSync, strFromU8} from 'fflate';

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;

function guessMimeFromName(name) {
  const lower = String(name || '').toLowerCase();
  if(lower.endsWith('.png')) return 'image/png';
  if(lower.endsWith('.webp')) return 'image/webp';
  if(lower.endsWith('.gif')) return 'image/gif';
  if(lower.endsWith('.avif')) return 'image/avif';
  if(lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/jpeg';
}

function normalizeZipPath(path) {
  const parts = String(path || '').replace(/\\/g, '/').split('/');
  const out = [];
  for(const part of parts) {
    if(!part || part === '.') {
      continue;
    }
    if(part === '..') {
      out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join('/');
}

function resolveRelativePath(baseFilePath, href) {
  let decoded = href;
  try {
    decoded = decodeURIComponent(href);
  } catch(_err) {}
  decoded = decoded.split('#', 1)[0].split('?', 1)[0];
  if(!decoded) {
    return '';
  }
  if(decoded.startsWith('/')) {
    return normalizeZipPath(decoded.slice(1));
  }
  const slashIdx = baseFilePath.lastIndexOf('/');
  const baseDir = slashIdx >= 0 ? baseFilePath.slice(0, slashIdx + 1) : '';
  return normalizeZipPath(baseDir + decoded);
}

function listZipEntryNames(uint8) {
  const names = [];
  try {
    unzipSync(uint8, {
      filter: (file) => {
        names.push(file.name);
        return false;
      }
    });
  } catch(_err) {
    return [];
  }
  return names;
}

function extractZipEntry(uint8, targetName) {
  if(!targetName) {
    return null;
  }
  try {
    const out = unzipSync(uint8, {
      filter: (file) => file.name === targetName
    });
    return out[targetName] || null;
  } catch(_err) {
    return null;
  }
}

function findEntryCaseInsensitive(names, candidatePath) {
  const target = normalizeZipPath(candidatePath).toLowerCase();
  return names.find((n) => normalizeZipPath(n).toLowerCase() === target) || null;
}

function parseXmlAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = tag.match(re);
  return match ? (match[1] ?? match[2] ?? '') : '';
}

function parseOpfItems(opfXml) {
  const items = [];
  const itemRe = /<item\b[^>]*>/gi;
  let match;
  while((match = itemRe.exec(opfXml)) !== null) {
    const tag = match[0];
    items.push({
      id: parseXmlAttr(tag, 'id'),
      href: parseXmlAttr(tag, 'href'),
      mediaType: parseXmlAttr(tag, 'media-type').toLowerCase(),
      properties: parseXmlAttr(tag, 'properties').toLowerCase()
    });
  }
  return items;
}

function parseOpfCoverMetaId(opfXml) {
  const metaRe = /<meta\b[^>]*>/gi;
  let match;
  while((match = metaRe.exec(opfXml)) !== null) {
    const tag = match[0];
    const name = parseXmlAttr(tag, 'name').toLowerCase();
    if(name === 'cover') {
      const content = parseXmlAttr(tag, 'content').trim();
      if(content) {
        return content;
      }
    }
  }
  return '';
}

function parseOpfTitle(opfXml) {
  const match = opfXml.match(/<(?:dc:)?title\b[^>]*>([\s\S]*?)<\/(?:dc:)?title>/i);
  if(!match) {
    return '';
  }
  return match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function parseFirstSpineIdref(opfXml) {
  const match = opfXml.match(/<itemref\b[^>]*>/i);
  if(!match) {
    return '';
  }
  return parseXmlAttr(match[0], 'idref');
}

function stripHtmlToLines(html) {
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const content = bodyMatch ? bodyMatch[1] : html;
  const cleaned = content
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(?:br|p|div|h[1-6]|li|tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"');
  return cleaned
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 12);
}

function isUsableImageEntry(name) {
  const norm = normalizeZipPath(name);
  if(!norm || norm.endsWith('/') || norm.startsWith('__MACOSX/')) {
    return false;
  }
  const base = norm.split('/').pop() || '';
  if(base.startsWith('.')) {
    return false;
  }
  return IMAGE_EXT_RE.test(base);
}

export function extractEpubThumbnailData(uint8) {
  const names = listZipEntryNames(uint8);
  if(!names.length) {
    return null;
  }

  let opfPath = '';
  let opfXml = '';
  const containerEntry = findEntryCaseInsensitive(names, 'META-INF/container.xml');
  if(containerEntry) {
    const containerBytes = extractZipEntry(uint8, containerEntry);
    if(containerBytes) {
      const containerXml = strFromU8(containerBytes);
      const rootfileMatch = containerXml.match(/<rootfile\b[^>]*>/i);
      if(rootfileMatch) {
        const fullPath = parseXmlAttr(rootfileMatch[0], 'full-path');
        if(fullPath) {
          opfPath = findEntryCaseInsensitive(names, fullPath) || '';
        }
      }
    }
  }

  if(!opfPath) {
    opfPath = names.find((n) => n.toLowerCase().endsWith('.opf')) || '';
  }

  let opfItems = [];
  if(opfPath) {
    const opfBytes = extractZipEntry(uint8, opfPath);
    if(opfBytes) {
      opfXml = strFromU8(opfBytes);
      opfItems = parseOpfItems(opfXml);

      // 1. EPUB3 properties="cover-image"
      let coverItem = opfItems.find((item) =>
        item.properties.split(/\s+/).includes('cover-image') && item.href
      );

      // 2. EPUB2 <meta name="cover" content="id"/>
      if(!coverItem) {
        const coverId = parseOpfCoverMetaId(opfXml);
        if(coverId) {
          coverItem = opfItems.find((item) => item.id === coverId && item.href);
        }
      }

      // 3. Manifest item with id containing "cover" and image media-type
      if(!coverItem) {
        coverItem = opfItems.find((item) =>
          item.href &&
          item.mediaType.startsWith('image/') &&
          /cover/i.test(item.id + ' ' + item.href)
        );
      }

      if(coverItem) {
        const resolved = resolveRelativePath(opfPath, coverItem.href);
        const matchedEntry = findEntryCaseInsensitive(names, resolved);
        if(matchedEntry) {
          const imageBytes = extractZipEntry(uint8, matchedEntry);
          if(imageBytes && imageBytes.length) {
            return {
              imageBytes,
              mimeType: coverItem.mediaType.startsWith('image/')
                ? coverItem.mediaType
                : guessMimeFromName(matchedEntry)
            };
          }
        }
      }
    }
  }

  // Fallback 1: image file matching "cover" in filename, or first image in EPUB
  const imageEntries = names.filter(isUsableImageEntry);
  if(imageEntries.length) {
    const coverEntry = imageEntries.find((n) => /cover/i.test(n.split('/').pop() || '')) || imageEntries[0];
    const imageBytes = extractZipEntry(uint8, coverEntry);
    if(imageBytes && imageBytes.length) {
      return {
        imageBytes,
        mimeType: guessMimeFromName(coverEntry)
      };
    }
  }

  // Fallback 2: render title / first XHTML page text
  if(opfXml) {
    const title = parseOpfTitle(opfXml);
    let lines = [];
    const firstIdref = parseFirstSpineIdref(opfXml);
    const firstItem = firstIdref
      ? opfItems.find((item) => item.id === firstIdref && item.href)
      : opfItems.find((item) => /html/i.test(item.mediaType) && item.href);

    if(firstItem) {
      const resolved = resolveRelativePath(opfPath, firstItem.href);
      const htmlEntry = findEntryCaseInsensitive(names, resolved);
      if(htmlEntry) {
        const htmlBytes = extractZipEntry(uint8, htmlEntry);
        if(htmlBytes) {
          lines = stripHtmlToLines(strFromU8(htmlBytes));
        }
      }
    }

    if(title || lines.length) {
      return {
        textFallback: {
          title: title || 'EPUB',
          lines,
          badge: 'EPUB'
        }
      };
    }
  }

  return null;
}

export function extractOoxmlThumbnailData(uint8) {
  const names = listZipEntryNames(uint8);
  if(!names.length) {
    return null;
  }

  const thumbCandidates = [
    'docProps/thumbnail.jpeg',
    'docProps/thumbnail.jpg',
    'docProps/thumbnail.png'
  ];
  for(const candidate of thumbCandidates) {
    const matched = findEntryCaseInsensitive(names, candidate);
    if(matched) {
      const imageBytes = extractZipEntry(uint8, matched);
      if(imageBytes && imageBytes.length) {
        return {
          imageBytes,
          mimeType: guessMimeFromName(matched)
        };
      }
    }
  }

  const mediaEntry = names.find((name) => {
    const norm = normalizeZipPath(name).toLowerCase();
    return (
      (norm.startsWith('word/media/') ||
        norm.startsWith('ppt/media/') ||
        norm.startsWith('xl/media/')) &&
      isUsableImageEntry(name)
    );
  });
  if(mediaEntry) {
    const imageBytes = extractZipEntry(uint8, mediaEntry);
    if(imageBytes && imageBytes.length) {
      return {
        imageBytes,
        mimeType: guessMimeFromName(mediaEntry)
      };
    }
  }

  return null;
}

export function extractOdfThumbnailData(uint8) {
  const names = listZipEntryNames(uint8);
  if(!names.length) {
    return null;
  }

  const thumbCandidates = [
    'Thumbnails/thumbnail.png',
    'Thumbnails/thumbnail.jpeg',
    'Thumbnails/thumbnail.jpg'
  ];
  for(const candidate of thumbCandidates) {
    const matched = findEntryCaseInsensitive(names, candidate);
    if(matched) {
      const imageBytes = extractZipEntry(uint8, matched);
      if(imageBytes && imageBytes.length) {
        return {
          imageBytes,
          mimeType: guessMimeFromName(matched)
        };
      }
    }
  }

  return null;
}

export function extractCbzThumbnailData(uint8) {
  const names = listZipEntryNames(uint8);
  if(!names.length) {
    return null;
  }

  const imageEntries = names
    .filter(isUsableImageEntry)
    .sort((a, b) => a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'}));

  if(!imageEntries.length) {
    return null;
  }

  const firstEntry = imageEntries[0];
  const imageBytes = extractZipEntry(uint8, firstEntry);
  if(!imageBytes || !imageBytes.length) {
    return null;
  }

  return {
    imageBytes,
    mimeType: guessMimeFromName(firstEntry)
  };
}
