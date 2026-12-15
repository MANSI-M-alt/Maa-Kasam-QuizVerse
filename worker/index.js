const contentTypes = {
  html:'text/html; charset=utf-8', css:'text/css; charset=utf-8',
  js:'text/javascript; charset=utf-8', webp:'image/webp', svg:'image/svg+xml'
};
const roomAge = 24 * 60 * 60 * 1000;
const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const error = (message,status=400) => json({message},status);
const validCode = code => typeof code === 'string' && /^[0-9]{6}$/.test(code);
const validToken = token => typeof token === 'string' && /^[a-f0-9-]{36}$/.test(token);
async function api(request,db,path) {
  const query = new URL(request.url).searchParams;
  const now = Date.now();
  if (request.method === 'GET' && path === '/api/state') {
    const code = query.get('code');
    if (!validCode(code)) return error('Enter the six-digit room code.');
    const room = await db.prepare('SELECT phase FROM rooms WHERE code = ? AND created > ?').bind(code,now-roomAge).first();
    if (!room) return error('Room not found. Check the host’s code.',404);
    const {results} = await db.prepare('SELECT name,score,elapsed FROM players WHERE code = ? ORDER BY score DESC, elapsed ASC, name ASC').bind(code).all();
    return json({phase:room.phase,joined:results.length,finished:results.filter(p=>p.score!==null).length,
      names:room.phase === 'lobby' ? results.map(p=>p.name) : [],
      ranks:room.phase === 'revealed' ? results.filter(p=>p.score!==null) : []});
  }
  if (request.method !== 'POST') return error('Unknown action.',404);
  let body;
  try { body = await request.json(); } catch { return error('Invalid request.'); }
  if (!body || typeof body !== 'object') return error('Invalid request.');
  if (path === '/api/create') {
    await db.batch([
      db.prepare('DELETE FROM players WHERE code IN (SELECT code FROM rooms WHERE created <= ?)').bind(now-roomAge),
      db.prepare('DELETE FROM rooms WHERE created <= ?').bind(now-roomAge)
    ]);
    const host = crypto.randomUUID();
    for (let i=0;i<8;i++) {
      const random = crypto.getRandomValues(new Uint32Array(1))[0];
      const code = String(100000 + random % 900000);
      const result = await db.prepare('INSERT OR IGNORE INTO rooms(code,host,created) VALUES(?,?,?)').bind(code,host,now).run();
      if (result.meta.changes) return json({code,host},201);
    }
    return error('Could not create a room. Try again.',503);
  }
  if (!validCode(body.code)) return error('Enter the six-digit room code.');
  const {code} = body;
  if (path === '/api/join') {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length>30) return error('Use a name between 1 and 30 characters.');
    const token = crypto.randomUUID();
    const result = await db.prepare(`INSERT INTO players(token,code,name,joined)
      SELECT ?,code,?,? FROM rooms WHERE code=? AND phase='lobby' AND created>?
      AND (SELECT COUNT(*) FROM players WHERE players.code=rooms.code)<200`).bind(token,name,now,code,now-roomAge).run();
    return result.meta.changes ? json({token},201) : error('This lobby is closed, full, or expired.',409);
  }
  if (path === '/api/start' || path === '/api/reveal') {
    if (!validToken(body.host)) return error('Host access required.',403);
    const starting = path === '/api/start';
    const from = starting ? 'lobby' : 'playing';
    const to = starting ? 'playing' : 'revealed';
    const result = await db.prepare(`UPDATE rooms SET phase=?,started=COALESCE(started,?)
      WHERE code=? AND host=? AND phase=? AND created>?`).bind(to,now,code,body.host,from,now-roomAge).run();
    return result.meta.changes ? json({phase:to}) : error('The room has already moved on or host access expired.',409);
  }
  if (path === '/api/score') {
    if (!validToken(body.token) || !Array.isArray(body.picks) || body.picks.length!==questions.length ||
      body.picks.some((pick,i)=>!Number.isInteger(pick)||pick<0||pick>=questions[i][2].length)) return error('Invalid answers.');
    const score = body.picks.filter((pick,i)=>pick===questions[i][3]).length;
    const result = await db.prepare(`UPDATE players SET score=?,elapsed=?-(SELECT started FROM rooms WHERE rooms.code=players.code)
      WHERE code=? AND token=? AND score IS NULL AND EXISTS
      (SELECT 1 FROM rooms WHERE rooms.code=players.code AND phase='playing' AND created>?)`).bind(score,now,code,body.token,now-roomAge).run();
    if (result.meta.changes) return json({score});
    const previous = await db.prepare('SELECT score FROM players WHERE code=? AND token=?').bind(code,body.token).first();
    return previous?.score != null ? json({score:previous.score}) : error('The room is closed. Your score could not be submitted.',409);
  }
  return error('Unknown action.',404);
}
function roomQr(url) {
  const code = url.searchParams.get('code');
  if (!validCode(code)) return error('Enter the six-digit room code.');
  const join = new URL('/', url);
  join.searchParams.set('code',code);
  const qr = new QRCode(-1,0);
  qr.addData(join.href);
  qr.make();
  const size = qr.getModuleCount();
  const side = size + 8;
  const cells = [];
  for (let y=0;y<size;y++) {
    for (let x=0;x<size;x++) {
      if (qr.isDark(y,x)) cells.push(`M${x+4} ${y+4}h1v1h-1z`);
    }
  }
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${cells.join('')}"/></svg>`,
    {headers:{'Content-Type':'image/svg+xml','Cache-Control':'public, max-age=3600'}});
}
export default {async fetch(request,env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === '/join-qr.svg' && request.method === 'GET') return roomQr(url);
  if (path.startsWith('/api/')) {
    try { return await api(request,env.DB,path); }
    catch (err) { console.error(err); return error('The room service is unavailable. Try again.',503); }
  }
  const key = path === '/' || path === '/host' ? '/index.html' : path;
  const data = Object.hasOwn(assets,key) && assets[key];
  if (!data) return new Response('Page not found',{status:404});
  return new Response(Uint8Array.from(atob(data),c=>c.charCodeAt(0)),{headers:{
    'Content-Type':contentTypes[key.split('.').at(-1)],'Cache-Control':'no-cache'
  }});
}};
