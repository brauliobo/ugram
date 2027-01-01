import backend from '@backend';
import {RichBlockKind, RichListItemKind, RichTextKind} from '@backend/model';
import styles from '@components/instantView.module.scss';
import wrapTelegramRichText from '@lib/richTextProcessor/wrapTelegramRichText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import documentFragmentToNodes from '@helpers/dom/documentFragmentToNodes';
import {hydrateInlineMath, Latex} from '@components/instantViewMath';
import GeoPin from '@components/geoPin';
import Slideshow from '@components/slideshow';
import PhotoTsx from '@components/wrappers/photoTsx';
import VideoTsx from '@components/wrappers/videoTsx';
import DocumentTsx from '@components/wrappers/documentTsx';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import {formatDate, formatFullSentTime} from '@helpers/date';
import makeGoogleMapsUrl from '@helpers/makeGoogleMapsUrl';
import getWebFileLocation from '@helpers/getWebFileLocation';
import {appendContent} from '@components/sharedMedia/dom';
import Icon from '@components/icon';
import {NULL_PEER_ID} from '@backend/constants';

const FRAGMENT_HREF_RE = /^(?:[a-z]+:\/\/)?(#[^#?]+)$/i;

function isRichTextEmpty(text) {
  if(!text) return true;
  const kind = backend.model.richDocument.textKind(text);
  return kind === RichTextKind.EMPTY || (kind === RichTextKind.PLAIN && !text.text.trim());
}

function richTextToString(text) {
  if(!text) return '';
  const kind = backend.model.richDocument.textKind(text);
  if(kind === RichTextKind.EMPTY) return '';
  if(kind === RichTextKind.PLAIN) return text.text;
  if(kind === RichTextKind.CONCAT) return text.texts.map(richTextToString).join('');
  return richTextToString(text.text);
}

function renderRichText(text, context) {
  const {text: value, entities} = wrapTelegramRichText(text, {
    webPageId: context.webPageId,
    url: context.page.url,
    randomId: context.randomId
  });
  const fragment = wrapRichText(value, {entities});
  fragment.querySelectorAll('[onclick="tg_iv(this)"]').forEach((element) => element.classList.add(styles.Anchor));
  fragment.querySelectorAll('a.anchor-url[onclick="showMaskedAlert(this)"]').forEach((element) => {
    if(FRAGMENT_HREF_RE.test(element.getAttribute('href') || '')) element.removeAttribute('onclick');
  });
  hydrateInlineMath(fragment);
  return documentFragmentToNodes(fragment);
}

function appendRichText(target, text, context) {
  appendContent(target, renderRichText(text, context));
}

function blockClass(...names) {
  return classNames(styles.Padding, ...names);
}

function classNames(...names) {
  return names.filter(Boolean).join(' ');
}

function captionElement(caption, context) {
  if(isRichTextEmpty(caption)) return;
  const element = document.createElement('div');
  element.className = styles.Caption;
  appendRichText(element, caption, context);
  return element;
}

function renderMedia(photo, props, context, isVideo) {
  const element = isVideo ? VideoTsx({...props, doc: photo}) : PhotoTsx({...props, photo});
  return element;
}

function renderBlock(block, context, options = {}) {
  const richDocModel = backend.model.richDocument;
  const blockKind = richDocModel.blockKind(block);
  const padding = options.paddings ?? 2;
  let element;
  switch(blockKind) {
    case RichBlockKind.TITLE:
    case RichBlockKind.HEADING_1:
      element = document.createElement('h1');
      element.className = blockClass(styles.Title);
      appendRichText(element, block.text, context);
      return element;
    case RichBlockKind.SUBTITLE:
    case RichBlockKind.HEADING_2:
      element = document.createElement('h2');
      element.className = blockClass(styles.Subtitle, blockKind === RichBlockKind.SUBTITLE && 'secondary');
      appendRichText(element, block.text, context);
      return element;
    case RichBlockKind.HEADER:
    case RichBlockKind.SUBHEADER:
    case RichBlockKind.HEADING_3:
    case RichBlockKind.HEADING_4:
    case RichBlockKind.HEADING_5:
    case RichBlockKind.HEADING_6: {
      const isHeader = blockKind === RichBlockKind.HEADER || blockKind === RichBlockKind.HEADING_3;
      const level = block.headingLevel ? Math.min(block.headingLevel + 1, 6) : (isHeader ? 3 : 4);
      element = document.createElement(`h${level}`);
      element.className = blockClass(isHeader ? styles.Header : styles.Subheader, styles[`HeadingH${level}`]);
      appendRichText(element, block.text, context);
      return element;
    }
    case RichBlockKind.PARAGRAPH:
      element = document.createElement('p');
      element.className = blockClass(styles.Paragraph);
      appendRichText(element, block.text, context);
      return element;
    case RichBlockKind.PREFORMATTED: {
      const code = richTextToString(block.text);
      if(block.language === 'math') {
        element = document.createElement('div');
        element.className = blockClass(styles.MathBlockWrapper);
        element.append(Latex({source: code, isBlock: true}));
        return element;
      }
      element = document.createElement('div');
      element.className = blockClass(styles.PreformattedWrapper);
      const pre = document.createElement('pre');
      pre.textContent = code;
      element.append(pre);
      return element;
    }
    case RichBlockKind.MATH:
      element = document.createElement('div');
      element.className = blockClass(styles.MathBlockWrapper);
      element.append(Latex({source: block.source, isBlock: true}));
      return element;
    case RichBlockKind.FOOTER:
      element = document.createElement('footer');
      element.className = blockClass(styles.Footer, 'secondary');
      appendRichText(element, block.text, context);
      return element;
    case RichBlockKind.DIVIDER:
      element = document.createElement('div');
      element.className = styles.Divider;
      return element;
    case RichBlockKind.LIST:
    case RichBlockKind.ORDERED_LIST: {
      const ordered = blockKind === RichBlockKind.ORDERED_LIST;
      element = document.createElement(ordered ? 'ol' : 'ul');
      element.className = classNames(styles.List, styles.BlockContainer, styles.BlockGutter, 'browser-default');
      if(ordered && block.start !== undefined) element.start = block.start;
      block.items.forEach((item) => {
        const li = document.createElement('li');
        li.className = styles.ListItem;
        const itemKind = richDocModel.listItemKind(item);
        if(itemKind === RichListItemKind.TEXT || itemKind === RichListItemKind.ORDERED_TEXT) {
          appendRichText(li, item.text, context);
        } else {
          item.blocks?.forEach((child) => li.append(renderBlock(child, context, {paddings: padding + 1})));
        }
        element.append(li);
      });
      return element;
    }
    case RichBlockKind.BLOCKQUOTE: {
      element = document.createElement('div');
      element.className = blockClass(styles.BlockquoteWrapper);
      const quote = document.createElement('blockquote');
      quote.className = classNames('quote-like', 'quote-like-border', 'quote-like-icon', styles.Blockquote);
      appendRichText(quote, block.text, context);
      if(!isRichTextEmpty(block.caption)) {
        const caption = document.createElement('div');
        caption.className = classNames(styles.BlockquoteCaption, 'secondary');
        appendRichText(caption, block.caption, context);
        quote.append(caption);
      }
      element.append(quote);
      return element;
    }
    case RichBlockKind.BLOCKQUOTE_BLOCKS: {
      element = document.createElement('div');
      element.className = blockClass(styles.BlockquoteWrapper);
      const blockQuote = document.createElement('blockquote');
      blockQuote.className = classNames('quote-like', 'quote-like-border', 'quote-like-icon', styles.Blockquote, styles.BlockquoteBlocks, styles.BlockContainer);
      block.blocks?.forEach((child) => blockQuote.append(renderBlock(child, context, {paddings: padding + 1})));
      element.append(blockQuote);
      return element;
    }
    case RichBlockKind.COVER:
      element = document.createElement('div');
      element.className = styles.Cover;
      element.append(renderBlock(block.cover, context, options));
      return element;
    case RichBlockKind.PHOTO: {
      const {photoId, webPageId} = richDocModel.mediaIds(block);
      const photo = context.page.photos?.find((item) => item.id === photoId);
      if(!photo) return document.createComment('missing instant-view photo');
      element = renderMedia(photo, {class: styles.Media, withoutPreloader: true, onClick: () => context.openMedia?.(photo, block.caption, webPageId, block.url)}, context, false);
      const wrapper = document.createDocumentFragment();
      wrapper.append(element, captionElement(block.caption, context));
      return wrapper;
    }
    case RichBlockKind.VIDEO: {
      const {videoId} = richDocModel.mediaIds(block);
      const doc = context.page.documents?.find((item) => item.id === videoId);
      if(!doc) return document.createComment('missing instant-view video');
      element = renderMedia(doc, {class: styles.Media, withoutPreloader: true, withPreview: true, noInfo: true, onClick: () => context.openMedia?.(doc, block.caption)}, context, true);
      const wrapper = document.createDocumentFragment();
      wrapper.append(element, captionElement(block.caption, context));
      return wrapper;
    }
    case RichBlockKind.AUDIO: {
      const {audioId} = richDocModel.mediaIds(block);
      const doc = context.page.documents?.find((item) => item.id === audioId);
      if(!doc) return document.createComment('missing instant-view audio');
      const message = richDocModel.createAudioMessage({id: audioId, document: doc, peerId: NULL_PEER_ID});
      element = DocumentTsx({class: classNames(styles.Padding, styles.Audio), message, withTime: false, autoDownloadSize: 10 * 1024 * 1024});
      const wrapper = document.createDocumentFragment();
      wrapper.append(element, captionElement(block.caption, context));
      return wrapper;
    }
    case RichBlockKind.AUTHOR_DATE:
      element = document.createElement('div');
      element.className = classNames(styles.Padding, styles.AuthorDate, 'secondary', richDocModel.isRtl(context.page) && 'text-right');
      if(!isRichTextEmpty(block.author)) {
        appendRichText(element, block.author, context);
        element.append(' • ');
      }
      element.append(richDocModel.publishedAt(block) ? formatFullSentTime(richDocModel.publishedAt(block), true) : formatDate(new Date()));
      return element;
    case RichBlockKind.ANCHOR:
      element = document.createElement('div');
      element.className = styles.Anchor;
      element.id = context.randomId + block.name;
      return element;
    case RichBlockKind.EMBED: {
      element = document.createElement('div');
      element.className = classNames(styles.Media, styles.Embed, richDocModel.isFullWidth(block) ? styles.EmbedFullWidth : styles.EmbedAutoWidth);
      const iframe = document.createElement('iframe');
      iframe.className = styles.EmbedIframe;
      iframe.setAttribute('sandbox', 'allow-scripts allow-popups allow-forms allow-modals');
      iframe.allowFullscreen = true;
      iframe.src = block.url || 'about:blank';
      element.append(iframe);
      return element;
    }
    case RichBlockKind.SLIDESHOW:
      element = Slideshow({class: styles.Slideshow, items: block.items, children: (item) => renderBlock(item, context, {paddings: 0, noCaption: true})});
      return [element, captionElement(block.caption, context)];
    case RichBlockKind.MAP: {
      const geo = block.geo;
      element = document.createElement('a');
      element.className = styles.Map;
      element.href = makeGoogleMapsUrl(geo);
      element.target = '_blank';
      const location = getWebFileLocation(geo, block.w, block.h, block.zoom);
      element.append(renderMedia(location, {class: styles.Media, withoutPreloader: true}, context, false), GeoPin(), captionElement(block.caption, context));
      return element;
    }
    case RichBlockKind.KICKER:
    case RichBlockKind.THINKING:
    case RichBlockKind.PULLQUOTE:
      element = document.createElement(blockKind === RichBlockKind.THINKING ? 'p' : 'div');
      element.className = blockClass(
        blockKind === RichBlockKind.KICKER ? styles.Kicker : blockKind === RichBlockKind.THINKING ? styles.Paragraph : styles.Pullquote,
        blockKind === RichBlockKind.THINKING && 'secondary'
      );
      appendRichText(element, block.text, context);
      if(!isRichTextEmpty(block.caption)) element.append(captionElement(block.caption, context));
      return element;
    case RichBlockKind.DETAILS: {
      element = document.createElement('details');
      element.className = styles.Details;
      element.open = richDocModel.isOpen(block);
      const summary = document.createElement('summary');
      summary.className = classNames(styles.DetailsSummary, 'hover-effect');
      summary.append(Icon('down', styles.DetailsIcon), renderRichText(block.title, context));
      const content = document.createElement('div');
      content.className = styles.DetailsContentInner;
      block.blocks?.forEach((child) => content.append(renderBlock(child, context, options)));
      element.append(summary, content);
      return element;
    }
    case RichBlockKind.RELATED_ARTICLES:
      element = document.createElement('section');
      element.className = styles.SectionName;
      appendRichText(element, block.title, context);
      block.articles?.forEach((article) => {
        const link = document.createElement('a');
        link.className = classNames(styles.RelatedArticle, 'hover-effect');
        const wrapped = wrapUrl(`tg://iv?url=${encodeURIComponent(article.url)}`);
        link.href = wrapped.url;
        link.addEventListener('click', (event) => {
          event.preventDefault();
          wrapped.onclick?.(link);
        });
        const title = document.createElement('div');
        title.className = classNames(styles.RelatedArticleTitle, 'text-bold');
        appendRichText(title, richDocModel.createText(RichTextKind.PLAIN, {text: article.title}), context);
        link.append(title);
        element.append(link);
      });
      return element;
    default:
      element = document.createElement('div');
      element.className = classNames(styles.Padding, styles.Unsupported);
      element.textContent = `Unsupported block: ${richDocModel.blockTypeName(block)}`;
      return element;
  }
}

export function InstantViewBlocks(props = {}) {
  const context = {
    page: props.page,
    webPageId: props.webPageId,
    randomId: `iv-${Math.random().toString(36).slice(2)}`,
    openMedia: props.openMedia,
    collapse: props.collapse
  };
  const root = document.createElement('div');
  root.dir = backend.model.richDocument.isRtl(props.page) ? 'auto' : '';
  root.className = classNames(styles.InstantView, props.class, 'text-overflow-wrap');
  const content = document.createElement('div');
  content.className = classNames(styles.InstantViewContent, props.contentClass);
  props.page?.blocks?.forEach((block) => appendContent(content, renderBlock(block, context, {paddings: props.paddings ?? 2})));
  root.append(content);
  root.addEventListener('click', (event) => {
    const anchor = event.target.closest?.('a.anchor-url');
    const href = anchor?.getAttribute('href') || '';
    const match = href.match(FRAGMENT_HREF_RE);
    if(!match) return;
    event.preventDefault();
    const anchorId = context.randomId + match[1];
    const target = Array.from(root.querySelectorAll('[id]')).find((item) => item.id === anchorId);
    target?.scrollIntoView({behavior: 'smooth', block: 'start'});
  });
  return root;
}

export function InstantView(props = {}) {
  const root = InstantViewBlocks(props);
  props.onReady?.();
  if(props.anchor) queueMicrotask(() => {
    const anchorId = root.querySelector(`[id$="${props.anchor}"]`)?.id;
    if(!anchorId) return;
    Array.from(root.querySelectorAll('[id]')).find((item) => item.id === anchorId)?.scrollIntoView();
  });
  return root;
}

export {renderBlock, renderRichText, richTextToString};
