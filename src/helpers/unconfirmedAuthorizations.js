export function areSameUnconfirmedAuthorizations(first, second) {
  return first.length === second.length && first.every((authorization, index) => {
    const compared = second[index];
    return '' + authorization.hash === '' + compared.hash &&
      authorization.date === compared.date &&
      authorization.device === compared.device &&
      authorization.location === compared.location;
  });
}
