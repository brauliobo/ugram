const {constants} = require('node:fs');
const fs = require('node:fs/promises');
const {randomUUID} = require('node:crypto');
const path = require('node:path');
const {homedir} = require('node:os');
const {DatabaseSync} = require('node:sqlite');
const {dialog, shell} = require('electron');

const mediaName = /^\d+\/[A-Za-z]+\/[^. /\\<>:"|?*\p{Cc}][^/\\<>:"|?*\p{Cc}]*$/u;
const noFollow = constants.O_NOFOLLOW || 0;

async function directory(root, parts, create, run) {
  let parent = path.parse(root).root;
  const handles = [];
  try {
    for(const part of [...root.slice(parent.length).split(path.sep).filter(Boolean), ...parts]) {
      const next = path.join(parent, part);
      if(create) {
        try {
          await fs.mkdir(next, {mode: 0o700});
        } catch(error) {
          if(error.code !== 'EEXIST') throw error;
        }
      }
      if(process.platform === 'linux') {
        const handle = await fs.open(next, constants.O_DIRECTORY | noFollow);
        handles.push(handle);
        parent = '/proc/self/fd/' + handle.fd;
      } else {
        if(!(await fs.lstat(next)).isDirectory()) throw new Error('Invalid media directory');
        parent = next;
      }
    }
    return await run(parent);
  } finally {
    await Promise.all(handles.map(handle => handle.close()));
  }
}

function withFile({root, path: relative}, create, run) {
  if(!mediaName.test(relative) || /[. ]$/.test(relative)) throw new Error('Invalid media path');
  const [account, category, name] = relative.split('/');
  return directory(root, [account, category], create, parent => run(path.join(parent, name), parent));
}

function identity(stat) {
  if(stat.isFile()) return [stat.dev, stat.ino, stat.birthtimeNs, stat.mtimeNs, stat.size].join(':');
}

async function publish(record, bytes) {
  return withFile(record, true, async(file, parent) => {
    const temp = path.join(parent, '.' + randomUUID());
    const handle = await fs.open(temp, 'wx', 0o600);
    try {
      await handle.writeFile(bytes);
      const stamp = identity(await handle.stat({bigint: true}));
      try {
        await fs.link(temp, file);
      } catch(error) {
        if(error.code === 'EEXIST') return false;
        throw error;
      }
      return stamp;
    } finally {
      await handle.close();
      await fs.unlink(temp);
    }
  });
}

module.exports = function mediaFiles(profile) {
  const db = new DatabaseSync(path.join(profile, 'media.sqlite'));
  db.exec(`
    CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, root TEXT, path TEXT, stamp TEXT);
    CREATE TABLE IF NOT EXISTS folder(id INTEGER PRIMARY KEY, root TEXT);
  `);
  const lookup = db.prepare('SELECT * FROM files WHERE id = ?');
  const save = db.prepare('INSERT OR REPLACE INTO files VALUES (?, ?, ?, ?)');
  const forget = db.prepare('DELETE FROM files WHERE id = ?');
  let root = db.prepare('SELECT root FROM folder').get()?.root || path.join(homedir(), 'Ugram');
  let selection;

  async function owned(record, run) {
    if(!record) return;
    try {
      return await withFile(record, false, async file => {
        if(identity(await fs.lstat(file, {bigint: true})) === record.stamp) return run(file);
      });
    } catch(error) {
      if(!['ENOENT', 'ENOTDIR', 'ELOOP'].includes(error.code)) throw error;
    }
  }

  function read(record) {
    return owned(record, async file => {
      const handle = await fs.open(file, constants.O_RDONLY | noFollow);
      try {
        if(identity(await handle.stat({bigint: true})) === record.stamp) return await handle.readFile();
      } finally {
        await handle.close();
      }
    });
  }

  async function store(relative, bytes, id = randomUUID()) {
    const record = {root, path: relative};
    const stamp = await publish(record, bytes);
    if(!stamp) return false;
    save.run(id, record.root, relative, stamp);
    return id;
  }

  return async(action, arg, bytes) => {
    switch(action) {
      case 'info': return root;
      case 'open': return directory(root, [], true, () => shell.openPath(root));
      case 'pick': {
        const result = await dialog.showOpenDialog({defaultPath: root, properties: ['openDirectory', 'createDirectory']});
        if(result.canceled) return;
        selection = {id: randomUUID(), root: await fs.realpath(result.filePaths[0])};
        return selection.id;
      }
      case 'select': {
        if(!selection || arg !== selection.id) throw new Error('Invalid selection');
        const target = selection.root;
        selection = undefined;
        await directory(target, [], false, dir => fs.access(dir, constants.W_OK));
        db.prepare('INSERT OR REPLACE INTO folder VALUES (1, ?)').run(target);
        root = target;
        return;
      }
      case 'list': {
        const files = [];
        for(const record of db.prepare('SELECT * FROM files').all()) {
          const {id, path} = record;
          if(await owned(record, () => true)) files.push({id, path, move: record.root !== root});
          else forget.run(id);
        }
        return files;
      }
      case 'write': return store(arg, new Uint8Array(bytes));
      case 'read': return read(lookup.get(arg));
      case 'delete':
        await owned(lookup.get(arg), file => fs.unlink(file));
        forget.run(arg);
        return;
      case 'move': {
        const record = lookup.get(arg.id);
        if(!record || record.root === root) return;
        const data = await read(record);
        if(!data) return;
        const id = await store(arg.path, data, arg.id);
        if(id) await owned(record, file => fs.unlink(file));
        return id;
      }
      default: throw new Error('Invalid media operation');
    }
  };
};
