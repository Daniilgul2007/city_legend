const $=id=>document.getElementById(id);
let products=JSON.parse(localStorage.getItem('wbm-products')||'[]'),editing=null;
const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n)+' ₽';
function save(){localStorage.setItem('wbm-products',JSON.stringify(products));render()}
function render(){
 const q=$('search').value.toLowerCase(),cat=$('category').value;
 const filtered=products.filter(p=>(p.name.toLowerCase().includes(q)||p.cat.toLowerCase().includes(q))&&(!cat||p.cat===cat));
 $('items').innerHTML='';$('empty').classList.toggle('hidden',products.length>0);
 filtered.forEach(p=>{const i=products.indexOf(p),el=document.createElement('article');el.className='item';
 el.innerHTML='<input type="checkbox" '+(p.selected?'checked':'')+' aria-label="Выбрать"><div><h3></h3><p></p><div class="actions"><button class="mini">Изменить</button>'+(p.url?'<button class="mini link">Открыть WB</button>':'')+'</div></div><div class="money"></div>';
 el.querySelector('h3').textContent=p.name;el.querySelector('p').textContent=p.cat+' · '+p.qty+' шт.';el.querySelector('.money').textContent=money(p.price*p.qty);
 el.querySelector('input').onchange=e=>{p.selected=e.target.checked;save()};el.querySelector('.mini').onclick=()=>openEditor(i);if(p.url)el.querySelector('.link').onclick=()=>window.open(p.url,'_blank','noopener');$('items').append(el)});
 const chosen=products.filter(p=>p.selected);$('selectedCount').textContent=chosen.reduce((s,p)=>s+p.qty,0);$('total').textContent=money(chosen.reduce((s,p)=>s+p.price*p.qty,0));
 const old=cat;$('category').innerHTML='<option value="">Все категории</option>'+[...new Set(products.map(p=>p.cat))].map(c=>'<option>'+c+'</option>').join('');$('category').value=old;
}
function openEditor(i=null){editing=i;$('itemForm').reset();$('formTitle').textContent=i===null?'Новый товар':'Изменить товар';$('deleteBtn').classList.toggle('hidden',i===null);if(i!==null){const p=products[i];$('name').value=p.name;$('price').value=p.price;$('qty').value=p.qty;$('cat').value=p.cat;$('url').value=p.url||''}$('editor').showModal()}
function suggest(s){s=s.toLowerCase();if(/тормоз|фильтр|двигател|авто|колодк|ваз|масл|свеч/.test(s))return 'Автозапчасти';if(/телефон|кабел|науш|компьют|заряд/.test(s))return 'Электроника';if(/крем|шампун|космет|туш/.test(s))return 'Красота';if(/футбол|куртк|брюк|плать|обув/.test(s))return 'Одежда';return 'Другое'}
$('addBtn').onclick=$('emptyAdd').onclick=()=>openEditor();$('search').oninput=render;$('category').onchange=render;
$('saveUrl').onclick=()=>{localStorage.setItem('wbm-share-url',$('shareUrl').value.trim());$('importStatus').textContent='Ссылка сохранена на этом устройстве.'};
$('shareUrl').value=localStorage.getItem('wbm-share-url')||'';
$('name').oninput=()=>{if(!$('cat').dataset.touched)$('cat').value=suggest($('name').value)};$('cat').onchange=()=>$('cat').dataset.touched='1';
$('itemForm').onsubmit=e=>{e.preventDefault();const p={name:$('name').value.trim(),price:Number($('price').value),qty:Number($('qty').value),cat:$('cat').value,url:$('url').value.trim(),selected:editing===null?true:products[editing].selected};if(editing===null)products.push(p);else products[editing]=p;$('cat').dataset.touched='';$('editor').close();save()};
$('deleteBtn').onclick=()=>{if(editing!==null){products.splice(editing,1);$('editor').close();save()}};
$('importBtn').onclick=async()=>{
 const url=$('shareUrl').value.trim();if(!url){$('importStatus').textContent='Сначала вставь ссылку на подборку Wildberries.';return}
 $('importBtn').disabled=true;$('importBtn').textContent='Загружаю…';$('importStatus').textContent='Подключаюсь к Wildberries. Это может занять несколько секунд…';
 try{
  const r=await fetch('./api/import',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url})});
  const data=await r.json();if(!r.ok||!data.ok)throw new Error(data.error||'Не удалось получить товары.');
  const incoming=data.products||[];if(!incoming.length)throw new Error('В подборке не удалось распознать товары.');
  const existing=new Set(products.map(p=>p.url).filter(Boolean));let added=0;
  incoming.forEach(p=>{if(!existing.has(p.url)){p.cat=suggest(p.name);products.push(p);added++}});
  localStorage.setItem('wbm-share-url',url);save();
  $('importStatus').textContent='Импортировано: '+added+' из '+incoming.length+' позиций. Найдено карточек с ценами: '+data.matchedCount+'. Проверь названия и цены.';
 }catch(e){$('importStatus').textContent='Не получилось импортировать: '+e.message+' Можно продолжить вручную.'}
 finally{$('importBtn').disabled=false;$('importBtn').textContent='Импортировать'}
};
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});render();
