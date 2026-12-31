import schema from '@/scripts/out/schema.json';

export const LAYER = schema.layer;

function index(section) {
  return {
    byId: new Map([...section.constructors, ...section.methods].map((def) => [def.id >>> 0, def])),
    constructors: new Map(section.constructors.map((def) => [def.predicate, def])),
    methods: new Map(section.methods.map((def) => [def.method, def]))
  };
}

export const API = index(schema.API);
export const MT = index(schema.MTProto);

export function definition(id) {
  return API.byId.get(id) || MT.byId.get(id);
}

export function constructorOf(predicate) {
  return API.constructors.get(predicate) || MT.constructors.get(predicate);
}

export function parseParam({name, type}) {
  const condition = /^(\w+)\.(\d+)\?(.+)$/.exec(type);
  return condition ?
    {name, type: condition[3], flags: condition[1], bit: 1 << +condition[2]} :
    {name, type};
}
