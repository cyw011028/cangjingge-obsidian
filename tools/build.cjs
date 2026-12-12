const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const createSample = require('./sample.cjs');

process.chdir(path.join(__dirname, '..'));
const target = 'dist/memory-dashboard-3d';
const pictures = ['guanfu-panels.jpg', 'guanfu-stage.jpg', 'guanfu-cards.jpg'];
const font = 'MaShanZheng-Regular.ttf';
const read = file => fs.readFileSync(file, 'utf8');
const common = { bundle: true, charset: 'utf8', target: 'es2020', legalComments: 'none' };

async function build() {
  fs.mkdirSync(target, { recursive: true });
  for (const file of ['src/styles.css', 'src/manifest.json', 'LICENSE']) {
    fs.copyFileSync(file, path.join(target, path.basename(file)));
  }
  for (const file of [...pictures, font, 'OFL.txt', 'Lucide-LICENSE.txt']) {
    fs.copyFileSync('assets/' + file, path.join(target, file));
  }
  buildSync({
    ...common, entryPoints: ['src/main.js'], external: ['obsidian'],
    format: 'cjs', legalComments: 'inline', outfile: target + '/main.js'
  });

  // 离线页面只嵌入明列的画面、字体和虚构内容。
  const { example, incoming } = await createSample('dist/示例库/');
  const ink = {};
  for (const file of [...pictures, font]) {
    const mime = file === font ? 'font/ttf' : 'image/jpeg';
    ink[file] = 'data:' + mime + ';base64,' + fs.readFileSync('assets/' + file).toString('base64');
  }
  const data = JSON.stringify({ example, incoming, ink }).replaceAll('<', '\\u003c');
  const notices = ['LICENSE', 'assets/OFL.txt', 'assets/Lucide-LICENSE.txt'].map(read).join('\n');
  const app = buildSync({
    ...common, entryPoints: ['tools/demo.js'], format: 'iife', write: false
  }).outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');
  const html = read('tools/demo.html')
    .replace('<!-- STYLES -->', () => read('src/styles.css'))
    .replace('<!-- NOTICES -->', () => `<script type="text/plain" id="notices">${notices}</script>`)
    .replace('<!-- DATA -->', () => `<script type="application/json" id="sample">${data}</script>`)
    .replace('<!-- APPLICATION -->', () => `<script>${app}</script>`);
  fs.writeFileSync('dist/demo.html', html);
  console.log('已生成插件、示例库和离线演示，见 dist 目录。');
}
build().catch(error => { console.error(error); process.exitCode = 1; });
