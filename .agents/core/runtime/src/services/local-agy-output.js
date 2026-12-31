import { assert } from './workbench-common.js';
import { checkSchema, strictSchema, object } from '../ai-tasks/schema.js';

// Structured results must pass validation before any content reaches the client.
export function agyOutput(format) {
  if (format.type === 'json_object') {
    return {
      spec: { format: 'text' },
      suffix: '\n只交付一个合法的 JSON 对象，不要代码围栏或说明。',
      encode(text) {
        let value;
        try {
          value = JSON.parse(text.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i, '$1'));
        } catch {
          // Never include provider output in the error body.
        }
        assert(object(value), 'invalid_json_output', '任务未返回有效的 JSON 对象。', 502);
        return JSON.stringify(value);
      },
    };
  }
  const config = format.json_schema;
  assert(
    format.type === 'json_schema' && object(config) &&
    typeof config.name === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(config.name) &&
    (config.strict == null || typeof config.strict === 'boolean') &&
    config.schema?.type === 'object',
    'invalid_response_format', '请提供有名称、根类型为 object 的 JSON Schema。',
  );
  const schema = config.schema;
  checkSchema(schema);
  strictSchema(schema);
  return { spec: { format: 'json', schema }, suffix: '', encode: JSON.stringify };
}
