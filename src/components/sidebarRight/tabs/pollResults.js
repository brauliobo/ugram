import {SliderSuperTab} from '@components/slider';
import appSidebarRight from '..';
import appDialogsManager from '@lib/appDialogsManager';
import {i18n} from '@lib/langPack';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
import {formatFullSentTimeRaw} from '@helpers/date';
import {getRoundedPercentsFromResults} from '@components/chat/bubbleParts/pollMessageContent/roundPercents';

function appendSection(parent, title, subtitle) {
  const section = document.createElement('section');
  section.className = 'section poll-results-section';
  const heading = document.createElement('div');
  heading.className = 'section-title';
  heading.append(title);
  if(subtitle)
    heading.append(Object.assign(document.createElement('span'), {className: 'section-title-right', textContent: subtitle}));
  const body = document.createElement('div');
  body.className = 'section-body';
  section.append(heading, body);
  parent.append(section);
  return body;
}

export default class AppPollResultsTab extends SliderSuperTab {
  async init(message) {
    this.container.id = 'poll-results-container';
    this.container.classList.add('chatlist-container');
    const poll = await this.managers.appPollsManager.getPoll(message.media.poll.id);
    this.setTitle(poll.poll.pFlags.quiz ? 'PollResults.Title.Quiz' : 'PollResults.Title.Poll');
    const header = document.createElement('div');
    header.className = 'sidebar-header__rows';
    const title = document.createElement('div');
    title.textContent = this.title?.textContent || '';
    const subtitle = document.createElement('div');
    subtitle.className = 'sidebar-header__subtitle';
    subtitle.textContent = i18n('Chat.Poll.MembersVoted', [poll.results.total_voters]).textContent;
    header.append(title, subtitle);
    this.header.append(header);
    const content = document.createElement('div');
    content.className = 'poll-results';
    this.scrollable.append(content);
    const question = wrapTextWithEntities(poll.poll.question);
    const questionElement = document.createElement('h3');
    setInnerHTML(questionElement, wrapRichText(question.text, {entities: question.entities, middleware: this.middlewareHelper.get()}));
    content.append(questionElement);
    const percents = getRoundedPercentsFromResults(poll.results);
    for(const [index, result] of poll.results.results.entries()) {
      if(!result.voters)
        continue;
      const answer = poll.poll.answers[index];
      const answerText = wrapTextWithEntities(answer.text);
      const answerTitle = document.createElement('span');
      setInnerHTML(answerTitle, wrapRichText(answerText.text, {entities: answerText.entities, middleware: this.middlewareHelper.get()}));
      const body = appendSection(content, answerTitle, `${Math.round(percents[index])}%`);
      const list = appDialogsManager.createChatList();
      list.classList.add('poll-results-voters');
      list.style.minHeight = `${Math.min(result.voters, 4) * 48}px`;
      body.append(list);
      let offset;
      const load = async() => {
        if(answer._ !== 'pollAnswer')
          return;
        const votes = await this.managers.appPollsManager.getVotes(message, answer.option, offset, offset ? 20 : 4);
        offset = votes.next_offset;
        const elements = votes.votes.map(vote => {
          const {dom} = appDialogsManager.addDialogNew({peerId: getPeerId(vote.peer), container: false, rippleEnabled: false, meAsSaved: false, avatarSize: 'small', withStories: false, wrapOptions: {middleware: this.middlewareHelper.get()}, dontSetActive: true});
          dom.lastMessageSpan?.parentElement?.remove();
          const {dateEl, timeEl} = formatFullSentTimeRaw(vote.date);
          const time = document.createElement('span');
          time.className = 'vote-time-container disable-hover';
          time.append(Object.assign(document.createElement('span'), {className: 'vote-time-title secondary', textContent: dateEl.textContent}), Object.assign(document.createElement('span'), {className: 'vote-time-subtitle primary-text', textContent: timeEl.textContent}));
          dom.containerEl.append(time);
          return dom.containerEl;
        });
        list.append(...elements);
        if(offset) {
          const more = document.createElement('button');
          more.className = 'btn btn-primary btn-transparent primary';
          more.textContent = i18n('PollResults.LoadMore', [votes.count - list.children.length]).textContent;
          more.onclick = async() => {
            more.remove();
            await load();
          };
          body.append(more);
        }
      };
      void load();
    }
    appSidebarRight.toggleSidebar(true);
  }
}
