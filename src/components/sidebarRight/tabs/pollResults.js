import {SliderSuperTab} from '@components/slider';
import appSidebarRight from '..';
import appDialogsManager from '@lib/appDialogsManager';
import {i18n} from '@lib/langPack';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
import {formatFullSentTimeRaw} from '@helpers/date';
import {getRoundedPercentsFromResults} from '@components/chat/bubbleParts/pollMessageContent/roundPercents';
import backend from '@backend';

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
    const middleware = this.middlewareHelper.get();
    const poll = await backend.polls.getPoll(message.media.poll.id);
    if(!middleware())
      return;
    this.setTitle(backend.model.poll.isQuiz(poll.poll) ? 'PollResults.Title.Quiz' : 'PollResults.Title.Poll');
    const header = document.createElement('div');
    header.className = 'sidebar-header__rows';
    const title = document.createElement('div');
    title.textContent = this.title?.textContent || '';
    const subtitle = document.createElement('div');
    subtitle.className = 'sidebar-header__subtitle';
    subtitle.textContent = i18n('Chat.Poll.MembersVoted', [backend.model.poll.totalVoters(poll.results)]).textContent;
    header.append(title, subtitle);
    this.header.append(header);
    const content = document.createElement('div');
    content.className = 'poll-results';
    this.scrollable.append(content);
    const question = wrapTextWithEntities(poll.poll.question);
    const questionElement = document.createElement('h3');
    setInnerHTML(questionElement, wrapRichText(question.text, {entities: question.entities, middleware}));
    content.append(questionElement);
    const percents = getRoundedPercentsFromResults(poll.results);
    for(const [index, result] of poll.results.results.entries()) {
      if(!result.voters)
        continue;
      const answer = poll.poll.answers[index];
      const answerText = wrapTextWithEntities(answer.text);
      const answerTitle = document.createElement('span');
      setInnerHTML(answerTitle, wrapRichText(answerText.text, {entities: answerText.entities, middleware}));
      const body = appendSection(content, answerTitle, `${Math.round(percents[index])}%`);
      const list = appDialogsManager.createChatList();
      list.classList.add('poll-results-voters');
      list.style.minHeight = `${Math.min(result.voters, 4) * 48}px`;
      body.append(list);
      let offset;
      let moreButton;
      const load = async() => {
        if(!backend.model.poll.isPollAnswer(answer) || !middleware())
          return;
        if(moreButton) {
          moreButton.disabled = true;
        }
        try {
          const votes = await backend.polls.getVotes({message, option: answer.option, offset, limit: offset ? 20 : 4});
          if(!middleware())
            return;
          offset = votes.next_offset;
          const elements = votes.votes.map((vote) => {
            const {dom} = appDialogsManager.addDialogNew({peerId: backend.model.peer.peerId(vote.peer), container: false, rippleEnabled: false, meAsSaved: false, avatarSize: 'small', withStories: false, wrapOptions: {middleware}, dontSetActive: true});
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
            if(!moreButton) {
              moreButton = document.createElement('button');
              moreButton.type = 'button';
              moreButton.className = 'btn btn-primary btn-transparent primary';
              moreButton.onclick = () => {
                if(moreButton.disabled) return;
                void load();
              };
              body.append(moreButton);
            }
            moreButton.textContent = i18n('PollResults.LoadMore', [votes.count - list.children.length]).textContent;
            moreButton.disabled = false;
          } else if(moreButton) {
            moreButton.remove();
            moreButton = undefined;
          }
        } catch{
          if(middleware() && moreButton) {
            moreButton.disabled = false;
          }
        }
      };
      void load();
    }
    appSidebarRight.toggleSidebar(true);
  }
}
