var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { render } from 'solid-js/web';
import { SliderSuperTab } from '@components/slider';
import appSidebarRight from '..';
import appDialogsManager from '@lib/appDialogsManager';
import { i18n } from '@lib/langPack';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import Section from '@components/section';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
import { Show, untrack } from 'solid-js';
import { createLoadableList, MoreButton } from '@components/sidebarRight/tabs/statistics';
import { formatFullSentTimeRaw } from '@helpers/date';
import { getRoundedPercentsFromResults } from '@components/chat/bubbleParts/pollMessageContent/roundPercents';
export default class AppPollResultsTab extends SliderSuperTab {
    init(message) {
        return __awaiter(this, void 0, void 0, function* () {
            this.container.id = 'poll-results-container';
            this.container.classList.add('chatlist-container');
            const poll = yield this.managers.appPollsManager.getPoll(message.media.poll.id);
            this.setTitle(poll.poll.pFlags.quiz ? 'PollResults.Title.Quiz' : 'PollResults.Title.Poll');
            this.header.append((<div class="sidebar-header__rows">
        {this.title}
        <div class="sidebar-header__subtitle">
          {i18n('Chat.Poll.MembersVoted', [poll.results.total_voters])}
        </div>
      </div>));
            const percents = getRoundedPercentsFromResults(poll.results);
            const getSections = () => poll.results.results.map((result, idx) => {
                if (!result.voters) {
                    return;
                }
                const answer = poll.poll.answers[idx];
                const answerTitle = document.createElement('div');
                const answerText = wrapTextWithEntities(answer.text);
                const answerTextWrapped = wrapRichText(answerText.text, { entities: answerText.entities, middleware: this.middlewareHelper.get() });
                setInnerHTML(answerTitle, answerTextWrapped);
                answerTitle.append(' — ', Math.round(percents[idx]) + '%');
                const answerPercents = i18n('Chat.Poll.MembersVoted', [result.voters]);
                // Humans
                const list = appDialogsManager.createChatList();
                list.classList.add('poll-results-voters');
                appDialogsManager.setListClickListener({
                    list,
                    onFound: () => {
                        appSidebarRight.onCloseBtnClick();
                    },
                    openInner: true
                });
                list.style.minHeight = Math.min(result.voters, 4) * 48 + 'px';
                let offset, limit = 4;
                const load = () => __awaiter(this, void 0, void 0, function* () {
                    if (answer._ !== 'pollAnswer')
                        return;
                    const votesList = yield this.managers.appPollsManager.getVotes(message, answer.option, offset, limit);
                    const elements = votesList.votes.map((vote) => {
                        const { dom } = appDialogsManager.addDialogNew({
                            peerId: getPeerId(vote.peer),
                            container: false,
                            rippleEnabled: false,
                            meAsSaved: false,
                            avatarSize: 'small',
                            withStories: false,
                            wrapOptions: {
                                middleware: this.middlewareHelper.get()
                            },
                            dontSetActive: true
                        });
                        dom.lastMessageSpan.parentElement.remove();
                        const { dateEl, timeEl } = formatFullSentTimeRaw(vote.date);
                        dom.containerEl.append((<span class="vote-time-container disable-hover">
              <span class="vote-time-title secondary">{dateEl}</span>
              <span class="vote-time-subtitle primary-text">{timeEl}</span>
            </span>));
                        return dom.containerEl;
                    });
                    setLoader((value) => {
                        value.count = votesList.count;
                        limit = 20;
                        if (!(offset = votesList.next_offset)) {
                            value.loadMore = undefined;
                        }
                        list.append(...elements);
                        value.rendered.push(...elements);
                        return value;
                    });
                });
                const [loader, setLoader] = createLoadableList({ loadMore: load });
                loader().loadMore();
                return (<Section name={answerTitle} nameRight={answerPercents}>
          {list}
          <Show when={!!loader().loadMore}>
            <MoreButton count={loader().count - loader().rendered.length} callback={() => loader().loadMore()}/>
          </Show>
        </Section>);
            });
            const questionText = wrapTextWithEntities(poll.poll.question);
            const questionFragment = wrapRichText(questionText.text, {
                entities: questionText.entities,
                middleware: this.middlewareHelper.get()
            });
            const div = document.createElement('div');
            div.classList.add('poll-results');
            this.scrollable.append(div);
            this.dispose = render(() => (<>
        <h3 dir="auto">{questionFragment}</h3>
        {untrack(getSections)}
      </>), div);
            appSidebarRight.toggleSidebar(true);
        });
    }
    onCloseAfterTimeout() {
        super.onCloseAfterTimeout();
        this.dispose();
    }
}
