import {
  $,
  btn,
  icon as i,
  esc,
  money,
  uid,
  dialog,
  popup,
  dismiss,
  language,
  toast,
  database,
} from './core.js'
import { messages } from './lang.js'
import { dishes } from './dishes.js'
const { pick, t, set, selector } = language('koji.lang', messages)
const views = ['menu', 'orders', 'kitchen', 'tables'],
  navIcons = ['utensils', 'receipt-text', 'chef-hat', 'qr-code']
const cats = ['all', 'rice', 'noodle', 'side', 'drink', 'sweet'],
  symbols = ['layout-grid', 'beef', 'soup', 'salad', 'cup-soda', 'ice-cream-bowl']
const numbers = Array.from({ length: 12 }, (_, j) => String(j + 1).padStart(2, '0'))
const statuses = ['pending', 'cooking', 'ready', 'served', 'paid', 'cancelled']
let data,
  commit,
  view,
  table,
  cat = 0,
  query = '',
  draft,
  editing,
  locked = false
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const ensure = (ok) => {
  if (!ok) throw Error('stale')
}
const cart = (s, n = table) => s.carts[n] || []
const active = (s, n = table) => s.orders.filter((o) => o.table === n && o.stage < 4)
const sum = (a) => a.reduce((n, m) => n + m, 0)
const count = (lines) => sum(lines.map((l) => l.qty))
const price = (l) => (dishes[l.id].price + (l.opt === 'large' ? 40 : 0) + (l.egg ? 25 : 0)) * l.qty
const sub = (lines) => sum(lines.map(price))
const total = (lines) => sub(lines) + Math.round(sub(lines) * 0.1)
const due = (orders) => sum(orders.map((o) => total(o.lines)))
const sold = (lines) => lines.some((l) => data.sold.includes(l.id))
const opts = (l) => [l.opt && t(l.opt), l.egg && t('egg'), esc(l.note)].filter(Boolean).join(' · ')
const tag = (n) => t('table') + ' ' + n
const key = (o) => '#' + String(o.id).padStart(3, '0')
const urlFor = (n) => new URL('?table=' + n, location.href).href
const logo = () =>
  `<span class="brand"><img src="assets/logo.svg" alt="" width="43"><span>${pick(['麴日食堂', 'Koji', '麹日食堂'])}<small>KOJI SHOKUDO</small></span></span>`
const modal = (name, s) => popup(name, s + '<p class="err" role="alert"></p>', t('close'))
const local = () => `<p class="local">${t('local')}</p>`
const top = () =>
  `<a href="#main" class="skip">${t('skip')}</a><header><div class="wrap line"><a href="#menu">${logo()}</a><nav>${views.map((x, j) => `<a href="#${x}" ${x === view ? 'aria-current="page"' : ''}>${i(navIcons[j])}${t(x)}${x === 'orders' && active(data).length ? '<b>' + active(data).length + '</b>' : ''}</a>`).join('')}</nav><div class="tools row">${btn('switch', i('scan-line') + tag(table), 'pill')}${selector()}</div></div></header>`
