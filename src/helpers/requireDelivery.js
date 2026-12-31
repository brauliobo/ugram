/** For a caller that goes on only after delivery: throws what a send resolved with. */
export default async function requireDelivery(sending) {
  const refusal = await sending;
  if(refusal) {
    throw refusal;
  }
}
