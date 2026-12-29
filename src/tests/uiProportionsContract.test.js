import fs from 'node:fs';
import path from 'node:path';
import {REACTIONS_SIZE, ReactionLayoutType} from '@components/chat/reaction/shared';
import {PROPORTION_BOUNDS, evaluateProportions} from '../../scripts/ugram-proportions-audit.mjs';

const ROOT = process.cwd();
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

describe('UI size proportions & tdesktop reaction pill contract', () => {
  it('calibrates reaction pill geometry, counter typography, spacing, and stacked avatars to tdesktop', () => {
    const reactionScss = read('src/scss/partials/_reaction.scss');
    const reactionsScss = read('src/scss/partials/_reactions.scss');
    const reactionJs = read('src/components/chat/reaction.js');

    // tdesktop reactionInlineSize: 18px (block & tag), reactionInfoSize: 14px (inline)
    expect(REACTIONS_SIZE[ReactionLayoutType.Block]).toBe(18);
    expect(REACTIONS_SIZE[ReactionLayoutType.Tag]).toBe(18);
    expect(REACTIONS_SIZE[ReactionLayoutType.Inline]).toBe(14);

    // Block pill: 18px icon + 8px vertical padding = 26px (24.7px at 0.95x), 5px/7px horizontal padding
    expect(reactionScss).toContain('--additional-height: var(--ds-space-2);');
    expect(reactionScss).toContain('--reaction-size: var(--ds-space-4-5);');
    expect(reactionScss).toContain('--reaction-offset: calc(var(--ds-space-1-75) * -1);');
    expect(reactionScss).toContain('border-radius: var(--ds-radius-pill);');
    expect(reactionScss).toContain('padding-inline: var(--ds-space-1-25) var(--ds-space-1-75);');

    // Counter font is strictly below 13px message body (--ds-text-sm = 12.5px, tag --ds-text-xs = 11.5px)
    expect(reactionScss).toContain('font-size: var(--ds-text-sm) !important;');
    expect(reactionScss).toContain('font-size: var(--ds-text-xs) !important;');
    expect(reactionScss).toContain('margin-inline: var(--ds-space-0-75) 0;');
    expect(reactionScss).not.toContain('font-size: var(--ds-text-md) !important;');

    // Stacked avatars match tdesktop reactionInlineUserpics (size: 20px, stroke: 1px, shift: 7px)
    expect(reactionJs).toContain('avatarSize: 20');
    expect(reactionScss).toContain('--border-size: var(--ds-space-px);');
    expect(reactionScss).toContain('--margin-right: calc(var(--ds-space-1-75) * -1);');

    // Tag pill matches 26px height and 5px tag dot (tdesktop reactionInlineTagDot: 5px)
    expect(reactionScss).toContain('height: var(--reaction-total-size);');
    expect(reactionScss).toContain('width: var(--ds-space-1-25);');
    expect(reactionScss).toContain('height: var(--ds-space-1-25);');

    // Gap between pills matches tdesktop reactionInlineBetween: 4px
    expect(reactionsScss).toContain('--margin-vertical: var(--ds-space-1);');
    expect(reactionsScss).toContain('--margin-horizontal: var(--ds-space-1);');
  });

  it('matches tdesktop message profile circle proportions (33px avatar / 40px skip)', () => {
    const bubbleGroupsJs = read('src/components/chat/bubbleGroups.js');
    const bubbleBaseScss = read('src/scss/partials/chatBubble/_base.scss');
    const chatScss = read('src/scss/partials/_chat.scss');
    const tokensScss = read('src/scss/components/_tokens.scss');

    expect(tokensScss).toContain('--ds-msg-avatar-size: calc(var(--ds-unit) * 8.25);');
    expect(tokensScss).toContain('--ds-msg-avatar-skip: calc(var(--ds-unit) * 10);');
    expect(bubbleGroupsJs).toContain('size: 33');
    expect(bubbleBaseScss).toContain('width: var(--ds-msg-avatar-size);');
    expect(bubbleBaseScss).toContain('height: var(--ds-msg-avatar-size);');
    expect(bubbleBaseScss).toContain('margin-inline-start: var(--ds-msg-avatar-skip);');
    expect(chatScss).toContain('margin-inline-start: var(--ds-msg-avatar-skip);');
    expect(PROPORTION_BOUNDS.bubbles.messageAvatar).toEqual([30, 36]);
  });

  it('prevents corrupted calc() font-size and line-height deltas across all SCSS files', () => {
    const scssFiles = fs.readdirSync(path.join(ROOT, 'src'), {recursive: true})
      .filter((file) => typeof file === 'string' && file.endsWith('.scss'));

    for(const rel of scssFiles) {
      const source = read(path.join('src', rel));
      expect(source, rel).not.toMatch(/calc\([^)]*[+-]\s*var\(--ds-leading-tight\)/);
      expect(source, rel).not.toMatch(/calc\([^)]*[+-]\s*var\(--ds-text-2xs\)/);
    }

    expect(read('src/scss/partials/chatBubble/_service.scss')).toContain(
      'line-height: calc(var(--messages-service-text-size) + var(--ds-space-1-25));'
    );
    expect(read('src/scss/partials/chatPinned/_reply.scss')).toContain(
      '--line-height: calc(var(--font-size) + var(--ds-space-1));'
    );
    expect(read('src/scss/partials/chatBubble/_timeAndHeader.scss')).toContain(
      'font-size: calc(var(--messages-text-size) + var(--ds-space-0-75));'
    );
  });

  it('flags oversized reaction pills and broken line-heights in evaluateProportions', () => {
    const stat = (w, h, fs, lh, count = 10) => ({
      count,
      w: {min: w, avg: w, max: w},
      h: {min: h, avg: h, max: h},
      fs: {min: fs, avg: fs, max: fs},
      lh: {min: lh, avg: lh, max: lh}
    });

    const preFixLive = {
      rootFontSize: 15.2,
      scale: 0.95,
      bubbles: {
        message: stat(320, 120, 13, 18.7),
        time: stat(40, 11, 10.93, 10.93),
        sendingStatus: stat(22.5, 17, 22.5, 10.93),
        senderName: stat(200, 18, 12.35, 17.1),
        reactionBlock: stat(55, 28.5, 13, 18.7),
        reactionSticker: stat(20.9, 20.9, 13, 18.7),
        reactionCounter: stat(14, 17.1, 13.3, 17.1),
        messageAvatar: stat(38, 38, 14, 38),
        repliesFooter: stat(494, 38, 15.2, 18.05),
        reply: stat(300, 57, 12.35, 18.05),
        replyTitle: stat(260, 26.6, 12.35, 26.6),
        serviceMsg: stat(96, 34.2, 12.35, 26.6)
      },
      topbar: {
        bar: {w: 820, h: 50, fs: 15.2, lh: 18.05},
        pinnedBar: {w: 802, h: 45.6, fs: 15.2, lh: 18.05},
        pinnedTitle: {w: 680, h: 19, fs: 10.93, lh: 25.18}
      }
    };

    const findings = evaluateProportions(preFixLive, {skipped: true});
    const metrics = findings.map((item) => item.metric);
    expect(metrics).toContain('reactionPillHeight (raw)');
    expect(metrics).toContain('reactionPillHeight (100% norm)');
    expect(metrics).toContain('reactionEmojiSize (100% norm)');
    expect(metrics).toContain('reactionCounterToMessageFontRatio');
    expect(metrics).toContain('messageAvatar (100% norm)');
    expect(metrics).toContain('sendingStatusToMessageFontRatio');
    expect(metrics).toContain('replyLineHeightRatio');
    expect(metrics).toContain('replySingleHeight (100% norm)');
    expect(metrics).toContain('serviceMsgHeight (100% norm)');
    expect(metrics).toContain('serviceMsgLineHeightRatio');
    expect(metrics).toContain('pinnedTitleLineHeightRatio');
  });

  it('passes evaluateProportions with zero findings on tdesktop-calibrated UI geometry', () => {
    const stat = (w, h, fs, lh, count = 10) => ({
      count,
      w: {min: w, avg: w, max: w},
      h: {min: h, avg: h, max: h},
      fs: {min: fs, avg: fs, max: fs},
      lh: {min: lh, avg: lh, max: lh}
    });

    const calibratedTelegram = {
      rootFontSize: 15.2,
      scale: 0.95,
      bubbles: {
        message: stat(320, 120, 13, 18.7),
        time: stat(40, 11, 10.93, 10.93),
        sendingStatus: stat(15.2, 11, 15.85, 10.93),
        senderName: stat(200, 18, 12.35, 17.1),
        reactionBlock: stat(44, 24.7, 13, 18.7),
        reactionTag: stat(36, 24.7, 13, 18.7),
        reactionSticker: stat(17.1, 17.1, 13, 18.7),
        reactionCounter: stat(12, 14.25, 11.88, 14.25),
        reactionAvatar: stat(19, 19, 12, 19),
        messageAvatar: stat(31.35, 31.35, 12.2, 31.35),
        repliesFooter: stat(494, 38, 15.2, 18.05),
        repliesFooterIcon: stat(19, 19, 19, 19),
        reply: stat(300, 36.1, 12.35, 16.15),
        replyTitle: stat(260, 16.15, 12.35, 16.15),
        serviceMsg: stat(96, 24.7, 12.35, 17.1)
      },
      chatlist: {
        row: stat(325, 62, 15.2, 18.05),
        avatar: stat(46, 46, 16, 46),
        title: stat(212, 17.1, 13.3, 17.1),
        subtitle: stat(180, 17.1, 12.35, 17.1),
        unreadBadge: stat(21, 19.9, 12.35, 12.35),
        mentionBadge: stat(17.1, 17.1, 13.3, 13.3),
        reactionBadge: stat(17.1, 17.1, 13.3, 13.3),
        pinnedBadge: stat(20.9, 18.7, 20.9, 20.9)
      },
      topbar: {
        bar: {w: 820, h: 50, fs: 15.2, lh: 18.05},
        avatar: {w: 40, h: 40, fs: 14, lh: 40},
        buttons: stat(34.2, 34.2, 22.8, 22.8),
        pinnedBar: {w: 802, h: 45.6, fs: 15.2, lh: 18.05},
        pinnedTitle: {w: 680, h: 15, fs: 10.93, lh: 14.73}
      },
      input: {
        container: {w: 820, h: 50, fs: 15.2, lh: 18.05},
        field: {w: 670, h: 34, fs: 13.3, lh: 19},
        buttons: stat(38, 38, 22.8, 22.8)
      },
      folders: {
        rail: {w: 72, h: 806, fs: 15.2, lh: 18.05},
        items: stat(62.5, 54.2, 9.5, 14.25),
        icons: stat(24.7, 24.7, 24.7, 24.7),
        labels: stat(26.7, 14.25, 9.5, 14.25),
        badges: stat(18.2, 17.1, 9.5, 9.5)
      },
      leftHeader: {
        header: {w: 340, h: 50, fs: 15.2, lh: 18.05},
        search: {w: 258, h: 36, fs: 15.2, lh: 18.05}
      },
      settings: {
        rows: stat(339, 41.8, 15.2, 18.05),
        rowIcons: stat(22.8, 22.8, 22.8, 22.8),
        rowTitles: stat(219, 17.1, 13.3, 17.1),
        bottomBar: {w: 380, h: 50, fs: 15.2, lh: 18.05}
      }
    };

    const calibratedShell = {
      bar: {w: 1280, h: 38, fs: 12.5, lh: 0},
      tabs: stat(76, 26, 11.5, 0),
      badges: stat(24, 16, 10, 10),
      accountBtn: {w: 44, h: 24, fs: 10, lh: 0},
      windowControls: stat(38, 38, 13.33, 0)
    };

    expect(PROPORTION_BOUNDS.bubbles.reactionPillHeight).toEqual([24, 28]);
    expect(evaluateProportions(calibratedTelegram, calibratedShell)).toEqual([]);
  });
});
