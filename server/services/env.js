// The environment of the programs that read customers' files (Python, ODA): what they need to run, and none of the server's secrets.
const KEEP = new Set(['path', 'pathext', 'systemroot', 'systemdrive', 'windir', 'comspec', 'temp', 'tmp', 'home', 'userprofile', 'appdata', 'localappdata', 'programdata',
  'programfiles', 'programfiles(x86)', 'lang', 'lc_all', 'display', 'xdg_runtime_dir', 'ld_library_path', 'virtual_env', 'pythonpath', 'pythonioencoding', 'pythonutf8', 'dwg2dxf']);
export const childEnv = (more = {}) => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => KEEP.has(k.toLowerCase()))), ...more });
