import {STATUS} from './coverage.mjs';

const LABELS = {
  [STATUS.UI]: 'Used by the UI',
  [STATUS.ORPHANED]: 'UI exists, nothing opens it',
  [STATUS.CONTRACT]: 'In the interface contract, no UI',
  [STATUS.BACKGROUND]: 'Background only',
  [STATUS.UNREACHED]: 'Implemented, no UI',
  [STATUS.MISSING]: 'Not implemented',
  [STATUS.EXCLUDED]: 'Not applicable'
};

const percent = (part, total) => total ? `${(part / total * 100).toFixed(1)}%` : '-';
const table = (head, rows) => [head, head.map((_, index) => index ? '---:' : '---'), ...rows]
.map((cells) => `| ${cells.join(' | ')} |`).join('\n');
const count = (entries, test) => entries.filter(test).length;

function byGroup(entries, columns) {
  const groups = Map.groupBy(entries, ({group}) => group);
  return [...[...groups].sort(([left], [right]) => left.localeCompare(right)), ['**Total**', entries]]
  .map(([group, items]) => [group, ...columns.map((column) => column(items))]);
}

function formatNative({title, native}) {
  const applicable = (items) => count(items, ({status}) => status !== STATUS.EXCLUDED);
  const having = (status) => (items) => count(items, (item) => item.status === status);
  const lists = Object.values(STATUS).filter((status) => status !== STATUS.UI).map((status) => {
    const names = native.filter((item) => item.status === status).map(({name, reason}) => reason ? `- \`${name}\`: ${reason}` : `- \`${name}\``);
    return names.length ? `### ${LABELS[status]} (${names.length})\n\n${names.join('\n')}` : '';
  });
  return [
    `## ${title}`,
    table(
      ['Namespace', 'Methods', ...Object.values(STATUS).map((status) => LABELS[status]), 'UI coverage'],
      byGroup(native, [
        (items) => items.length,
        ...Object.values(STATUS).map(having),
        (items) => percent(having(STATUS.UI)(items), applicable(items))
      ])
    ),
    ...lists.filter(Boolean)
  ];
}

export function formatCoverage(report) {
  const implemented = (items) => count(items, (item) => item.implemented);
  const used = (items) => count(items, ({uiCalls}) => uiCalls.length);
  const working = (items) => count(items, (item) => item.implemented && item.uiCalls.length);
  return [
    `# ${report.provider}: API coverage in the UI`,
    ...(report.native.length ? formatNative(report) : []),
    '## Interface contract',
    table(['Domain', 'Methods', 'Implemented', 'Used by the UI', 'Implemented and used', 'Share of UI use implemented'], byGroup(report.contract, [
      (items) => items.length, implemented, used, working, (items) => percent(working(items), used(items))
    ]))
  ].join('\n\n');
}
