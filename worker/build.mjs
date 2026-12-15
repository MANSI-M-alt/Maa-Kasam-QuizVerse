import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
const assets = {};
for (const name of await readdir('public')) assets['/' + name] = (await readFile('public/' + name)).toString('base64');
const qrDirectory = new URL('./vendor/QRCode/', import.meta.url);
const qrFiles = (await readdir(qrDirectory)).filter(name => name.endsWith('.js')).sort();
const qrModules = await Promise.all(qrFiles.map(async name => {
  const source = await readFile(new URL(name, qrDirectory), 'utf8');
  return JSON.stringify('./' + name.slice(0, -3)) + ': (module, require) => {\n' + source + '\n}';
}));
const qrBundle = `const QRCode = (() => {
  const modules = {${qrModules.join(',\n')}};
  const cache = {};
  function load(name) {
    if (!Object.hasOwn(cache, name)) {
      const module = {exports: {}};
      cache[name] = module;
      modules[name](module, load);
    }
    return cache[name].exports;
  }
  return load('./index');
})();\n`;
const code = await readFile('worker/index.js','utf8');
const questions = await readFile('public/questions.js','utf8');
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js', 'const assets = ' + JSON.stringify(assets) + ';\n' + questions + '\n' + qrBundle + code);
await writeFile('dist/.openai/hosting.json', await readFile('.openai/hosting.json'));
