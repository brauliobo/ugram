/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
import parseMarkdownToPage from '@lib/richTextProcessor/parseMarkdownToPage';
export async function openMarkdownInstantView({raw, url = ''}) {
    const {openInstantViewInAppBrowser} = await import('@components/browser');
    const page = parseMarkdownToPage(raw, url);
    // * mark page as fully cached so openInstantViewInAppBrowser doesn't fetch
    // * 0 is falsy and hides the views row in InstantView footer
    page.views = 0;
    openInstantViewInAppBrowser({cachedPage: page});
}
