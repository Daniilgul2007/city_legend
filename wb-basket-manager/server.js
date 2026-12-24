const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const MIME = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.json':'application/json'};
function send(res, status, body, type='application/json; charset=utf-8') { res.writeHead(status, {'content-type':type,'cache-control':'no-store','access-control-allow-origin':'*'}); res.end(type.startsWith('application/json') ? JSON.stringify(body) : body); }
function extractIds(html) {
  const found = new Set();
  const patterns = [
    /(?:nmId|nmID|nm_id|nm-id|nm)\s*[=:]\s*["']?(\d{6,12})/gi,
    /catalog\/(\d{6,12})(?:\/|\?|["'\s])/gi,
    /"id"\s*:\s*(\d{7,12})/gi
  ];
  for (const re of patterns) { let m; while ((m=re.exec(html)) !== null) found.add(m[1]); }
  return [...found].slice(0,100);
}
async function importBasket(shareUrl) {
  let parsed;
  try { parsed = new URL(shareUrl); } catch { throw new Error('Вставь корректную ссылку Wildberries.'); }
  if (!['wildberries.ru','www.wildberries.ru','www.wildberries.com'].includes(parsed.hostname)) throw new Error('Поддерживаются только ссылки wildberries.ru.');
  const shareId = parsed.searchParams.get('shareId');
  if (!shareId || !/^[a-zA-Z0-9_-]{5,100}$/.test(shareId)) throw new Error('В ссылке не найден корректный shareId.');
  const url = 'https://www.wildberries.ru/basket?shareId=' + encodeURIComponent(shareId);
  let response;
  try { response = await fetch(url, {redirect:'follow',headers:{'user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36','accept':'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8','accept-language':'ru-RU,ru;q=0.9,en;q=0.7'},signal:AbortSignal.timeout(18000)}); }
  catch { throw new Error('Wildberries не ответил на запрос. Попробуй ещё раз позже.'); }
  const html = await response.text();
  if (!response.ok) throw new Error('Wildberries вернул ошибку HTTP ' + response.status + '. Возможно, запрос временно ограничен.');
  const ids = extractIds(html);
  if (!ids.length) {
    const blocked = /captcha|доступ ограничен|robot|cloudflare/i.test(html);
    throw new Error(blocked ? 'Wildberries показал защитную проверку. Автоимпорт сейчас недоступен.' : 'Ссылка открылась, но список товаров не найден в HTML Wildberries. Сайт мог загрузить его динамически или скрыть от автоматического доступа.');
  }
  let cards = [];
  try {
    const api = 'https://card.wb.ru/cards/v4/detail?appType=1&curr=rub&dest=-1257786&spp=30&nm=' + ids.join(';');
    const cardRes = await fetch(api,{headers:{'user-agent':'Mozilla/5.0','accept':'application/json'},signal:AbortSignal.timeout(15000)});
    if (cardRes.ok) { const data=await cardRes.json(); cards=data.products || data.data?.products || []; }
  } catch {}
  const mapped = ids.map(id => {
    const c=cards.find(x=>String(x.id)===String(id));
    const price = c?.sizes?.[0]?.price?.product ?? c?.sizes?.[0]?.price?.basic ?? 0;
    const name = c ? [c.brand,c.name].filter(Boolean).join(' ') : 'Товар WB №'+id;
    return {nmId:String(id),name,price:Math.round(Number(price||0)/100),qty:1,cat:'Другое',url:'https://www.wildberries.ru/catalog/'+id+'/detail.aspx',selected:true};
  });
  return {products:mapped,shareId,sourceCount:ids.length,matchedCount:cards.length};
}
http.createServer(async (req,res)=>{
  const u=new URL(req.url,'http://localhost');
  if (req.method==='GET' && u.pathname==='/api/health') return send(res,200,{ok:true});
  if (req.method==='POST' && u.pathname==='/api/import') {
    let raw=''; req.on('data',c=>{raw+=c;if(raw.length>20000)req.destroy()});
    req.on('end',async()=>{try{const body=JSON.parse(raw||'{}');const result=await importBasket(String(body.url||''));send(res,200,{ok:true,...result});}catch(e){send(res,422,{ok:false,error:e.message||'Не удалось импортировать подборку.'});}});
    return;
  }
  const rel = decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname);
  const file = path.resolve(ROOT,'.'+rel);
  if (!file.startsWith(ROOT+path.sep) && file!==path.join(ROOT,'index.html')) return send(res,403,{error:'Forbidden'});
  fs.readFile(file,(err,data)=>{if(err)return send(res,404,{error:'Not found'});send(res,200,data,MIME[path.extname(file)]||'application/octet-stream')});
}).listen(PORT,'0.0.0.0',()=>console.log('WB Basket Manager listening on '+PORT));
