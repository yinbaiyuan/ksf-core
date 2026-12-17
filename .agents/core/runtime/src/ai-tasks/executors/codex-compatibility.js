import {platform} from '../../platform/index.js';

export function supportedCodexVersion(value, platformName = platform.name) {
  return platformName === 'darwin' && value.trim() === 'codex-cli 0.178.0';
}
