import appImManager from '@lib/appImManager';
import cancelEvent from '@helpers/dom/cancelEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import {getCodeBlockClickTarget, toggleCodeBlockWrap} from '@helpers/dom/codeBlockClick';
import copyFromElement from '@helpers/dom/copyFromElement';
import classNames from '@helpers/string/classNames';
import {formatDate, formatFullSentTime} from '@helpers/date';
import makeGoogleMapsUrl from '@helpers/makeGoogleMapsUrl';
import getWebFileLocation from '@helpers/getWebFileLocation';
import wrapTelegramRichText from '@lib/richTextProcessor/wrapTelegramRichText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import {i18n} from '@lib/langPack';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import TelegramWebView from '@components/telegramWebView';
import {toastNew} from '@components/toast';
import wrapDocument from '@components/wrappers/document';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
import {hydrateInlineMath, renderLatexInto} from '@components/instantViewMathNative';
import styles from '@components/instantView.module.scss';
import {isRichMessagePart, richMessageToPage} from '@lib/richMessage';
import {openInstantViewInAppBrowser} from '@components/browser';
import backend from '@backend';
import {EntityKind, RichBlockKind, RichTextKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';

const FRAGMENT_HREF_RE = /^(?:[a-z]+:\/\/)?(#[^#?]+)$/i;
const EMBED_SANDBOX = 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals';

function element(tag, ...classes) {
  const node = document.createElement(tag);
  node.className = classNames(...classes);
  return node;
}

function richTextToString(text) {
  if(!text) return '';
  const kind = backend.model.richDocument.textKind(text);
  if(kind === RichTextKind.EMPTY) return '';
  if(kind === RichTextKind.PLAIN) return text.text;
  if(kind === RichTextKind.CONCAT) return text.texts.map(richTextToString).join('');
  return richTextToString(text.text);
}

function isRichTextEmpty(text) {
  if(!text) return true;
  const kind = backend.model.richDocument.textKind(text);
  return kind === RichTextKind.EMPTY || (kind === RichTextKind.PLAIN && !text.text.trim());
}

function appendRichText(target, text, context) {
  if(!text) return;
  const wrapped = wrapTelegramRichText(text, {
    randomId: context.randomId,
    url: context.page.url,
    webPageId: context.webPageId
  });
  const fragment = wrapRichText(wrapped.text, {entities: wrapped.entities});
  fragment.querySelectorAll('[onclick="tg_iv(this)"]').forEach((node) => node.classList.add(styles.Anchor));
  fragment.querySelectorAll('a.anchor-url[onclick="showMaskedAlert(this)"]').forEach((node) => {
    if(FRAGMENT_HREF_RE.test(node.getAttribute('href') || '')) node.removeAttribute('onclick');
  });
  hydrateInlineMath(fragment);
  target.append(fragment);
}

function appendCaption(target, caption, context) {
  if(!caption || (isRichTextEmpty(caption.text) && isRichTextEmpty(caption.credit))) return;
  const container = element('div', styles.Padding, styles.Caption, 'secondary');
  if(!isRichTextEmpty(caption.text)) {
    const text = element('div', styles.CaptionText, 'text-bold');
    appendRichText(text, caption.text, context);
    container.append(text);
  }
  if(!isRichTextEmpty(caption.credit)) {
    const credit = element('div', styles.CaptionCredit);
    appendRichText(credit, caption.credit, context);
    container.append(credit);
  }
  target.append(container);
}

function mediaSize(media, fallbackWidth = 4, fallbackHeight = 3) {
  const size = media?.sizes?.findLast?.((value) => value.w && value.h) || media?.sizes?.[media.sizes.length - 1];
  return {
    width: media?.w || size?.w || fallbackWidth,
    height: media?.h || size?.h || fallbackHeight
  };
}

function setMediaRatio(container, media, paddings, fallbackWidth, fallbackHeight) {
  const size = mediaSize(media, fallbackWidth, fallbackHeight);
  container.style.setProperty('--aspect-ratio', String(size.width / size.height));
  container.style.setProperty('--paddings', String(paddings > 2 ? paddings : 0));
}

function trackLoad(context, promise) {
  if(!promise) return;
  context.loadPromises?.push(promise);
}

function appendPhoto(target, photo, context, paddings, caption) {
  const container = element('div', styles.Media);
  setMediaRatio(container, photo, paddings);
  container.addEventListener('click', context.openPage);
  target.append(container);
  trackLoad(context, wrapPhoto({
    photo,
    container,
    boxWidth: 400,
    boxHeight: 400,
    lazyLoadQueue: context.lazyLoadQueue,
    loadPromises: context.loadPromises,
    middleware: context.middleware,
    withoutPreloader: true
  }));
  appendCaption(target, caption, context);
}

function appendVideo(target, document, context, paddings, caption) {
  const container = element('div', styles.Media);
  setMediaRatio(container, document, paddings);
  container.addEventListener('click', context.openPage);
  target.append(container);
  trackLoad(context, wrapVideo({
    doc: document,
    container,
    boxWidth: 400,
    boxHeight: 400,
    group: context.animationGroup,
    lazyLoadQueue: context.lazyLoadQueue,
    loadPromises: context.loadPromises,
    middleware: context.middleware,
    noInfo: true,
    withPreview: true,
    withoutPreloader: true
  }));
  appendCaption(target, caption, context);
}

function appendAudio(target, document, block, context) {
  const wrapper = element('div', styles.Padding, styles.Audio);
  target.append(wrapper);
  const message = backend.model.richDocument.createAudioMessage({
    id: backend.model.richDocument.mediaIds(block).audioId,
    document,
    peerId: NULL_PEER_ID
  });
  const promise = wrapDocument({
    message,
    middleware: context.middleware,
    withTime: false,
    autoDownloadSize: 10 * 1024 * 1024,
    lazyLoadQueue: context.lazyLoadQueue
  }).then((node) => wrapper.append(node));
  trackLoad(context, promise);
  appendCaption(target, block.caption, context);
}

function renderTextBlock(tag, classList, text, context) {
  const node = element(tag, styles.Padding, ...classList);
  appendRichText(node, text, context);
  return node;
}

function renderChildren(target, blocks, context, paddings) {
  for(const block of blocks || []) target.append(renderBlock(block, context, paddings));
}

function renderList(block, blockKind, context, paddings) {
  const richDocModel = backend.model.richDocument;
  const ordered = blockKind === RichBlockKind.ORDERED_LIST;
  const list = element(ordered ? 'ol' : 'ul', styles.List, styles.BlockContainer, styles.BlockGutter, 'browser-default');
  if(ordered) {
    list.reversed = richDocModel.isReversed(block);
    if(block.start !== undefined) list.start = block.start;
    if(block.type) list.type = block.type;
  }
  for(const item of block.items || []) {
    const row = element('li', styles.ListItem);
    if(richDocModel.isListItemCheckbox(item)) {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = richDocModel.isListItemChecked(item);
      checkbox.disabled = true;
      checkbox.className = styles.TaskCheckbox;
      row.append(checkbox);
    }
    if(item.text) appendRichText(row, item.text, context);
    else renderChildren(row, item.blocks, context, paddings + 1);
    list.append(row);
  }
  return list;
}

function renderTable(block, context) {
  const richDocModel = backend.model.richDocument;
  const wrapper = element('div', styles.TableWrapper);
  if(!isRichTextEmpty(block.title)) {
    const title = element('div', styles.TableName);
    appendRichText(title, block.title, context);
    wrapper.append(title);
  }
  const scroller = element('div', styles.Table);
  const table = document.createElement('table');
  if(richDocModel.isBordered(block)) table.classList.add('bordered');
  if(richDocModel.isStriped(block)) table.classList.add('striped');
  for(const row of block.rows || []) {
    const tr = document.createElement('tr');
    for(const cell of row.cells || []) {
      const td = document.createElement(richDocModel.isCellHeader(cell) ? 'th' : 'td');
      if(cell.colspan) td.colSpan = cell.colspan;
      if(cell.rowspan) td.rowSpan = cell.rowspan;
      if(richDocModel.isCellAlignCenter(cell)) td.style.textAlign = 'center';
      else if(richDocModel.isCellAlignRight(cell)) td.style.textAlign = 'right';
      if(richDocModel.isCellValignMiddle(cell)) td.style.verticalAlign = 'middle';
      else if(richDocModel.isCellValignBottom(cell)) td.style.verticalAlign = 'bottom';
      appendRichText(td, cell.text, context);
      tr.append(td);
    }
    table.append(tr);
  }
  scroller.append(table);
  wrapper.append(scroller);
  return wrapper;
}

function renderDetails(block, context, paddings) {
  const wrapper = element('div', styles.Details);
  const summary = element('button', styles.DetailsSummary, 'hover-effect');
  summary.type = 'button';
  const icon = Icon('down', styles.DetailsIcon);
  const title = element('div', styles.DetailsTitle, 'text-bold');
  appendRichText(title, block.title, context);
  summary.append(icon, title);
  const border = element('div', styles.Border);
  const content = element('div', styles.DetailsContent);
  const inner = element('div', styles.DetailsContentInner);
  renderChildren(inner, block.blocks, context, paddings);
  content.append(inner);
  wrapper.append(summary, border, content);
  const setOpen = (open) => {
    icon.classList.toggle(styles.DetailsIconOpen, open);
    content.classList.toggle(styles.DetailsContentOpen, open);
    summary.setAttribute('aria-expanded', String(open));
  };
  let open = backend.model.richDocument.isOpen(block);
  setOpen(open);
  summary.addEventListener('click', () => setOpen(open = !open));
  context.details.set(wrapper, () => setOpen(open = true));
  return wrapper;
}

function renderRelatedArticles(block, context) {
  const fragment = document.createDocumentFragment();
  const heading = element('div', styles.SectionName);
  appendRichText(heading, block.title, context);
  fragment.append(heading);
  (block.articles || []).forEach((article, index) => {
    if(index) fragment.append(element('div', styles.Border));
    const wrapped = wrapUrl('tg://iv?url=' + encodeURIComponent(article.url));
    const link = element('a', styles.RelatedArticle, 'hover-effect');
    link.dir = 'auto';
    link.href = wrapped.url;
    if(wrapped.onclick) link.setAttribute('onclick', wrapped.onclick + '(this)');
    const title = element('div', styles.RelatedArticleTitle, 'text-bold');
    title.textContent = article.title;
    const description = element('div', styles.RelatedArticleDescription);
    description.textContent = article.description;
    const author = element('div', styles.RelatedArticleAuthor, 'secondary');
    const publishedAt = backend.model.richDocument.publishedAt(article);
    author.textContent = [article.author, publishedAt && formatFullSentTime(publishedAt, true)].filter(Boolean).join(' • ');
    link.append(title, description, author);
    fragment.append(link);
  });
  return fragment;
}

function renderEmbed(block, context, paddings) {
  const richDocModel = backend.model.richDocument;
  const fullWidth = richDocModel.isFullWidth(block);
  const fragment = document.createDocumentFragment();
  const container = element('div', styles.Media, styles.Embed, fullWidth ? styles.EmbedFullWidth : styles.EmbedAutoWidth);
  setMediaRatio(container, undefined, Math.max(fullWidth ? 0 : 2, paddings), block.w || 4, block.h || 3);
  const url = block.url || extractEmbedUrl(block.html);
  const html = url ? undefined : block.html;
  if(url || html) {
    const webView = new TelegramWebView({html, url, sandbox: getEmbedSandbox(html, url)});
    webView.iframe.classList.add(styles.EmbedIframe);
    webView.iframe.scrolling = richDocModel.isAllowScrolling(block) ? 'yes' : 'no';
    webView.iframe.allowFullscreen = true;
    container.append(webView.iframe);
    queueMicrotask(() => webView.onMount());
    context.middleware.onDestroy(() => webView.destroy());
    webView.addEventListener('resize_frame', ({height}) => {
      if(!height) return;
      container.classList.add(styles.EmbedHasHeight);
      container.style.setProperty('--height', height + 'px');
    });
  } else {
    const posterPhotoId = richDocModel.mediaIds(block).posterPhotoId;
    if(posterPhotoId) {
      const photo = context.page.photos.find((value) => value.id === posterPhotoId);
      if(photo) appendPhoto(container, photo, context, 0);
    }
  }
  fragment.append(container);
  const captionHost = document.createDocumentFragment();
  appendCaption(captionHost, block.caption, context);
  fragment.append(captionHost);
  return fragment;
}

function extractEmbedUrl(html) {
  try {
    const href = new DOMParser().parseFromString(html || '', 'text/html').querySelector('link[rel~="canonical" i]')?.getAttribute('href')?.trim();
    const url = href && new URL(href);
    return url && ['https:', 'http:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function getEmbedSandbox(html, url) {
  if(html) return EMBED_SANDBOX;
  try {
    return new URL(url, location.href).origin !== location.origin ? EMBED_SANDBOX + ' allow-same-origin' : EMBED_SANDBOX;
  } catch {
    return EMBED_SANDBOX;
  }
}

function renderBlock(block, context, paddings = 0) {
  const richDocModel = backend.model.richDocument;
  const blockKind = richDocModel.blockKind(block);
  const fragment = document.createDocumentFragment();
  switch(blockKind) {
    case RichBlockKind.TITLE:
    case RichBlockKind.HEADING_1:
      return renderTextBlock('h1', [styles.Title], block.text, context);
    case RichBlockKind.SUBTITLE:
      return renderTextBlock('h2', [styles.Subtitle, 'secondary'], block.text, context);
    case RichBlockKind.HEADING_2:
      return renderTextBlock('h2', [styles.Subtitle], block.text, context);
    case RichBlockKind.HEADER:
    case RichBlockKind.SUBHEADER: {
      const isHeader = blockKind === RichBlockKind.HEADER;
      const level = block.headingLevel;
      const tag = level ? `h${Math.min(level + 1, 6)}` : (isHeader ? 'h3' : 'h4');
      return renderTextBlock(tag, [isHeader ? styles.Header : styles.Subheader, level && styles[`HeadingH${level}`]], block.text, context);
    }
    case RichBlockKind.HEADING_3: return renderTextBlock('h3', [styles.Header], block.text, context);
    case RichBlockKind.HEADING_4: return renderTextBlock('h4', [styles.Subheader], block.text, context);
    case RichBlockKind.HEADING_5: return renderTextBlock('h5', [styles.Subheader], block.text, context);
    case RichBlockKind.HEADING_6: return renderTextBlock('h6', [styles.Subheader], block.text, context);
    case RichBlockKind.PARAGRAPH: return renderTextBlock('p', [styles.Paragraph], block.text, context);
    case RichBlockKind.THINKING: return renderTextBlock('p', [styles.Paragraph, 'secondary'], block.text, context);
    case RichBlockKind.FOOTER: return renderTextBlock('footer', [styles.Footer, 'secondary'], block.text, context);
    case RichBlockKind.KICKER: return renderTextBlock('div', [styles.Kicker, 'text-bold'], block.text, context);
    case RichBlockKind.PREFORMATTED: {
      const wrapper = element('div', styles.Padding, block.language === 'math' ? styles.MathBlockWrapper : styles.PreformattedWrapper);
      const source = richTextToString(block.text);
      if(block.language === 'math') {
        const math = element('span', styles.Latex, styles.LatexBlock);
        renderLatexInto(math, source, true);
        wrapper.append(math);
      } else {
        wrapper.append(wrapRichText(source, {
          entities: [backend.model.entity.create(EntityKind.PRE, {offset: 0, length: source.length, language: block.language || ''})]
        }));
      }
      return wrapper;
    }
    case RichBlockKind.MATH: {
      const wrapper = element('div', styles.Padding, styles.MathBlockWrapper);
      const math = element('span', styles.Latex, styles.LatexBlock);
      renderLatexInto(math, block.source, true);
      wrapper.append(math);
      return wrapper;
    }
    case RichBlockKind.DIVIDER: return element('div', styles.Divider);
    case RichBlockKind.LIST:
    case RichBlockKind.ORDERED_LIST: return renderList(block, blockKind, context, paddings);
    case RichBlockKind.BLOCKQUOTE:
    case RichBlockKind.PULLQUOTE: {
      const isPullquote = blockKind === RichBlockKind.PULLQUOTE;
      const isBlockquote = !isPullquote;
      const wrapper = element('div', isPullquote ? styles.Pullquote : styles.Padding, isBlockquote && styles.BlockquoteWrapper);
      const quote = element(
        isPullquote ? 'div' : 'blockquote',
        isBlockquote && styles.Blockquote,
        isBlockquote && 'quote-like',
        isBlockquote && 'quote-like-border',
        isBlockquote && 'quote-like-icon'
      );
      appendRichText(quote, block.text, context);
      if(!isRichTextEmpty(block.caption)) {
        const caption = element('div', styles.BlockquoteCaption, 'secondary');
        appendRichText(caption, block.caption, context);
        quote.append(caption);
      }
      wrapper.append(quote);
      return wrapper;
    }
    case RichBlockKind.BLOCKQUOTE_BLOCKS: {
      const wrapper = element('div', styles.Padding, styles.BlockquoteWrapper);
      const quote = element('blockquote', styles.Blockquote, styles.BlockquoteBlocks, styles.BlockContainer, 'quote-like', 'quote-like-border', 'quote-like-icon');
      renderChildren(quote, block.blocks, context, paddings + 1);
      wrapper.append(quote);
      return wrapper;
    }
    case RichBlockKind.COVER: {
      const cover = element('div', styles.Cover);
      cover.append(renderBlock(block.cover, context, paddings));
      return cover;
    }
    case RichBlockKind.PHOTO: {
      const photoId = richDocModel.mediaIds(block).photoId;
      const photo = context.page.photos.find((value) => value.id === photoId);
      if(photo) appendPhoto(fragment, photo, context, paddings, block.caption);
      return fragment;
    }
    case RichBlockKind.VIDEO: {
      const videoId = richDocModel.mediaIds(block).videoId;
      const document = context.page.documents.find((value) => value.id === videoId);
      if(document) appendVideo(fragment, document, context, paddings, block.caption);
      return fragment;
    }
    case RichBlockKind.AUDIO: {
      const audioId = richDocModel.mediaIds(block).audioId;
      const document = context.page.documents.find((value) => value.id === audioId);
      if(document) appendAudio(fragment, document, block, context);
      return fragment;
    }
    case RichBlockKind.CHANNEL: {
      const peerId = block.channel.id.toPeerId(true);
      const channel = element('button', styles.SectionName, styles.Channel, 'text-bold');
      channel.type = 'button';
      const title = new PeerTitle();
      channel.append(title.element);
      title.update({peerId});
      channel.addEventListener('click', () => appImManager.setInnerPeer({peerId}));
      return channel;
    }
    case RichBlockKind.AUTHOR_DATE: {
      const authorDate = element('div', styles.Padding, styles.AuthorDate, 'secondary', richDocModel.isRtl(context.page) && 'text-right');
      authorDate.dir = 'auto';
      if(!isRichTextEmpty(block.author)) {
        appendRichText(authorDate, block.author, context);
        authorDate.append(' • ');
      }
      const publishedAt = richDocModel.publishedAt(block);
      authorDate.append(publishedAt ? formatFullSentTime(publishedAt, true) : formatDate(new Date()));
      return authorDate;
    }
    case RichBlockKind.ANCHOR: {
      const anchor = element('div', styles.Anchor);
      anchor.id = context.randomId + block.name;
      return anchor;
    }
    case RichBlockKind.TABLE: return renderTable(block, context);
    case RichBlockKind.RELATED_ARTICLES: return renderRelatedArticles(block, context);
    case RichBlockKind.EMBED: return renderEmbed(block, context, paddings);
    case RichBlockKind.EMBED_POST: {
      const post = element('div', styles.Post, styles.BlockGutter);
      post.append(element('div', styles.PostBorder));
      const author = element('div', styles.PostAuthor, 'text-bold');
      author.textContent = block.author;
      const date = element('div', 'secondary');
      date.textContent = formatFullSentTime(block.date, true);
      const content = element('div', styles.BlockContainer);
      renderChildren(content, block.blocks, context, paddings + 1);
      post.append(author, date, content);
      return post;
    }
    case RichBlockKind.SLIDESHOW:
    case RichBlockKind.COLLAGE: {
      const media = element('div', blockKind === RichBlockKind.COLLAGE ? styles.Collage : styles.Slideshow);
      renderChildren(media, block.items, context, 0);
      fragment.append(media);
      appendCaption(fragment, block.caption, context);
      return fragment;
    }
    case RichBlockKind.MAP: {
      const map = element('a', styles.Map);
      map.href = makeGoogleMapsUrl(block.geo);
      map.target = '_blank';
      const location = getWebFileLocation(block.geo, block.w, block.h, block.zoom);
      const media = element('div', styles.Media);
      setMediaRatio(media, undefined, paddings, block.w, block.h);
      map.append(media, Icon('location', 'geo-pin'));
      trackLoad(context, wrapPhoto({photo: location, container: media, withoutPreloader: true, middleware: context.middleware}));
      fragment.append(map);
      appendCaption(fragment, block.caption, context);
      return fragment;
    }
    case RichBlockKind.DETAILS: return renderDetails(block, context, paddings);
    default: {
      const unsupported = element('div', styles.Padding, styles.Unsupported);
      unsupported.textContent = `Unsupported block: ${richDocModel.blockTypeName(block)}`;
      return unsupported;
    }
  }
}

function expandDetailsAncestors(context, target) {
  let details = target;
  while((details = findUpClassName(details, styles.Details))) {
    context.details.get(details)?.();
    details = details.parentElement;
  }
}

function handleContentClick(context, event) {
  const codeTarget = getCodeBlockClickTarget(event.target);
  if(codeTarget) {
    cancelEvent(event);
    if(codeTarget.isWrapToggle) toggleCodeBlockWrap(codeTarget);
    else {
      copyFromElement(codeTarget.code);
      toastNew({langPackKey: 'CodeCopied'});
    }
    return;
  }
  const anchor = findUpClassName(event.target, 'anchor-url');
  const match = anchor?.getAttribute('href')?.match(FRAGMENT_HREF_RE);
  if(!match) return;
  cancelEvent(event);
  const target = document.getElementById(context.randomId + match[1].slice(1));
  if(!target) return;
  expandDetailsAncestors(context, target);
  context.scrollToElement?.(target);
}

export function createRichMessageBubble(options) {
  const wrapper = element('div', styles.RichMessageWrapper);
  const instantView = element('div', styles.InstantView, styles.RichMessage, 'text-overflow-wrap');
  if(backend.model.richDocument.isRtl(options.page)) instantView.dir = 'auto';
  const content = element('div', styles.InstantViewContent);
  instantView.append(content);
  wrapper.append(instantView);

  const openPage = () => openInstantViewInAppBrowser({webPageId: backend.model.message.id(options.message), cachedPage: options.page});
  const context = {
    animationGroup: options.animationGroup,
    details: new WeakMap(),
    lazyLoadQueue: options.lazyLoadQueue,
    loadPromises: options.loadPromises,
    middleware: options.middleware,
    openPage,
    page: options.page,
    randomId: 'rich-message-' + options.message.peerId + '-' + backend.model.message.id(options.message) + '-',
    scrollToElement: options.scrollToElement,
    webPageId: backend.model.message.id(options.message)
  };
  renderChildren(content, options.page.blocks, context, 0);
  instantView.addEventListener('click', (event) => handleContentClick(context, event));

  if(isRichMessagePart(options.richMessage)) {
    const more = element('button', styles.RichMessageMore);
    more.type = 'button';
    more.append(i18n('Chat.Message.Ad.ReadMore'));
    let fullPage;
    let fullPagePromise;
    more.addEventListener('click', async(event) => {
      cancelEvent(event);
      if(fullPage) {
        openInstantViewInAppBrowser({webPageId: backend.model.message.id(options.message), cachedPage: fullPage});
        return;
      }
      more.disabled = true;
      more.replaceChildren(i18n('Loading'));
      try {
        fullPagePromise ||= backend.messages.getRichPage(options.message.peerId, backend.model.message.id(options.message))
          .then((richMessage) => richMessage && richMessageToPage(richMessage));
        fullPage = await fullPagePromise;
        if(fullPage) openInstantViewInAppBrowser({webPageId: backend.model.message.id(options.message), cachedPage: fullPage});
      } catch {
        fullPagePromise = undefined;
      } finally {
        more.disabled = false;
        more.replaceChildren(i18n('Chat.Message.Ad.ReadMore'));
      }
    });
    wrapper.append(more);
  }

  return wrapper;
}
