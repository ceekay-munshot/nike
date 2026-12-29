import type { GroupId } from '../types';
import { GROUP } from '../lib/brand';
import { useChoice } from '../lib/state';
import { Dropdown } from './ui/Controls';

export const GROUP_KEYS = ['all', 'Established', 'Newer', 'Rivals'] as const;
export type GroupChoice = (typeof GROUP_KEYS)[number];
/** The same group choice is used on every tab, so it stays when you move on. */
export const useGroup = () => useChoice<GroupChoice>('group', GROUP_KEYS);
export const inGroup = (choice: GroupChoice, group: GroupId) => choice === 'all' || choice === group;
export function GroupFilter() {
  const [group, setGroup] = useGroup();
  return <Dropdown label="Group" width={190} value={group} onChange={setGroup} options={[{ value: 'all', label: 'All groups' }, ...(['Established', 'Newer', 'Rivals'] as const).map((g) => ({ value: g, label: GROUP[g].name, color: GROUP[g].color }))]} />;
}
/** Legend with only the groups that are on the chart. */
export const groupLegend = (shown?: { group: GroupId }[]) => (['Established', 'Newer', 'Rivals'] as const).filter((g) => !shown || shown.some((f) => f.group === g)).map((g) => ({ label: GROUP[g].name, color: GROUP[g].color }));
