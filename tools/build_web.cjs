// Vercel keeps the online SDK, account flow and network transport. Only
// the delivery of the core and the contiguous game scripts changes.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const {minifyJS} = require('./build_offline.js');
const root = path.resolve(__dirname, '..');
const src = path.join(root, 'public');
const out = path.join(root, 'dist/chrono-rift-web');
const original = fs.readFileSync(path.join(src,'index.html'),'utf8');
const normalize = text => text.replaceAll('\r\n','\n');
if (normalize(original) !== normalize(fs.readFileSync(path.join(root,'index.html'),'utf8'))) {
  throw Error('Copy public/index.html to index.html before building. The two entry files have diverged.');
}
const html = normalize(original);
const core = /<script>(\s*const ASSET_ROOT = [\s\S]+?)<\/script>/.exec(html);
if (!core) throw Error('Missing inline game core');
// Match only live scripts. Ignore comments between them, including disabled tags.
const tail = html.slice(core.index + core[0].length).replace(/<!--[\s\S]*?-->/g,'');
const scripts = [...tail.matchAll(/<script src="assets\/js\/((?:cine\/)?[\w.-]+\.js)(?:\?[^"]*)?"><\/script>/g)];
if (!scripts.length || tail.replace(/<script src="assets\/js\/(?:cine\/)?[\w.-]+\.js(?:\?[^"]*)?"><\/script>/g,'').trim() !== '</body>\n</html>') {
  throw Error('Unexpected content in game script block. Check execution order before bundling.');
}
const modules = scripts.map(([,file])=>minifyJS(normalize(fs.readFileSync(path.join(src,'assets/js',file),'utf8')))).join('\n;\n');
// Keep the core separate so a quest edit does not invalidate the engine.
// Both scripts stay classic and parser-ordered, preserving global bindings.
function asset(name, code) {
  new vm.Script(code, {filename:name});
  const hash = createHash('sha256').update(code).digest('hex').slice(0,16);
  const url = 'assets/js/'+name+'.'+hash+'.js';
  return {url,code};
}
const engine = asset('core_game', core[1]);
const game = asset('game', modules);
const preload = [engine,game].map(x=>'<link rel="preload" as="script" href="'+x.url+'">').join('\n  ');
const tags = [engine,game].map(x=>'<script src="'+x.url+'"></script>').join('\n  ');
const page = html.slice(0,core.index).replace('</head>',preload+'\n</head>')+tags+'\n</body>\n</html>\n';
// Workers import mmo_data.js and world_core.js separately. Preserve all
// originals and versioned URLs, including assets used by returning heroes.
fs.cpSync(src,out,{recursive:true,filter:f=>!['mockups','cine.html','cine_pilot.html','voice_audition.html','assets/audio/voice_audition'].includes(path.relative(src,f).split(path.sep).join('/'))});
for (const {url,code} of [engine,game]) fs.writeFileSync(path.join(out,url),code);
fs.writeFileSync(path.join(out,'index.html'),page);
// On repeated local builds discard only our superseded hash files.
const jsDir = path.join(out, 'assets/js');
for (const file of fs.readdirSync(jsDir)) {
  if (/^(core_game|game)\.[a-f0-9]{16}\.js$/.test(file) &&
      ![engine.url,game.url].includes('assets/js/'+file)) fs.unlinkSync(path.join(jsDir,file));
}
console.log('Web build',scripts.length,'scripts bundled. HTML bytes',Buffer.byteLength(html),'->',Buffer.byteLength(page),engine.url,game.url);
