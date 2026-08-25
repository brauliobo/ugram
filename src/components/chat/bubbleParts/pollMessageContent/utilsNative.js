export function hasSelectedCorrectAnswers(poll) {
  if(poll.chosenIndexes?.length !== poll.correctIndexes?.length || !poll.chosenIndexes?.length) return false;
  const correct = new Set(poll.correctIndexes);
  return poll.chosenIndexes.every(index => correct.has(index));
}
