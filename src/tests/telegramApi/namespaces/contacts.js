export default {
  'contacts.getStatuses'() {
    return [];
  },

  'contacts.getTopPeers'() {
    return {_: 'contacts.topPeers', categories: [], chats: [], users: []};
  },

  'contacts.getBirthdays'() {
    return {_: 'contacts.contactBirthdays', contacts: [], users: []};
  },

  'contacts.getContacts'(params, {world, me}) {
    const contacts = [...world.users.get(me).contacts];
    return {
      _: 'contacts.contacts',
      contacts: contacts.map((user_id) => ({_: 'contact', user_id, mutual: world.users.get(user_id).contacts.has(me)})),
      saved_count: contacts.length,
      users: contacts.map((id) => world.userView(me, id))
    };
  }
};
