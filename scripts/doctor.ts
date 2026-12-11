import { doctor, modeQuery, resolveBin, sessionList } from '../packages/eda-cli/src/index.ts';

function line(label: string, value: string): void {
  console.log(`${label.padEnd(10)} ${value}`);
}

const health = await doctor();
const mode = await modeQuery();
const sessions = await sessionList();

line('bin', resolveBin());
line('node', process.version);
line('endpoint', health.value?.endpoint ?? 'unknown');
line('connected', String(health.value?.connected ?? false));
line('version', health.value?.bridgeVersion ?? 'unknown');
line('match', String(health.value?.versionMatch ?? false));
line('mode', mode.value?.mode ?? 'unknown');
line('sessions', String(sessions.value?.length ?? 0));

const userSessions = (sessions.value ?? []).filter((session) => session.origin === 'user');
if (userSessions.length > 0) {
  console.log('\n用户会话（不会主动关闭）：');
  for (const session of userSessions) {
    line('  -', `${session.sessionId}  ${session.path ?? '(裸编辑器)'}`);
  }
}

let failed = false;
if (!health.value?.connected) {
  console.error('\nFAIL 端点未连接，请启动嘉立创 EDA 专业版客户端');
  failed = true;
}
if (!health.value?.versionMatch) {
  console.error('\nFAIL 版本不匹配，请重启编辑器');
  failed = true;
}
if (mode.value?.mode !== 'HALF_OFFLINE') {
  console.error('\nFAIL 运行模式必须是 HALF_OFFLINE（客户端设置里切换后重启）');
  failed = true;
}

if (failed) {
  process.exitCode = 1;
} else {
  console.log('\nOK 环境就绪');
}
