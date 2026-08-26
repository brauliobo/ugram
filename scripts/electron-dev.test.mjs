// @vitest-environment node

import {createServer} from 'node:net';
import {afterEach, describe, expect, it} from 'vitest';
import {findPort, getDevServerConfig} from './electron-dev.mjs';

const servers = [];

afterEach(async() => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

describe('Electron development server', () => {
  it('keeps the stable localhost origin while binding Vite to dual-stack', () => {
    expect(getDevServerConfig(18180)).toEqual({
      url:      'http://localhost:18180/',
      viteHost: '::'
    });
  });

  it('fails instead of selecting a different persistent origin', async() => {
    const server = createServer();
    servers.push(server);
    await new Promise((resolve) => server.listen(0, '::', resolve));

    const port = server.address().port;
    await expect(findPort(port)).rejects.toThrow(
      `Electron dev port ${port} is unavailable`
    );
  });
});
