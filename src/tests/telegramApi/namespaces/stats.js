import {channelOf} from './channelsGroups';

function abs(current = 0, previous = 0) {
  return {_: 'statsAbsValueAndPrev', current, previous};
}

function graph() {
  return {_: 'statsGraph', pFlags: {}, json: {_: 'dataJSON', data: '{}'}};
}

export default {
  'stats.getBroadcastStats'({channel}, context) {
    const {world} = context;
    channelOf(context, channel);
    return {
      _: 'stats.broadcastStats',
      period: {_: 'statsDateRangeDays', min_date: world.now - 7 * 86400, max_date: world.now},
      followers: abs(120, 100),
      views_per_post: abs(450, 400),
      shares_per_post: abs(25, 20),
      reactions_per_post: abs(60, 50),
      views_per_story: abs(80, 60),
      shares_per_story: abs(5, 4),
      reactions_per_story: abs(15, 10),
      enabled_notifications: {_: 'statsPercentValue', part: 75, total: 100},
      growth_graph: graph(),
      followers_graph: graph(),
      mute_graph: graph(),
      top_hours_graph: graph(),
      interactions_graph: graph(),
      iv_interactions_graph: graph(),
      views_by_source_graph: graph(),
      new_followers_by_source_graph: graph(),
      languages_graph: graph(),
      reactions_by_emotion_graph: graph(),
      story_interactions_graph: graph(),
      story_reactions_by_emotion_graph: graph(),
      recent_posts_interactions: []
    };
  }
};
