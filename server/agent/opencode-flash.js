import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// One use of compose_set can spend many steps correcting the same invalid
// plan without ever reaching the editor. Count rejected MCP calls, not steps.
export const MAX_SET_REJECTIONS=5;

export const FLASH_MODEL = 'opencode-go/deepseek-v4.1-flash';

export function flashExecutable() {
  if (process.env.OPENCODE_BIN) return process.env.OPENCODE_BIN;
  const windows = process.platform === 'win32';
  if (windows && process.env.APPDATA) {
    const installed = path.join(process.env.APPDATA, 'npm/node_modules/opencode-ai/bin/opencode.exe');
    if (fs.existsSync(installed)) return installed;
  }
  const name = windows ? 'opencode.exe' : 'opencode';
  return (process.env.PATH || '').split(path.delimiter).filter(Boolean)
    .map(dir => path.join(dir, name)).find(file => fs.existsSync(file)) || null;
}

// An opt-in variant scoped to the Flash child process. Do not edit the
// user's OpenCode settings, switch providers or silently pay for a retry.
export function flashVariantConfig(variant){
  if(variant!=='quick')return {};
  const [provider,id]=FLASH_MODEL.split('/');
  const quick={reasoningEffort:'none',thinking:{type:'disabled'}};
  return {provider:{[provider]:{models:{[id]:{variants:{quick}}}}}};
}

// Reuse the local OpenCode login. The worker starts outside the project with
// only Retrovisor MCP tools and receives no project instructions or shell access.
export function launchFlash({ url, token, prompt, cwd, variant = 'low' }) {
  const executable = flashExecutable();
  if (!executable) throw new Error('OpenCode no está instalado.');
  const config = {
    model: FLASH_MODEL, small_model: FLASH_MODEL, share: 'disabled', autoupdate: false,
    ...flashVariantConfig(variant),
    permission: { '*': 'deny', 'retrovisor_*': 'allow' },
    mcp: { retrovisor: { type: 'remote', url, oauth: false, enabled: true,
      headers: { Authorization: 'Bearer ' + token }, timeout: 90000 } },
  };
  const args = ['run', '--pure', '--format', 'json', '--model', FLASH_MODEL, '--variant', variant,
    '--dir', cwd, '--title', 'Retrovisor Flash MCP', '--', prompt];
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(RETROVISOR_|VITE_|OPENAI_API_KEY$|XAI_API_KEY$|OPENCODE_CONFIG$)/i.test(key)) delete env[key];
  }
  return spawn(executable, args, {
    windowsHide: true, cwd, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...env, XDG_CONFIG_HOME: cwd, OPENCODE_CONFIG_DIR: cwd,
      OPENCODE_CONFIG_CONTENT: JSON.stringify(config), OPENCODE_DISABLE_PROJECT_CONFIG: 'true',
      OPENCODE_DISABLE_CLAUDE_CODE: 'true', OPENCODE_DISABLE_EXTERNAL_SKILLS: 'true',
      OPENCODE_DISABLE_AUTOUPDATE: 'true', OPENCODE_DISABLE_LSP_DOWNLOAD: 'true', OPENCODE_DISABLE_SHARE: 'true' },
  });
}
