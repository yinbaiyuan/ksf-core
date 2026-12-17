// Profile IDs are logical references. Keep file, executor and model identifiers separate.
const profileId = /^[A-Za-z0-9\p{Unified_Ideograph}][A-Za-z0-9\p{Unified_Ideograph}._-]{0,127}$/u;

export function profileIdError(value) {
  if (typeof value !== 'string' || !value) return '请输入方案 ID。';
  if (profileId.test(value)) return '';
  if (Array.from(value).length > 128) return '方案 ID 最多 128 个字符。';
  return '方案 ID 须以汉字、英文字母或数字开头，后面还可用点、短横线和下划线。';
}
