import {chatWithBob, openChat} from './chat';

function gifResult(document) {
  return {
    _: 'botInlineMediaResult',
    pFlags: {},
    id: String(document.id),
    type: 'gif',
    document,
    send_message: {_: 'botInlineMessageMediaAuto', pFlags: {}, message: ''}
  };
}

it('searches GIFs from the emoticons panel and sidebar tab and filters emoji groups', async() => {
  let trendingGif;
  let catPage1Gif;
  let catPage2Gif;
  const {server, user} = await chatWithBob((world) => {
    world.addUser({firstName: 'GIF', username: 'gif', bot: true});
    world.files.customEmoji('9001', {emoji: '🐱'});
    world.stickers.emojiGroupDefs.push(
      {_: 'emojiGroup', title: 'Cats', icon_emoji_id: '9001', emoticons: ['🐱']},
      {_: 'emojiGroup', title: 'NoIcon', icon_emoji_id: '9002', emoticons: ['❓']}
    );
    trendingGif = world.files.gif();
    catPage1Gif = world.files.gif();
    catPage2Gif = world.files.gif();
    world.inlineBotResults = ({query, offset}) => {
      if(query === 'cats') {
        if(offset === 'page-2') {
          return {results: [gifResult(catPage2Gif)], nextOffset: ''};
        }
        return {results: [gifResult(catPage1Gif)], nextOffset: 'page-2'};
      }
      return {results: [gifResult(trendingGif)], nextOffset: ''};
    };
  });

  await openChat(user, 'Bob');
  await user.click('.toggle-emoticons');
  await user.see('[data-testid="emoticons-dropdown"].active');

  // Popular emoji list starts at 34 > RECENT_MAX_LENGTH (32) and is sliced cleanly without mutating frozen arrays.
  const recentCategory = await user.see('#content-emoji .emoji-category', 'Frequently Used');
  await user.see('#content-emoji .emoji-category .super-emojis .super-emoji');
  expect(recentCategory.querySelectorAll('.super-emoji')).toHaveLength(32);

  // Emoji search bar shows valid icon group (Cats) and hides groups lacking an icon document (NoIcon) and Premium.
  await user.see('#content-emoji .emoticons-search-input-category[aria-label="Cats"]');
  await user.gone('#content-emoji .emoticons-search-input-category[aria-label="NoIcon"]');
  await user.gone('#content-emoji .emoticons-search-input-category[aria-label="Premium"]');

  await user.click('[data-testid="emoticons-tab-gifs"]');
  await user.see('[data-testid="emoticons-tab-gifs"].active');
  await user.see('[data-testid="emoticons-search"]:not(.hide)');

  await user.type('#content-gifs .emoticons-search-input', 'cats');
  await server.request('messages.getInlineBotResults', (params) => params.query === 'cats' && !params.offset);
  await user.see(`#content-gifs .gif[data-doc-id="${catPage1Gif.id}"]`);

  await user.scrollToEnd('#content-gifs .scrollable-y');
  await server.request('messages.getInlineBotResults', (params) => params.query === 'cats' && params.offset === 'page-2');
  await user.see(`#content-gifs .gif[data-doc-id="${catPage2Gif.id}"]`);

  await user.click('[data-testid="emoticons-search"]');
  await user.see('[data-testid="gifs-tab"]');
  await user.see(`[data-testid="gifs-results"] .gif[data-doc-id="${trendingGif.id}"]`);

  await user.type('[data-testid="gifs-search"]', 'cats');
  await user.see(`[data-testid="gifs-results"] .gif[data-doc-id="${catPage1Gif.id}"]`);
  await user.scrollToEnd('#search-gifs-container .scrollable-y');
  await user.see(`[data-testid="gifs-results"] .gif[data-doc-id="${catPage2Gif.id}"]`);
});
