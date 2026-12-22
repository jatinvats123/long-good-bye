import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
await import('./realtime-build.js');
await import('./avatar-build.js');
const port = process.env.PORT || '3001';
const executable = process.platform === 'win32' ? 'node_modules/inngest-cli/bin/inngest.exe' : 'node_modules/inngest-cli/bin/inngest';
if (!existsSync(executable)) throw Error('Install dependencies with npm ci first.');
const cli = spawn(executable, ['--log-level', 'warn', 'dev', '-u', 'http://127.0.0.1:' + port + '/api/inngest', '--no-discovery', ...(process.env.INNGEST_EPHEMERAL==='1'?[]:['--persist']), '--retry-interval', '1'], { stdio: 'inherit', windowsHide: true });
const app = spawn(process.execPath, ['--env-file-if-exists=.env', 'server/index.js', '--dev'], { stdio: 'inherit', windowsHide: true });
let stopping = false;
function stop(code = 0) { if (stopping) return; stopping = true; cli.kill(); app.kill(); process.exitCode = code; }
cli.on('error', err => { console.error(err.message); stop(1); });
app.on('error', err => { console.error(err.message); stop(1); });
cli.on('exit', code => stop(code || 0));
app.on('exit', code => stop(code || 0));
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
