import {extrasFor} from '../world/others';
import usersBase from './users';

export default {
  'users.getFullUser'({id}, context) {
    const res = usersBase['users.getFullUser']({id}, context);
    const user = context.world.users.get(res.full_user.id);
    if(user?.starsPerMessage) {
      res.full_user.send_paid_messages_stars = user.starsPerMessage;
    }
    return res;
  },
  'messages.getDialogFilters'(_params, {world, me}) {
    const filters = extrasFor(world).filtersByUser.get(me) || [{_: 'dialogFilterDefault'}];
    return {_: 'messages.dialogFilters', pFlags: {}, filters};
  },

  'messages.updateDialogFilter'({id, filter}, {world, me}) {
    const state = extrasFor(world);
    let list = state.filtersByUser.get(me);
    if(!list) {
      list = [{_: 'dialogFilterDefault'}];
      state.filtersByUser.set(me, list);
    }
    const idx = list.findIndex((f) => f.id === id);
    if(!filter) {
      if(idx !== -1) list.splice(idx, 1);
    } else if(idx !== -1) {
      list[idx] = filter;
    } else {
      list.push(filter);
    }
    return true;
  },

  'users.getRequirementsToContact'({id}, {world, me, error}) {
    return (id || []).map((input) => {
      const target = world.peerFromInput(me, input, error);
      const user = world.users.get(target.user_id);
      if(user?.starsPerMessage) {
        return {_: 'requirementToContactPaidMessages', stars_amount: user.starsPerMessage};
      }
      return {_: 'requirementToContactEmpty'};
    });
  },

  'payments.getStarsTopupOptions'() {
    return [];
  }
};
