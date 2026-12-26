/* 临时公网入口维护器：保持 localhost.run 反向隧道在线，把公网 HTTPS 地址写到 tunnel-url.txt。
 * 仅用于没有账号/未部署常驻服务器时的临时远程游玩。依赖同目录 plink.exe（PuTTY 官方客户端）。
 * 电脑休眠、断网或关闭本进程后入口失效；需要长期固定地址请使用 Railway/Render 等云托管。
 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const urlFile = path.join(dir, 'tunnel-url.txt');
const log = fs.createWriteStream(path.join(dir, 'tunnel-public.log'), { flags: 'w' });
const HOST_KEY = 'SHA256:pG6qrBxubYfWa1Zadu/V0NUgjEDiBds/7e2xzte/QNM';

function launch() {
  const child = spawn(path.join(dir, 'plink.exe'), [
    '-ssh', '-T', '-P', '22', '-batch',
    '-hostkey', HOST_KEY,
    '-R', '80:127.0.0.1:3000',
    'nokey@localhost.run'
  ], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

  child.stdout.on('data', (chunk) => {
    log.write(chunk);
    const text = chunk.toString('utf8').replace(/\x1b\[[0-9;]*m/g, '');
    const match = text.match(/https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.lhr\.life/i);
    if (match) {
      fs.writeFileSync(urlFile, match[0], 'utf8');
      log.write('\n[public-url] ' + match[0] + '\n');
      console.log('\nPublic game URL: ' + match[0] + '\n');
      console.log('Keep this window open while playing. Press Ctrl+C to stop the public tunnel.\n');
    }
  });
  child.stderr.on('data', (chunk) => log.write(chunk));
  child.on('exit', (code, signal) => {
    log.write('\n[tunnel-exit] code=' + code + ' signal=' + signal + '; reconnecting in 5s\n');
    setTimeout(launch, 5000);
  });
  child.on('error', (err) => {
    log.write('\n[tunnel-error] ' + err.message + '\n');
    setTimeout(launch, 5000);
  });
}

fs.writeFileSync(path.join(dir, 'tunnel-process.pid'), String(process.pid), 'utf8');
launch();
