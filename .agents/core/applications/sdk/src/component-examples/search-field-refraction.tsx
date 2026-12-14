import { SearchField } from '@ksf/sdk/search-field';

const records = [
  { id: 1, name: '产品设计评审', date: '2026-12-15', state: '进行中' },
  { id: 2, name: '客厅照明方案', date: '2026-12-17', state: '待确认' },
  { id: 3, name: '交互原型走查', date: '2026-12-18', state: '已完成' },
  { id: 4, name: '新设备接入', date: '2026-12-19', state: '待确认' },
  { id: 5, name: '体验反馈整理', date: '2026-12-22', state: '进行中' },
  { id: 6, name: '书房情景验证', date: '2026-12-23', state: '已完成' },
] as const;

export function SearchFieldRefractionExample() {
  return <SearchField appearance="refraction" records={records} />;
}
