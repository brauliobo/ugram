export async function holdAppStart(page) {
  const entry = Promise.withResolvers();
  await page.route('**/main-*.js', async(route) => {
    await entry.promise;
    await route.continue();
  }, {times: 1});
  return entry.resolve;
}