function grid() {
  return (
    dishes
      .filter(
        (d) =>
          (!cat || d.group === cat) &&
          [...d.label, ...d.desc].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
      )
      .map((d) => {
        const off = data.sold.includes(d.id)
        return `<button type="button" class="card" data-act="dish:${d.id}" ${off ? 'disabled' : ''}><span class="photo"><img src="assets/${d.id}.webp" alt="">${off ? '<em>' + t('sold') + '</em>' : [0, 1, 6].includes(d.id) ? '<em>' + i('flame', 14) + t('hot') + '</em>' : ''}</span><span class="details"><strong>${pick(d.label)}</strong><small>${pick(d.desc)}</small><span class="line">${money(d.price)}<span class="add">${i('plus', 20)}</span></span></span></button>`
      })
      .join('') || `<p class="empty">${t('none')}</p>`
  )
}
function menu() {
  const lines = cart(data)
  return `<div class="menu"><div><section class="hero"><div class="kicker">${i('star', 16)} ${t('chef')}</div><h1>${pick(dishes[0].label)}</h1><p>${t('hero')}</p>${btn('dish:0', data.sold.includes(0) ? t('sold') : t('choose') + ' ' + i('arrow-right', 17), 'primary', '', data.sold.includes(0) ? 'disabled' : '')}</section>
<div class="filters line"><div class="cats">${cats.map((x, j) => btn('cat:' + j, i(symbols[j], 17) + t(x), '', '', `aria-pressed="${j === cat}"`)).join('')}</div><label class="finder">${i('search', 17)}<input id="query" type="search" value="${esc(query)}" placeholder="${t('find')}" aria-label="${t('find')}"></label></div>
<div class="grid">${grid()}</div></div>
<aside class="panel"><h2 class="row">${i('shopping-bag', 22)} ${t('cart')} <b>${count(lines)}</b></h2><div id="tray">${tray()}</div></aside></div>
<div class="dock">${btn('cart', i('shopping-bag') + t('open') + ' (' + count(lines) + ')<span>' + money(total(lines)) + '</span>', 'primary')}</div>`
}
function stepper(l, id = '') {
  return `<span class="stepper">${btn('minus:' + id, i('minus', 15), '', t('minus'), l.qty === 1 ? 'disabled' : '')}<b>${l.qty}</b>${btn('plus:' + id, i('plus', 15), '', t('plus'), l.qty >= 20 ? 'disabled' : '')}</span>`
}
function tray() {
  const lines = cart(data)
  return (
    (lines.length
      ? `<div class="items">${lines.map((l) => `<div class="item"><div class="row"><img width="58" height="58" src="assets/${l.id}.webp" alt=""><div class="grow">${btn('edit:' + l.uid, pick(dishes[l.id].label) + i('pencil', 13))}<p class="muted">${opts(l)}</p></div>${btn('del:' + l.uid, i('trash-2', 17), 'ico', t('remove'))}</div><div class="line">${stepper(l, l.uid)}<strong>${data.sold.includes(l.id) ? t('sold') : money(price(l))}</strong></div></div>`).join('')}</div>`
      : `<div class="empty illustration"><span>${i('soup', 64)}<u>✦</u><u>✦</u></span><strong>${t('empty')}</strong><p>${t('tip')}</p></div>`) +
    `<div class="bill"><p class="line">${t('subtotal')}<span>${money(sub(lines))}</span></p><p class="line">${t('service')}<span>${money(total(lines) - sub(lines))}</span></p><h3 class="line">${t('total')}<strong>${money(total(lines))}</strong></h3></div>${sold(lines) ? '<p class="bad">' + t('soldWarn') + '</p>' : ''}${btn('send', t('send') + i('arrow-right', 18), 'primary block', '', !lines.length || sold(lines) ? 'disabled' : '')}${active(data).length ? btn('orders', t('bill') + ' ' + money(due(active(data))), 'outline block') : ''}${local()}`
  )
}
function dish(id, line) {
  const d = dishes[id]
  editing = line
  draft = line
    ? { ...line }
    : {
        id,
        uid: uid(),
        qty: 1,
        opt: d.group <= 2 ? 'regular' : d.group === 4 ? 'normal' : '',
        note: '',
        egg: false,
      }
  const main = d.group <= 2
  modal(
    pick(d.label),
    `<img src="assets/${id}.webp" alt="" class="dish-img"><div class="line"><p>${pick(d.desc)}</p><strong>${money(d.price)}</strong></div>
${draft.opt ? `<fieldset><legend>${t(main ? 'size' : 'ice')}</legend>${(main ? ['regular', 'large'] : ['normal', 'less', 'noice']).map((o) => `<label><input type="radio" name="opt" value="${o}" ${draft.opt === o ? 'checked' : ''}>${t(o)} ${o === 'large' ? '+40' : ''}</label>`).join('')}</fieldset>` : ''}
${main ? `<label><input type="checkbox" id="egg" ${draft.egg ? 'checked' : ''}> ${t('egg')} +25</label>` : ''}
<label class="field">${t('note')}<input id="note" value="${esc(draft.note)}" placeholder="${t('hint')}"></label><div class="line action"><div id="qty">${stepper(draft)}</div>${btn('add', (line ? t('save') : t('add')) + ' · ' + money(price(draft)), 'primary grow')}</div>`,
  )
}
function updatePrice() {
  const minus = $('#qty button:first-child'),
    plus = $('#qty button:last-child')
  const focused = document.activeElement
  $('#qty b').textContent = draft.qty
  minus.disabled = draft.qty <= 1
  plus.disabled = draft.qty >= 20
  if (focused === minus && minus.disabled) plus.focus({ preventScroll: true })
  if (focused === plus && plus.disabled) minus.focus({ preventScroll: true })
  $('[data-act=add]').textContent = (editing ? t('save') : t('add')) + ' · ' + money(price(draft))
}
function linesHtml(o) {
  return o.lines
    .map(
      (l) =>
        `<div class="line orderline"><div class="grow"><b>${l.qty} × ${pick(dishes[l.id].label)}</b><p class="muted">${opts(l)}</p></div>${money(price(l))}</div>`,
    )
    .join('')
}
const orderTime = (o) =>
  new Date(o.time).toLocaleString(document.documentElement.lang, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
function order(o, k = false) {
  return `<article class="panel order"><h3 class="line">${k ? tag(o.table) + ' · ' : ''}${key(o)}<small>${orderTime(o)}</small></h3>${linesHtml(o)}<div class="line"><span class="status s${o.stage}">${t(statuses[o.stage])}</span><b>${money(total(o.lines))}</b></div>
${k ? btn('advance:' + o.id + '-' + o.stage, t(['start', 'done', 'serve'][o.stage]) + i('arrow-right', 16), 'primary block') : o.stage === 0 ? btn('void:' + o.id, t('void'), 'outline block') : o.stage === 4 ? btn('receipt:' + o.bill, i('receipt-text') + t('receipt'), 'outline block') : ''}</article>`
}
function head(label, act = '') {
  return `<div class="line heading"><h1>${t(label)}</h1>${act}</div>`
}
function orders() {
  const current = active(data),
    past = data.orders.filter((o) => o.table === table && o.stage >= 4)
  const can = current.length && current.every((o) => o.stage === 3)
  return `<section class="small">${head('orders', btn('menu', i('plus') + t('new'), 'outline'))}
${current.length ? `<div class="panel"><h2 class="line">${tag(table)} · ${t('unpaid')}<span>${money(due(current))}</span></h2>${can ? '' : `<p class="muted">${t('next')}</p>`}${btn(can ? 'pay' : 'kitchen', i(can ? 'credit-card' : 'chef-hat') + t(can ? 'pay' : 'kitchen'), 'primary block')}</div>` : `<p class="empty">${t('emptyOrders')}</p>`}
${current.map((o) => order(o)).join('')}${past.length ? '<h2>' + t('history') + '</h2>' : ''}${past.map((o) => order(o)).join('')}</section>`
}
function kitchen() {
  return (
    head('kitchen', btn('state', i('utensils') + t('state'), 'outline')) +
    `<div class="columns">${statuses
      .slice(0, 3)
      .map((s, j) => {
        const list = data.orders.filter((o) => o.stage === j).reverse()
        return `<section><h2 class="row"><span class="status s${j}">${t(s)}</span>${list.length}</h2>${list.map((o) => order(o, true)).join('') || '<p class="empty">' + t('clear') + '</p>'}</section>`
      })
      .join('')}</div>`
  )
}
function qr(n) {
  const code = qrcode(0, 'M')
  code.addData(urlFor(n))
  code.make()
  return code.createSvgTag({ cellSize: 6, margin: 24, scalable: true })
}
function tables() {
  return (
    head('tables') +
    `<div class="tables">${numbers.map((n) => `<div class="panel"><h3 class="line">${tag(n)}<small>${t(active(data, n).length ? 'occupy' : 'free')}</small></h3><div class="qr">${qr(n)}</div>${btn('go:' + n, t('visit'), 'primary block')}${btn('qr:' + n, i('printer', 16) + t('qr'), 'outline block')}</div>`).join('')}</div>`
  )
}
function bill(list, paid = false) {
  modal(
    t(paid ? 'receipt' : 'pay'),
    `<div class="receipt">${logo()}<h3>${tag(list[0].table)} · ${t(paid ? 'paid' : 'bill')}</h3>${list.map((o) => `<h3>${key(o)} · ${orderTime(o)}</h3>${linesHtml(o)}`).join('')}<p class="line">${t('service')}<b>${money(due(list) - sum(list.map((o) => sub(o.lines))))}</b></p><h2 class="line">${t('total')}<span>${money(due(list))}</span></h2>${local()}${btn(paid ? 'print' : 'confirm', t(paid ? 'print' : 'payNow'), 'primary block')}</div>`,
  )
}
let trayOpen = false,
  paying
function render() {
  const focus = document.activeElement
  const was = focus?.id === 'query'
  const step = focus?.closest('.item .stepper') ? focus.dataset.act : null
  const supplyId = focus?.closest('#supply') ? focus.dataset.act.split('-')[0] : null
  $('#app').innerHTML =
    top() +
    `<main id="main" tabindex="-1" class="wrap">${{ menu, orders, kitchen, tables }[view]()}${view === 'menu' ? '' : local()}</main>`
  if (was && $('#query')) {
    $('#query').focus({ preventScroll: true })
    $('#query').setSelectionRange(focus.selectionStart, focus.selectionEnd)
  }
  if (trayOpen && dialog.open) $('.modal-body').innerHTML = tray() + '<p class="err" role="alert"></p>'
  if (dialog.open && $('#supply')) $('#supply').innerHTML = supply()
  if (step) {
    const control = $('[data-act="' + CSS.escape(step) + '"]', trayOpen ? dialog : $('#tray') || document)
    const next = control?.disabled ? $('button:not(:disabled)', control.parentElement) : control
    next?.focus({ preventScroll: true })
  }
  if (supplyId) $('#supply [data-act^="' + supplyId + '-"]')?.focus({ preventScroll: true })
}
function supply() {
  return dishes
    .map(
      (d) =>
        `<div class="line orderline"><strong>${pick(d.label)}</strong>${btn('stock:' + d.id + '-' + Number(data.sold.includes(d.id)), t(data.sold.includes(d.id) ? 'sold' : 'live'), 'outline', pick(d.label) + ' · ' + t(data.sold.includes(d.id) ? 'sold' : 'live'))}</div>`,
    )
    .join('')
}
const close = () => {
  trayOpen = false
  dismiss()
}
dialog.addEventListener('close', () => (trayOpen = false))
let navigation = 0
function route() {
  navigation++
  close()
  const raw = new URLSearchParams(location.search).get('table') ?? '01'
  table = numbers.includes(raw) ? raw : '01'
  view = views.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'menu'
  if (raw !== table) {
    view = 'tables'
    history.replaceState(null, '', '?table=01#tables')
    toast(t('invalid'))
  }
  render()
  window.scrollTo(0, 0)
}
function go(x, n = table) {
  history.pushState(null, '', '?table=' + n + '#' + x)
  route()
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'query') {
    query = e.target.value
    $('.grid').innerHTML = grid()
  }
  if (e.target.name === 'opt') {
    draft.opt = e.target.value
    updatePrice()
  }
  if (e.target.id === 'egg') {
    draft.egg = e.target.checked
    updatePrice()
  }
})
document.addEventListener('change', (e) => {
  if (e.target.id === 'lang') {
    set(e.target.value)
    render()
  }
})
async function act(a, v) {
  if (a === 'retry') return location.reload()
  // History may change while another tab is keeping the transaction queued.
  const seat = table,
    origin = navigation
  if (views.includes(a)) return go(a)
  const num = Number(v)
  const [id, stage] = v.split('-').map(Number)
  const line = cart(data).find((l) => l.uid === v)
  if (a === 'close') return close()
  if (a === 'cat') {
    cat = num
    render()
    $('[data-act="cat:' + v + '"]').focus({ preventScroll: true })
    return
  }
  if (a === 'dish') return dish(num)
  if (a === 'edit') {
    trayOpen = false
    return dish(line.id, line)
  }
  if (a === 'cart') {
    modal(t('cart') + ' · ' + tag(table), tray())
    trayOpen = true
    return
  }
  if (['plus', 'minus', 'del'].includes(a)) {
    const delta = a === 'plus' ? 1 : -1
    if (!v) {
      draft.qty = Math.max(1, Math.min(20, draft.qty + delta))
      return updatePrice()
    }
    await commit((s) => {
      const target = cart(s, seat).find((l) => l.uid === v)
      ensure(target)
      if (a === 'del') {
        ensure(same(line, target))
        s.carts[seat] = cart(s, seat).filter((l) => l.uid !== v)
      } else if (target.qty + delta < 1 || target.qty + delta > 20) throw Error('limit')
      else target.qty += delta
    })
  }
  if (a === 'add') {
    const original = editing,
      item = { ...draft, note: $('#note').value.trim() }
    await commit((s) => {
      if (s.sold.includes(item.id)) throw Error('soldWarn')
      const lines = (s.carts[seat] ??= [])
      if (original) {
        const idx = lines.findIndex((l) => l.uid === original.uid)
        ensure(same(original, lines[idx]))
        lines[idx] = item
      } else lines.push(item)
    })
    if (origin !== navigation) return
    close()
    toast(t(original ? 'saved' : 'added'))
  }
  if (a === 'send') {
    const expected = cart(data)
    await commit((s) => {
      ensure(expected.length && same(expected, cart(s, seat)))
      if (expected.some((l) => s.sold.includes(l.id))) throw Error('soldWarn')
      s.orders.unshift({ id: ++s.counter, time: Date.now(), stage: 0, table: seat, lines: cart(s, seat) })
      s.carts[seat] = []
    })
    if (origin !== navigation) return
    go('orders', seat)
    toast(t('sent'))
  }
  if (a === 'void')
    modal(t('void') + ' #' + v, `<p>${t('voidAsk')}</p>${btn('cancel:' + v, t('void'), 'primary block')}`)
  if (a === 'cancel' || a === 'advance') {
    await commit((s) => {
      const o = s.orders.find((o) => o.id === id)
      ensure(
        o &&
          (a !== 'cancel' || o.table === seat) &&
          o.stage === (a === 'cancel' ? 0 : stage) &&
          o.stage < 3,
      )
      o.stage = a === 'cancel' ? 5 : o.stage + 1
    })
    if (origin === navigation) close()
  }
  if (a === 'state') modal(t('state'), '<div id="supply">' + supply() + '</div>')
  if (a === 'stock')
    await commit((s) => {
      ensure(Number(s.sold.includes(id)) === stage)
      if (stage) s.sold = s.sold.filter((d) => d !== id)
      else s.sold.push(id)
    })
  if (a === 'pay') {
    paying = active(data)
    bill(paying)
  }
  if (a === 'confirm') {
    const ref = uid(),
      expected = paying
    await commit((s) => {
      const list = active(s, seat)
      ensure(list.length && same(list, expected) && list.every((o) => o.stage === 3))
      for (const o of list) {
        o.stage = 4
        o.bill = ref
      }
    })
    if (origin !== navigation) return
    bill(
      data.orders.filter((o) => o.bill === ref && o.table === seat),
      true,
    )
  }
  if (a === 'receipt')
    bill(
      data.orders.filter((o) => o.bill === v),
      true,
    )
  if (a === 'switch')
    modal(
      t('select'),
      `<div class="picker">${numbers.map((n) => btn('go:' + n, tag(n), n === table ? 'primary' : 'outline')).join('')}</div>`,
    )
  if (a === 'go') {
    cat = 0
    query = ''
    go('menu', v)
  }
  if (a === 'qr')
    modal(
      t('qr'),
      `<div class="printqr">${logo()}<h1>${tag(v)}</h1>${qr(v)}<p>${t('scan')}</p><a href="${urlFor(v)}">${urlFor(v)}</a>${local()}${btn('print', i('printer') + t('print'), 'primary block')}</div>`,
    )
  if (a === 'print') window.print()
}
document.addEventListener('click', async (e) => {
  if (e.target.closest('.skip')) {
    e.preventDefault()
    $('#main').focus()
    return
  }
  const b = e.target.closest('[data-act]')
  if (!b || locked) return
  const step = b.closest('.stepper')
  if (!step) locked = true
  try {
    const [a, v = ''] = b.dataset.act.split(':')
    await act(a, v)
  } catch (err) {
    const msg = t(messages[err.message] ? err.message : 'failed')
    if (dialog.open && $('.err', dialog)) $('.err', dialog).textContent = msg
    else toast(msg)
  } finally {
    if (!step) locked = false
  }
})
function failed() {
  close()
  $('#app').innerHTML =
    `<main class="empty"><p>${t('failed')}</p>${btn('retry', t('retry'), 'outline')}</main>`
}
try {
  commit = await database(
    'koji.demo.v1',
    () => ({ counter: 0, carts: {}, orders: [], sold: [] }),
    (s) => {
      if (!s) return failed()
      data = s
      if (view) render()
    },
  )
  route()
  window.addEventListener('popstate', route)
} catch {
  failed()
}
