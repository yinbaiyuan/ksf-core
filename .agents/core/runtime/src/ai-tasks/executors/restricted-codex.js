import {join,dirname,resolve} from 'node:path';
import {homedir} from 'node:os';
const q=JSON.stringify;
export function permissionConfig({root,work,privateHome,shell,network}){
  return `approval_policy = "never"\nweb_search = "disabled"\ndefault_permissions = "ksf-cooperation"\n[permissions.ksf-cooperation.filesystem]\n":minimal" = "read"\n${process.platform==='darwin'?'"/System/Library" = "read"\n"/usr" = "read"\n':''}${q(resolve(root))} = "deny"\n${q(join(homedir(),'.codex'))} = "deny"\n${q(join(homedir(),'.agents'))} = "deny"\n${q(dirname(process.execPath))} = "read"\n${q(work)} = "write"\n${q(privateHome)} = "deny"\n[permissions.ksf-cooperation.network]\nenabled = ${network}\n[shell_environment_policy]\ninherit = "none"\n[features]\nshell_tool = ${shell}\ncode_mode_host = ${shell}\napps = false\nplugins = false\nhooks = false\nmulti_agent = false\nmulti_agent_v2 = false\nmemories = false\nshell_snapshot = false\nbrowser_use = false\ncomputer_use = false\n`;
}
