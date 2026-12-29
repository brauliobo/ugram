import {parseArgs, parsePositiveInt, formatTable, formatTimestamp, truncateText} from './format.mjs';

async function evalView(send, target, expression, {accountId, timeoutMs = 25000} = {}) {
  const res = await send('renderer.evaluate', {
    target,
    expression,
    ...(accountId ? {accountId} : {})
  }, {timeoutMs});
  return res?.value;
}

async function ensureServiceUrl(send, target, url, {switchTab = false, accountId, timeoutMs = 20000} = {}) {
  const acc = accountId ? {accountId} : {};
  if(switchTab) {
    await send('view.switch', {mode: target});
  }
  if(url) {
    await send('view.navigate', {target, url, ...acc});
  }
  await send('view.waitReady', {target, timeoutMs, ...acc}).catch(() => {});
}

// ============================================================================
// X (Twitter)
// ============================================================================

function normalizeXUrl(raw) {
  if(!raw) {
    return 'https://x.com/home';
  }
  const trimmed = String(raw).trim();
  if(/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if(trimmed.startsWith('@')) {
    return `https://x.com/${trimmed.slice(1)}`;
  }
  return `https://x.com/${trimmed.replace(/^\/+/, '')}`;
}

const X_SCRAPE_TWEETS_FN = `async function scrapeTweets(limit, waitMs = 8000) {
  const deadline = Date.now() + waitMs;
  while(Date.now() < deadline) {
    if(document.querySelector('article[data-testid="tweet"]')) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const articles = Array.from(document.querySelectorAll('article[data-testid="tweet"]')).slice(0, limit);
  return articles.map((article) => {
    const timeEl = article.querySelector('time');
    const linkEl = timeEl?.closest('a') || article.querySelector('a[href*="/status/"]');
    const url = linkEl ? new URL(linkEl.getAttribute('href'), location.origin).href : '';
    const userEl = article.querySelector('[data-testid="User-Name"]');
    const userLines = (userEl?.innerText || '').split('\\n').map((s) => s.trim()).filter(Boolean);
    const author = userLines[0] || '';
    const handle = userLines.find((s) => s.startsWith('@')) || '';
    const textEl = article.querySelector('[data-testid="tweetText"]');
    const text = (textEl?.innerText || '').trim();
    const hasMedia = Boolean(
      article.querySelector('[data-testid="tweetPhoto"], [data-testid="videoPlayer"], [data-testid="card.wrapper"], video')
    );
    const time = timeEl?.getAttribute('datetime') || timeEl?.innerText || '';
    return {url, author, handle, text, hasMedia, time};
  });
}`;

function formatTweetsHuman(data) {
  const tweets = data?.tweets || [];
  if(!tweets.length) {
    return 'No tweets found.';
  }
  return tweets.map((t, i) => [
    `${i + 1}. ${t.author || t.handle || 'Unknown'}${t.handle && t.author !== t.handle ? ` (${t.handle})` : ''}${t.time ? ` · ${t.time}` : ''}${t.hasMedia ? ' [media]' : ''}`,
    t.text ? `   ${truncateText(t.text, 180)}` : '',
    t.url ? `   ${t.url}` : ''
  ].filter(Boolean).join('\n')).join('\n\n');
}

export async function runXCommand(send, argv) {
  const sub = argv[0] || 'status';
  const rest = argv.slice(1);
  const {flags, positional} = parseArgs(rest, {
    booleanFlags: ['draft', 'switch'],
    valueFlags:   ['limit', 'account', 'timeout']
  });
  const accountId = flags.account;
  const limit = parsePositiveInt(flags.limit, '--limit', 20);
  const timeoutMs = parsePositiveInt(flags.timeout, '--timeout', 20000);

  if(sub === 'status') {
    const views = await send('view.list');
    const view = (views?.views || []).find((v) => v.mode === 'x' || v.target === 'x') || null;
    const info = await evalView(send, 'x', `(() => {
      const profileLink = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
      const href = profileLink?.getAttribute('href') || '';
      const handle = href && href.startsWith('/') ? '@' + href.slice(1).split('/')[0] : '';
      return {
        url: location.href,
        title: document.title,
        loggedIn: Boolean(profileLink || document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]')),
        handle
      };
    })()`, {accountId, timeoutMs: 10000}).catch(() => ({url: view?.url || '', title: view?.title || '', loggedIn: false, handle: ''}));
    const data = {mode: 'x', active: views?.activeMode === 'x', unreadCount: view?.unreadCount || 0, ...info};
    return {
      data,
      human: (d) => `X: ${d.loggedIn ? `logged in${d.handle ? ` as ${d.handle}` : ''}` : 'not logged in / loading'} | ${d.url}`
    };
  }

  if(sub === 'open') {
    const url = positional[0] ? normalizeXUrl(positional[0]) : undefined;
    await ensureServiceUrl(send, 'x', url, {switchTab: true, accountId, timeoutMs});
    const info = await evalView(send, 'x', '({url: location.href, title: document.title})', {accountId}).catch(() => ({url: url || 'https://x.com/home', title: 'X'}));
    return {
      data:  {mode: 'x', ...info},
      human: (d) => `Opened X: ${d.url}`
    };
  }

  if(sub === 'feed' || sub === 'messages' || sub === 'read') {
    await ensureServiceUrl(send, 'x', undefined, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const tweets = await evalView(send, 'x', `(async () => {
      ${X_SCRAPE_TWEETS_FN}
      return await scrapeTweets(${limit});
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'x', source: 'feed', count: tweets.length, tweets},
      human: formatTweetsHuman
    };
  }

  if(sub === 'likes') {
    await ensureServiceUrl(send, 'x', undefined, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const handlePath = await evalView(send, 'x', `(() => {
      const a = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
      return a?.getAttribute('href') || '';
    })()`, {accountId});
    if(!handlePath) {
      throw new Error('Could not detect logged-in X profile handle (make sure X is logged in)');
    }
    const likesUrl = `https://x.com/${handlePath.replace(/^\/+/, '').split('/')[0]}/likes`;
    await ensureServiceUrl(send, 'x', likesUrl, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const tweets = await evalView(send, 'x', `(async () => {
      ${X_SCRAPE_TWEETS_FN}
      return await scrapeTweets(${limit});
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'x', source: 'likes', url: likesUrl, count: tweets.length, tweets},
      human: formatTweetsHuman
    };
  }

  if(sub === 'bookmarks') {
    const bookmarksUrl = 'https://x.com/i/bookmarks';
    await ensureServiceUrl(send, 'x', bookmarksUrl, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const tweets = await evalView(send, 'x', `(async () => {
      ${X_SCRAPE_TWEETS_FN}
      return await scrapeTweets(${limit});
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'x', source: 'bookmarks', url: bookmarksUrl, count: tweets.length, tweets},
      human: formatTweetsHuman
    };
  }

  if(sub === 'search') {
    const query = positional.join(' ').trim();
    if(!query) {
      throw new Error('Usage: ugram x search <query> [--limit 20]');
    }
    const searchUrl = `https://x.com/search?q=${encodeURIComponent(query)}&src=typed_query&f=live`;
    await ensureServiceUrl(send, 'x', searchUrl, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const tweets = await evalView(send, 'x', `(async () => {
      ${X_SCRAPE_TWEETS_FN}
      return await scrapeTweets(${limit});
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'x', source: 'search', query, url: searchUrl, count: tweets.length, tweets},
      human: formatTweetsHuman
    };
  }

  if(sub === 'post' || sub === 'send') {
    const text = positional.join(' ').trim();
    if(!text) {
      throw new Error('Usage: ugram x post <text...> [--draft]');
    }
    const isDraft = Boolean(flags.draft);
    await ensureServiceUrl(send, 'x', 'https://x.com/compose/post', {switchTab: true, accountId, timeoutMs});
    const result = await evalView(send, 'x', `(async () => {
      const text = ${JSON.stringify(text)};
      const isDraft = ${JSON.stringify(isDraft)};
      const deadline = Date.now() + 10000;
      let box = null;
      while(Date.now() < deadline) {
        box = document.querySelector('[data-testid="tweetTextarea_0"]');
        if(box) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      if(!box) throw new Error('X post composer not found (are you logged in?)');
      box.focus();
      document.execCommand?.('insertText', false, text);
      await new Promise((r) => setTimeout(r, 300));
      if(isDraft) {
        return {posted: false, draft: true, text};
      }
      const btn = document.querySelector('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]');
      if(!btn) throw new Error('X Post submit button not found');
      if(btn.getAttribute('aria-disabled') === 'true' || btn.disabled) {
        throw new Error('X Post submit button is disabled');
      }
      btn.click();
      await new Promise((r) => setTimeout(r, 800));
      return {posted: true, draft: false, text};
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'x', ...result},
      human: (d) => d.draft ? `Drafted X post: ${truncateText(d.text, 80)}` : `Posted to X: ${truncateText(d.text, 80)}`
    };
  }

  if(sub === 'like' || sub === 'bookmark') {
    const rawUrl = positional[0];
    if(!rawUrl) {
      throw new Error(`Usage: ugram x ${sub} <tweet-url>`);
    }
    const url = normalizeXUrl(rawUrl);
    await ensureServiceUrl(send, 'x', url, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const action = sub;
    const result = await evalView(send, 'x', `(async () => {
      const action = ${JSON.stringify(action)};
      const deadline = Date.now() + 10000;
      let article = null;
      while(Date.now() < deadline) {
        article = document.querySelector('article[data-testid="tweet"]');
        if(article) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      if(!article) throw new Error('Tweet article not found');
      const doneSel = action === 'like' ? '[data-testid="unlike"]' : '[data-testid="removeBookmark"]';
      const todoSel = action === 'like' ? '[data-testid="like"]' : '[data-testid="bookmark"]';
      if(article.querySelector(doneSel)) {
        return {action, url: location.href, alreadyDone: true, toggled: false};
      }
      const btn = article.querySelector(todoSel);
      if(!btn) throw new Error('Action button not found: ' + todoSel);
      btn.click();
      await new Promise((r) => setTimeout(r, 350));
      return {action, url: location.href, alreadyDone: false, toggled: true};
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'x', ...result},
      human: (d) => d.alreadyDone ? `Already ${d.action}d: ${d.url}` : `${d.action === 'like' ? 'Liked' : 'Bookmarked'}: ${d.url}`
    };
  }

  throw new Error(`Unknown X subcommand: ${sub}. Expected: status, open, feed, likes, bookmarks, search, post, like, bookmark`);
}

// ============================================================================
// Reddit
// ============================================================================

function normalizeRedditUrl(raw) {
  if(!raw) {
    return 'https://www.reddit.com/';
  }
  const trimmed = String(raw).trim();
  if(/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if(/^r\//i.test(trimmed)) {
    return `https://www.reddit.com/${trimmed}/`;
  }
  if(/^u\//i.test(trimmed)) {
    return `https://www.reddit.com/user/${trimmed.slice(2)}/`;
  }
  return `https://www.reddit.com/${trimmed.replace(/^\/+/, '')}`;
}

const REDDIT_SCRAPE_POSTS_FN = `async function scrapeRedditPosts(limit, waitMs = 8000) {
  const deadline = Date.now() + waitMs;
  while(Date.now() < deadline) {
    if(document.querySelector('shreddit-post, .thing.link, [data-testid="post-container"]')) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const shredditPosts = Array.from(document.querySelectorAll('shreddit-post'));
  if(shredditPosts.length) {
    return shredditPosts.slice(0, limit).map((el) => {
      const permalink = el.getAttribute('permalink') || '';
      const url = permalink ? new URL(permalink, location.origin).href : (el.getAttribute('content-href') || '');
      return {
        url,
        title: (el.getAttribute('post-title') || el.querySelector('[slot="title"]')?.textContent || '').trim(),
        subreddit: el.getAttribute('subreddit-prefixed-name') || el.getAttribute('subreddit-name') || '',
        author: el.getAttribute('author') ? 'u/' + el.getAttribute('author') : '',
        score: el.getAttribute('score') ? Number(el.getAttribute('score')) : null
      };
    });
  }
  const oldPosts = Array.from(document.querySelectorAll('.thing.link'));
  if(oldPosts.length) {
    return oldPosts.slice(0, limit).map((el) => {
      const titleEl = el.querySelector('a.title');
      const permalink = el.getAttribute('data-permalink') || '';
      const url = permalink ? new URL(permalink, location.origin).href : (titleEl?.href || '');
      const scoreText = el.querySelector('.score.unvoted')?.textContent || '';
      const score = Number.parseInt(scoreText, 10);
      return {
        url,
        title: (titleEl?.textContent || '').trim(),
        subreddit: el.getAttribute('data-subreddit-prefixed') || '',
        author: el.getAttribute('data-author') ? 'u/' + el.getAttribute('data-author') : '',
        score: Number.isFinite(score) ? score : null
      };
    });
  }
  return [];
}`;

function formatRedditPostsHuman(data) {
  const posts = data?.posts || [];
  if(!posts.length) {
    return 'No Reddit posts found.';
  }
  return posts.map((p, i) => [
    `${i + 1}. ${p.title || '(untitled)'}`,
    `   ${[p.subreddit, p.author, p.score != null ? `score:${p.score}` : ''].filter(Boolean).join(' · ')}`,
    p.url ? `   ${p.url}` : ''
  ].filter(Boolean).join('\n')).join('\n\n');
}

export async function runRedditCommand(send, argv) {
  const sub = argv[0] || 'status';
  const rest = argv.slice(1);
  const {flags, positional} = parseArgs(rest, {
    booleanFlags: ['switch'],
    valueFlags:   ['limit', 'account', 'timeout']
  });
  const accountId = flags.account;
  const limit = parsePositiveInt(flags.limit, '--limit', 20);
  const timeoutMs = parsePositiveInt(flags.timeout, '--timeout', 20000);

  if(sub === 'status') {
    const views = await send('view.list');
    const view = (views?.views || []).find((v) => v.mode === 'reddit' || v.target === 'reddit') || null;
    const info = await evalView(send, 'reddit', `(async () => {
      let username = '';
      try {
        const res = await fetch('/api/me.json', {credentials: 'include'});
        if(res.ok) {
          const json = await res.json();
          username = json?.data?.name || '';
        }
      } catch(e) {}
      return {
        url: location.href,
        title: document.title,
        loggedIn: Boolean(username),
        username: username ? 'u/' + username : ''
      };
    })()`, {accountId, timeoutMs: 10000}).catch(() => ({url: view?.url || '', title: view?.title || '', loggedIn: false, username: ''}));
    const data = {mode: 'reddit', active: views?.activeMode === 'reddit', unreadCount: view?.unreadCount || 0, ...info};
    return {
      data,
      human: (d) => `Reddit: ${d.loggedIn ? `logged in as ${d.username}` : 'not logged in / loading'} | ${d.url}`
    };
  }

  if(sub === 'open') {
    const url = positional[0] ? normalizeRedditUrl(positional[0]) : undefined;
    await ensureServiceUrl(send, 'reddit', url, {switchTab: true, accountId, timeoutMs});
    const info = await evalView(send, 'reddit', '({url: location.href, title: document.title})', {accountId}).catch(() => ({url: url || 'https://www.reddit.com/', title: 'Reddit'}));
    return {
      data:  {mode: 'reddit', ...info},
      human: (d) => `Opened Reddit: ${d.url}`
    };
  }

  if(sub === 'feed' || sub === 'messages' || sub === 'read') {
    await ensureServiceUrl(send, 'reddit', undefined, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const posts = await evalView(send, 'reddit', `(async () => {
      ${REDDIT_SCRAPE_POSTS_FN}
      return await scrapeRedditPosts(${limit});
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'reddit', source: 'feed', count: posts.length, posts},
      human: formatRedditPostsHuman
    };
  }

  if(sub === 'saved') {
    await ensureServiceUrl(send, 'reddit', undefined, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const username = await evalView(send, 'reddit', `(async () => {
      try {
        const res = await fetch('/api/me.json', {credentials: 'include'});
        if(res.ok) {
          const json = await res.json();
          if(json?.data?.name) return json.data.name;
        }
      } catch(e) {}
      const profileLink = document.querySelector('a[href*="/user/"]');
      const match = profileLink?.getAttribute('href')?.match(/\\/user\\/([^/]+)/);
      return match ? match[1] : '';
    })()`, {accountId});
    if(!username) {
      throw new Error('Could not detect logged-in Reddit username (make sure Reddit is logged in)');
    }
    const savedUrl = `https://www.reddit.com/user/${encodeURIComponent(username)}/saved/`;
    await ensureServiceUrl(send, 'reddit', savedUrl, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const posts = await evalView(send, 'reddit', `(async () => {
      ${REDDIT_SCRAPE_POSTS_FN}
      return await scrapeRedditPosts(${limit});
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'reddit', source: 'saved', url: savedUrl, count: posts.length, posts},
      human: formatRedditPostsHuman
    };
  }

  if(sub === 'search') {
    const query = positional.join(' ').trim();
    if(!query) {
      throw new Error('Usage: ugram reddit search <query> [--limit 20]');
    }
    const searchUrl = `https://www.reddit.com/search/?q=${encodeURIComponent(query)}`;
    await ensureServiceUrl(send, 'reddit', searchUrl, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const posts = await evalView(send, 'reddit', `(async () => {
      ${REDDIT_SCRAPE_POSTS_FN}
      return await scrapeRedditPosts(${limit});
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'reddit', source: 'search', query, url: searchUrl, count: posts.length, posts},
      human: formatRedditPostsHuman
    };
  }

  if(sub === 'upvote' || sub === 'save') {
    const rawUrl = positional[0];
    if(!rawUrl) {
      throw new Error(`Usage: ugram reddit ${sub} <post-url>`);
    }
    const url = normalizeRedditUrl(rawUrl);
    await ensureServiceUrl(send, 'reddit', url, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const result = await evalView(send, 'reddit', `(async () => {
      const action = ${JSON.stringify(sub)};
      const deadline = Date.now() + 10000;
      let post = null;
      while(Date.now() < deadline) {
        post = document.querySelector('shreddit-post') || document.querySelector('.thing.link');
        if(post) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      if(!post) throw new Error('Reddit post not found');

      if(post.tagName && post.tagName.toLowerCase() === 'shreddit-post') {
        const root = post.shadowRoot || post;
        if(action === 'upvote') {
          const btn = root.querySelector('button[upvote], button[aria-label*="Upvote" i], [data-click-id="upvote"]');
          if(!btn) throw new Error('Upvote button not found');
          if(btn.getAttribute('aria-pressed') === 'true') {
            return {action, url: location.href, alreadyDone: true, toggled: false};
          }
          btn.click();
          return {action, url: location.href, alreadyDone: false, toggled: true};
        }
        const saveBtn = document.querySelector('shreddit-post-overflow-menu')?.shadowRoot?.querySelector('[aria-label*="Save" i], li[role="menuitem"]') ||
          root.querySelector('button[aria-label*="Save" i]');
        if(saveBtn) {
          saveBtn.click();
          return {action, url: location.href, alreadyDone: false, toggled: true};
        }
        throw new Error('Save control not found on Reddit post');
      }

      if(action === 'upvote') {
        const arrow = post.querySelector('.arrow.up, .arrow.upmod');
        if(!arrow) throw new Error('Old Reddit upvote arrow not found');
        if(arrow.classList.contains('upmod')) {
          return {action, url: location.href, alreadyDone: true, toggled: false};
        }
        arrow.click();
        return {action, url: location.href, alreadyDone: false, toggled: true};
      }
      const saveLink = post.querySelector('.link-save-button a, .link-unsave-button a');
      if(!saveLink) throw new Error('Old Reddit save button not found');
      if(saveLink.closest('.link-unsave-button')) {
        return {action, url: location.href, alreadyDone: true, toggled: false};
      }
      saveLink.click();
      return {action, url: location.href, alreadyDone: false, toggled: true};
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'reddit', ...result},
      human: (d) => d.alreadyDone ? `Already ${d.action}d: ${d.url}` : `${d.action === 'upvote' ? 'Upvoted' : 'Saved'}: ${d.url}`
    };
  }

  throw new Error(`Unknown Reddit subcommand: ${sub}. Expected: status, open, feed, saved, search, upvote, save`);
}

// ============================================================================
// WhatsApp
// ============================================================================

const WA_OPEN_CHAT_SNIPPET = `async function openWhatsAppChat(chatName) {
  const needle = chatName.trim().toLowerCase();
  const findVisibleRow = () => {
    const rows = Array.from(document.querySelectorAll('#pane-side [role="listitem"], #pane-side [role="row"], #pane-side [data-testid="cell-frame-container"]'));
    let partial = null;
    for(const row of rows) {
      const titleEl = row.querySelector('span[title], [data-testid="cell-frame-title"]');
      const title = (titleEl?.getAttribute('title') || titleEl?.textContent || '').trim();
      if(!title) continue;
      const lower = title.toLowerCase();
      if(lower === needle) return {row, title};
      if(!partial && lower.includes(needle)) partial = {row, title};
    }
    return partial;
  };

  let match = findVisibleRow();
  if(!match) {
    const searchBox = document.querySelector('[data-testid="chat-list-search"], #side [contenteditable="true"][role="textbox"], #side [contenteditable="true"][data-tab="3"]');
    if(searchBox) {
      searchBox.focus();
      document.execCommand?.('selectAll', false);
      document.execCommand?.('insertText', false, chatName);
      const deadline = Date.now() + 5000;
      while(Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 200));
        match = findVisibleRow();
        if(match) break;
      }
    }
  }
  if(!match) {
    throw new Error('WhatsApp chat not found: ' + chatName);
  }
  const target = match.row.querySelector('[role="gridcell"], [data-testid="cell-frame-container"]') || match.row;
  target.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
  target.click();
  target.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
  const mainDeadline = Date.now() + 6000;
  while(Date.now() < mainDeadline) {
    if(document.querySelector('#main footer [contenteditable="true"], #main [data-testid="conversation-compose-box-input"]')) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const headerTitle = (document.querySelector('#main header span[title], #main header [data-testid="conversation-info-header-chat-title"]')?.textContent || match.title || '').trim();
  return {opened: true, title: headerTitle};
}`;

export async function runWhatsAppCommand(send, argv) {
  const sub = argv[0] || 'status';
  const rest = argv.slice(1);
  const {flags, positional} = parseArgs(rest, {
    booleanFlags: ['switch'],
    valueFlags:   ['limit', 'account', 'timeout']
  });
  const accountId = flags.account;
  const limit = parsePositiveInt(flags.limit, '--limit', 20);
  const timeoutMs = parsePositiveInt(flags.timeout, '--timeout', 20000);

  if(sub === 'status') {
    const views = await send('view.list');
    const view = (views?.views || []).find((v) => v.mode === 'whatsapp' || v.target === 'whatsapp') || null;
    const info = await evalView(send, 'whatsapp', `(() => {
      const hasPane = Boolean(document.querySelector('#pane-side'));
      const activeChat = (document.querySelector('#main header span[title], #main header [data-testid="conversation-info-header-chat-title"]')?.textContent || '').trim();
      return {
        url: location.href,
        title: document.title,
        loggedIn: hasPane,
        activeChat
      };
    })()`, {accountId, timeoutMs: 10000}).catch(() => ({url: view?.url || '', title: view?.title || '', loggedIn: false, activeChat: ''}));
    const data = {mode: 'whatsapp', active: views?.activeMode === 'whatsapp', unreadCount: view?.unreadCount || 0, ...info};
    return {
      data,
      human: (d) => `WhatsApp: ${d.loggedIn ? 'logged in' : 'not logged in / loading'}${d.activeChat ? ` | active: ${d.activeChat}` : ''} | unread: ${d.unreadCount}`
    };
  }

  if(sub === 'open') {
    await ensureServiceUrl(send, 'whatsapp', undefined, {switchTab: true, accountId, timeoutMs});
    const info = await evalView(send, 'whatsapp', '({url: location.href, title: document.title, loggedIn: Boolean(document.querySelector("#pane-side"))})', {accountId}).catch(() => ({url: 'https://web.whatsapp.com/', title: 'WhatsApp', loggedIn: false}));
    return {
      data:  {mode: 'whatsapp', ...info},
      human: (d) => `Opened WhatsApp (${d.loggedIn ? 'logged in' : 'loading'})`
    };
  }

  if(sub === 'chats' || sub === 'list-chats') {
    await ensureServiceUrl(send, 'whatsapp', undefined, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const chats = await evalView(send, 'whatsapp', `(async () => {
      const deadline = Date.now() + 8000;
      while(Date.now() < deadline) {
        if(document.querySelector('#pane-side [role="listitem"], #pane-side [role="row"]')) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      const rows = Array.from(document.querySelectorAll('#pane-side [role="listitem"], #pane-side [role="row"]')).slice(0, ${limit});
      return rows.map((row) => {
        const titleEl = row.querySelector('span[title], [data-testid="cell-frame-title"]');
        const name = (titleEl?.getAttribute('title') || titleEl?.textContent || '').trim();
        const spans = Array.from(row.querySelectorAll('span[dir="ltr"], span[dir="auto"]'))
          .map((s) => (s.textContent || '').trim())
          .filter((t) => t && t !== name);
        const unreadEl = row.querySelector('[aria-label*="unread" i], [data-testid="icon-unread-count"]');
        const unreadNum = Number.parseInt((unreadEl?.textContent || unreadEl?.getAttribute('aria-label') || '').replace(/\\D+/g, ''), 10) || 0;
        return {
          name,
          lastMessage: spans[spans.length - 1] || '',
          unreadCount: unreadNum
        };
      }).filter((c) => c.name);
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'whatsapp', count: chats.length, chats},
      human: (d) => formatTable(d.chats, [
        {label: 'Chat', get: (r) => r.name, maxWidth: 32},
        {label: 'Unread', get: (r) => r.unreadCount || ''},
        {label: 'Last Message', get: (r) => truncateText(r.lastMessage, 60), maxWidth: 60}
      ])
    };
  }

  if(sub === 'open-chat') {
    const chatName = positional.join(' ').trim();
    if(!chatName) {
      throw new Error('Usage: ugram wa open-chat <name>');
    }
    await ensureServiceUrl(send, 'whatsapp', undefined, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const res = await evalView(send, 'whatsapp', `(async () => {
      ${WA_OPEN_CHAT_SNIPPET}
      return await openWhatsAppChat(${JSON.stringify(chatName)});
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'whatsapp', ...res},
      human: (d) => `Opened WhatsApp chat: ${d.title}`
    };
  }

  if(sub === 'messages' || sub === 'read') {
    const optionalChat = positional.join(' ').trim();
    await ensureServiceUrl(send, 'whatsapp', undefined, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const result = await evalView(send, 'whatsapp', `(async () => {
      ${optionalChat ? WA_OPEN_CHAT_SNIPPET : ''}
      ${optionalChat ? `await openWhatsAppChat(${JSON.stringify(optionalChat)});` : ''}
      const header = (document.querySelector('#main header span[title], #main header [data-testid="conversation-info-header-chat-title"]')?.textContent || '').trim();
      const rows = Array.from(document.querySelectorAll('#main .message-in, #main .message-out, #main [data-id]'));
      const seen = new Set();
      const msgs = [];
      for(const el of rows) {
        const box = el.closest('.message-in, .message-out') || el;
        const id = el.getAttribute('data-id') || box.getAttribute('data-id') || '';
        if(id && seen.has(id)) continue;
        if(id) seen.add(id);
        const textEl = box.querySelector('.copyable-text span.selectable-text, [data-testid="msg-text"], span.selectable-text');
        const text = (textEl?.innerText || '').trim();
        if(!text) continue;
        const meta = box.querySelector('.copyable-text')?.getAttribute('data-pre-plain-text') || '';
        msgs.push({
          id,
          isOut: box.classList.contains('message-out'),
          meta: meta.trim(),
          text
        });
      }
      const sliced = msgs.slice(-${limit});
      return {chat: header, count: sliced.length, messages: sliced};
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'whatsapp', ...result},
      human: (d) => {
        if(!d.messages.length) return `No visible WhatsApp messages${d.chat ? ` in ${d.chat}` : ''}.`;
        return d.messages.map((m) => `${m.isOut ? '->' : '<-'} ${m.meta ? `${m.meta} ` : ''}${m.text}`).join('\n');
      }
    };
  }

  if(sub === 'send') {
    const chatName = positional[0];
    const text = positional.slice(1).join(' ').trim();
    if(!chatName || !text) {
      throw new Error('Usage: ugram wa send <chat-name> <text...>');
    }
    await ensureServiceUrl(send, 'whatsapp', undefined, {switchTab: Boolean(flags.switch), accountId, timeoutMs});
    const result = await evalView(send, 'whatsapp', `(async () => {
      ${WA_OPEN_CHAT_SNIPPET}
      const opened = await openWhatsAppChat(${JSON.stringify(chatName)});
      const text = ${JSON.stringify(text)};
      const input = document.querySelector('#main footer [contenteditable="true"], #main [data-testid="conversation-compose-box-input"]');
      if(!input) throw new Error('WhatsApp composer not found');
      input.focus();
      document.execCommand?.('insertText', false, text);
      await new Promise((r) => setTimeout(r, 250));
      const sendBtn = document.querySelector('#main footer [data-testid="send"], #main footer button[aria-label="Send"], #main footer span[data-icon="send"]');
      if(sendBtn) {
        (sendBtn.closest('button') || sendBtn).click();
      } else {
        input.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true}));
      }
      await new Promise((r) => setTimeout(r, 350));
      return {sent: true, chat: opened.title || ${JSON.stringify(chatName)}, text};
    })()`, {accountId, timeoutMs});
    return {
      data:  {mode: 'whatsapp', ...result},
      human: (d) => `Sent WhatsApp message to ${d.chat}: ${truncateText(d.text, 80)}`
    };
  }

  throw new Error(`Unknown WhatsApp subcommand: ${sub}. Expected: status, open, chats, open-chat, messages, read, send`);
}

// ============================================================================
// Bridge & Automations
// ============================================================================

export async function runBridgeCommand(send, argv) {
  const sub = argv[0] || 'list';
  const rest = argv.slice(1);
  const {flags} = parseArgs(rest, {
    booleanFlags: ['switch', 'copy'],
    valueFlags:   ['from', 'to', 'text', 'url', 'title', 'author', 'limit']
  });

  if(sub === 'list') {
    const limit = parsePositiveInt(flags.limit, '--limit', 20);
    const data = await send('bridge.list', {limit});
    return {
      data,
      human: (d) => formatTable(d.items || [], [
        {label: 'ID', get: (r) => r.id || ''},
        {label: 'Route', get: (r) => `${r.source || '?'} -> ${r.target || '?'}`},
        {label: 'Status', get: (r) => r.status || ''},
        {label: 'Text / URL', get: (r) => truncateText(r.text || r.url || r.title || '', 60), maxWidth: 60}
      ])
    };
  }

  if(sub === 'clear') {
    const data = await send('bridge.clear');
    return {
      data,
      human: () => 'Cleared share bridge history.'
    };
  }

  if(sub === 'share') {
    if(!flags.from || !flags.to) {
      throw new Error('Usage: ugram bridge share --from <src> --to <dst> [--text TEXT] [--url URL] [--title TITLE] [--author AUTHOR] [--switch]');
    }
    const payload = {
      source: flags.from,
      target: flags.to,
      ...(flags.text ? {text: flags.text} : {}),
      ...(flags.url ? {url: flags.url} : {}),
      ...(flags.title ? {title: flags.title} : {}),
      ...(flags.author ? {author: flags.author} : {}),
      ...(flags.switch ? {switchTab: true} : {}),
      ...(flags.copy ? {copyToClipboard: true} : {})
    };
    const data = await send('bridge.share', payload);
    return {
      data,
      human: (d) => `Shared ${flags.from} -> ${flags.to} (${d.delivered ? 'delivered' : 'queued'}${d.method ? ` via ${d.method}` : ''})`
    };
  }

  throw new Error(`Unknown bridge subcommand: ${sub}. Expected: list, share, clear`);
}

export async function runAutoCommand(send, argv) {
  const sub = argv[0] || 'list';
  const rest = argv.slice(1);
  const {flags, positional} = parseArgs(rest, {
    valueFlags: ['limit']
  });

  if(sub === 'list' || sub === 'status') {
    const state = await send('automation.getState');
    return {
      data:  state,
      human: (d) => {
        const header = `Automations: master=${d.masterEnabled ? 'ON' : 'OFF'} | rules=${(d.rules || []).length} | pending=${(d.pendingJobs || []).length} | seen=${d.seenCount || 0}`;
        if(!(d.rules || []).length) {
          return `${header}\n(no rules)`;
        }
        const table = formatTable(d.rules, [
          {label: 'ID', get: (r) => r.id, maxWidth: 26},
          {label: 'Enabled', get: (r) => r.enabled ? 'yes' : 'no'},
          {label: 'Trigger', get: (r) => r.trigger?.type || ''},
          {label: 'Name', get: (r) => r.name, maxWidth: 36},
          {label: 'Stats', get: (r) => `${r.stats?.succeeded || 0}/${r.stats?.triggered || 0} ok`}
        ]);
        return `${header}\n${table}`;
      }
    };
  }

  if(sub === 'master') {
    const val = (positional[0] || '').toLowerCase();
    if(val !== 'on' && val !== 'off') {
      throw new Error('Usage: ugram auto master <on|off>');
    }
    const state = await send('automation.setMasterEnabled', {enabled: val === 'on'});
    return {
      data:  state,
      human: (d) => `Automations master switch: ${d.masterEnabled ? 'ON' : 'OFF'}`
    };
  }

  if(sub === 'enable' || sub === 'disable') {
    const ruleId = positional[0];
    if(!ruleId) {
      throw new Error(`Usage: ugram auto ${sub} <rule-id>`);
    }
    const data = await send('automation.toggleRule', {ruleId, enabled: sub === 'enable'});
    return {
      data,
      human: (d) => `Automation ${d.rule?.id || ruleId}: ${d.rule?.enabled ? 'enabled' : 'disabled'}`
    };
  }

  if(sub === 'runs') {
    const limit = parsePositiveInt(flags.limit, '--limit', 20);
    const state = await send('automation.getState');
    const runs = (state?.runs || []).slice(0, limit);
    return {
      data:  {count: runs.length, runs},
      human: (d) => formatTable(d.runs, [
        {label: 'Time', get: (r) => formatTimestamp(r.startedAt)},
        {label: 'Status', get: (r) => r.status || ''},
        {label: 'Rule', get: (r) => r.ruleName || r.ruleId, maxWidth: 28},
        {label: 'Summary', get: (r) => truncateText(r.error || r.summary || '', 48), maxWidth: 48}
      ])
    };
  }

  if(sub === 'test') {
    const ruleId = positional[0];
    if(!ruleId) {
      throw new Error('Usage: ugram auto test <rule-id>');
    }
    const data = await send('automation.testRule', {ruleId});
    return {
      data,
      human: (d) => `Test run ${d.run?.id || ''}: status=${d.run?.status || 'unknown'}${d.run?.error ? ` (${d.run.error})` : ''}`
    };
  }

  if(sub === 'clear-runs') {
    const data = await send('automation.clearRuns');
    return {
      data,
      human: () => 'Cleared automation run history.'
    };
  }

  if(sub === 'clear-seen') {
    const ruleId = positional[0] || null;
    const data = await send('automation.clearSeen', ruleId ? {ruleId} : {});
    return {
      data,
      human: () => ruleId ? `Cleared seen items for rule ${ruleId}.` : 'Cleared all seen automation items.'
    };
  }

  throw new Error(`Unknown auto subcommand: ${sub}. Expected: list, master, enable, disable, runs, test, clear-runs, clear-seen`);
}
