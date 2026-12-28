/*!
 * Ledgerly
 * Copyright (c) 2026 Ogechukwu Onuora. All rights reserved.
 * Original source: https://github.com/subjectiverealityy/ledger-app
 * See the LICENSE file for terms.
 */
import { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { Archive, ArchiveRestore, Ban, Search, Check, Delete, Plus, Minus, ChevronDown, ChevronLeft, ChevronRight, Calendar, NotebookText, Settings, Pencil, Trash2, X, Download, AlertTriangle, LogIn, LogOut, UserPlus, RotateCcw, Rocket, Copy, CalendarDays, CalendarRange, CalendarSearch, ArrowUp } from 'lucide-react';

// Where feedback emails are sent. Set this to your real address.
const FEEDBACK_EMAIL = 'oge.o.onuora@gmail.com';

// Currencies with hand-picked symbols (the browser's own would be ambiguous or less familiar).
const COMMON_CURRENCIES = [
  // African currencies first
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira' },
  { code: 'GHS', symbol: '₵', name: 'Ghanaian Cedi' },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand' },
  { code: 'XOF', symbol: 'CFA', name: 'West African CFA Franc' },
  // Others
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar' },
];

// Every currency in current use (ISO 4217, as of 2026). Names and symbols come from the browser.
const ISO_CURRENCY_CODES =
  'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP ' +
  'CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR ' +
  'IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU ' +
  'MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG ' +
  'SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST ' +
  'XAF XCD XCG XOF XPF YER ZAR ZMW ZWG';

const currencyName = (() => {
  let names = null;
  try {
    names = new Intl.DisplayNames(['en-GB'], { type: 'currency' });
  } catch (e) {}
  return (code) => {
    try {
      const name = names && names.of(code);
      if (name && name !== code) return name.charAt(0).toUpperCase() + name.slice(1);
    } catch (e) {}
    return code;
  };
})();

// "A$", "₹", "₩"... Falls back to the narrow symbol where that's unambiguous, otherwise the code itself.
const currencySymbol = (code) => {
  const symbolFor = (display) => {
    try {
      const part = new Intl.NumberFormat('en-GB', { style: 'currency', currency: code, currencyDisplay: display })
        .formatToParts(0)
        .find((p) => p.type === 'currency');
      return part ? part.value : code;
    } catch (e) {
      return code;
    }
  };
  const symbol = symbolFor('symbol');
  if (symbol !== code) return symbol;
  const narrow = symbolFor('narrowSymbol');
  return narrow && narrow !== '$' ? narrow : code;
};

// All currencies, alphabetically by name.
const CURRENCIES = [
  ...COMMON_CURRENCIES,
  ...ISO_CURRENCY_CODES.split(' ')
    .filter((code) => !COMMON_CURRENCIES.some((c) => c.code === code))
    .map((code) => ({ code, symbol: currencySymbol(code), name: currencyName(code) })),
].sort((a, b) => a.name.localeCompare(b.name));
const currencyOf = (code) =>
  CURRENCIES.find((c) => c.code === code) || (code ? { code, symbol: code, name: code } : COMMON_CURRENCIES[0]);

// One-time tips shown to new users, keyed by name, one bullet per array entry.
// TIP_SCREEN says which screen each belongs to.
const TIPS = {
  firstItem: [
    <>Once you add an item, tap the big ‘✓’ button to add its <strong>price</strong> and <strong>quantity</strong>.</>,
    <><strong>Tip:</strong> Double-tap an item to remove it.</>,
  ],
  quantity: [
    <>To <strong>change the quantity by 1</strong>, tap ‘−’/‘+’ beside the big ‘✓’ button.</>,
    <><strong>Tip:</strong> ‘00’ and ‘000’ are provided at the right side of the keypad for faster entry.</>,
  ],
  price: [
    <>Remember to enter the <strong>total price</strong>.</>,
    <><strong>Tip:</strong> ‘00’ and ‘000’ are provided at the right side of the keypad for faster entry.</>,
  ],
  ledger: [
    <>You can <strong>search past entries</strong> here.</>,
    <><strong>Tip:</strong> Double-tap an entry to edit or void it.</>,
  ],
  totals: [
    <>View your ledger’s daily, monthly and yearly <strong>totals</strong> here.</>,
    <>You can <strong>jump</strong> to a specific day’s or month’s entries by tapping ‘<span className="underline underline-offset-2">x entries</span>’.</>,
  ],
  settings: [
    <>You can <strong>download your ledgers</strong> here.</>,
    <>Remember to <strong>create an account</strong>.</>,
  ],
};
const TIP_SCREEN = { firstItem: 1, price: 2, quantity: 3, ledger: 4, totals: 5 }; // settings is an overlay, handled separately
const DEMO_TIPS = ['firstItem', 'ledger', 'totals'];
// Shown in the demo's Settings in place of a real account.
const DEMO_ACCOUNT = { id: 'demo', prefix: 'demo:', emails: [{ address: 'you@example.com', primary: true, addedAt: 0 }] };
const DEMO_NOTICE = 'You can’t add entries in the demo. Switch to the real app.';

// Intl formatters are slow to create, so build them once and reuse.
const NUM_FMT = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 2 });
const DAY_FMT = new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short' });
const MONTH_YEAR_FMT = new Intl.DateTimeFormat('en-NG', { month: 'long', year: 'numeric' });

const fmt = (n) => NUM_FMT.format(Number(n || 0));
// Quantities get thousands separators but keep every decimal the user typed.
const fmtQty = (q) => {
  const [whole, frac] = String(q).split('.');
  return NUM_FMT.format(Number(whole || 0)) + (frac != null ? '.' + frac : '');
};

// Lets a long amount break onto a new line after a comma instead of running out of its box.
const breakable = (text) =>
  String(text)
    .split(',')
    .flatMap((part, i, all) => (i < all.length - 1 ? [part + ',', <wbr key={i} />] : [part]));

// An amount with its currency symbol. The symbol is drawn in Manrope (see currency-symbols.css), even inside
// Space Mono amounts, so every symbol and code stand-in (CHF, SAR) looks the same everywhere.
const money = (symbol, amount) => [<span key="sym" className="cur-sym">{symbol}</span>, ...breakable(amount)];

// Picks a text size by length: each step is [most characters, class], the last one catches the rest.
const sizeFor = (text, steps) => (steps.find(([max]) => text.length <= max) || steps[steps.length - 1])[1];
// Ledger columns are fixed widths, so these steps are worked out from Space Mono's glyph width (0.6em).
const PRICE_COL_SIZES = [[11, 'text-sm'], [13, 'text-xs'], [Infinity, 'text-[11px]']];
const QTY_COL_SIZES = [[7, 'text-sm'], [8, 'text-xs'], [Infinity, 'text-[11px]']];
// Totals sit beside a label, so they step down sooner and wrap after that.
const TOTAL_SIZES = [[13, 'text-lg'], [17, 'text-base'], [Infinity, 'text-sm']];

// Keypad readouts shrink to fit the screen as the number grows, like a calculator.
// `chars` counts glyphs at full size; the allowance covers the cursor and gaps.
const fitFontSize = (chars) => `min(3rem, calc((100cqw - 16px) / ${(0.64 * Math.max(chars, 1)).toFixed(3)}))`;

// When an entry happened. Edited entries carry their own date in `at`; older ones use their id,
// which is the moment they were saved.
const entryTime = (e) => (e.at != null ? e.at : e.id);
// Ledger lists are kept newest first.
const byNewest = (a, b) => entryTime(b) - entryTime(a) || b.id - a.id;

const monthKeyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const monthLabelOf = (d) => MONTH_YEAR_FMT.format(d);

const dayLabelOf = (d) => {
  const key = d.toDateString();
  const today = new Date();
  if (key === today.toDateString()) return 'Today';
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  if (key === yest.toDateString()) return 'Yesterday';
  return DAY_FMT.format(d);
};

// Roll the (already voided-free) daily buckets up into larger periods.
const rollupOf = (dailyBuckets, keyFn) => {
  const map = new Map();
  dailyBuckets.forEach((d) => {
    const key = keyFn(d.date);
    if (!map.has(key)) map.set(key, { key, date: d.date, total: 0, count: 0, otherCurrencies: {} });
    const b = map.get(key);
    b.total += d.total;
    b.count += d.count;
    Object.entries(d.otherCurrencies).forEach(([code, o]) => {
      if (!b.otherCurrencies[code]) b.otherCurrencies[code] = { total: 0, count: 0 };
      b.otherCurrencies[code].total += o.total;
      b.otherCurrencies[code].count += o.count;
    });
  });
  return Array.from(map.values()).sort((a, b) => b.date - a.date);
};

// One row of the ledger list. Memoised so it only re-renders when its own data changes.
const EntryRow = memo(function EntryRow({ e, dayKey, showDay, defaultCurrency, dayRefs, onOpenActions }) {
  const cur = e.currency || defaultCurrency;
  const qtyText = '×' + fmtQty(e.quantity);
  const priceText = currencyOf(cur).symbol + fmt(e.price);
  return (
    <div>
      {showDay && (
        <div
          ref={(el) => {
            dayRefs.current[dayKey] = el;
          }}
          className="px-4 py-1 text-[10px] uppercase tracking-[0.15em] font-semibold"
          style={{ background: 'rgba(245,243,238,0.05)', color: '#7C8883' }}
        >
          {dayLabelOf(new Date(entryTime(e)))}
        </div>
      )}
      <div
        onDoubleClick={() => onOpenActions(e.id)}
        className="px-4 py-3 flex items-center text-sm select-none"
        style={{
          borderBottom: '1px dashed rgba(245,243,238,0.08)',
          opacity: e.voided ? 0.5 : 1,
          touchAction: 'manipulation',
        }}
      >
        <span className="flex-1 min-w-0 font-medium" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
          <span className="inline-flex items-center">
            {e.name}
            {cur !== defaultCurrency && (
              <span className="ml-1.5 text-[9px] px-1.5 rounded-full uppercase" style={{ background: 'rgba(1,169,157,0.12)', color: '#01A99D' }}>
                {e.currency}
              </span>
            )}
            {e.voided && (
              <span className="ml-1.5 text-[9px] px-1.5 rounded-full uppercase" style={{ background: 'rgba(245,243,238,0.08)', color: '#7C8883' }}>
                Void
              </span>
            )}
          </span>
          {e.quantity >= 2 && (
            <span className="block text-[11px] mono-num" style={{ color: '#7C8883' }}>
              {money(currencyOf(cur).symbol, fmt(e.price / e.quantity))}/unit
            </span>
          )}
          {e.voided && e.voidReason && (
            <span className="block text-[11px] font-normal break-words" style={{ color: '#B5BDB9' }}>
              {e.voidReason}
            </span>
          )}
        </span>
        <span className={`w-16 shrink-0 text-center mono-num ${sizeFor(qtyText, QTY_COL_SIZES)}`} style={{ color: '#7C8883' }}>
          {breakable(qtyText)}
        </span>
        <span
          className={`w-24 shrink-0 text-right mono-num font-semibold ${sizeFor(priceText, PRICE_COL_SIZES)}`}
          style={{ color: e.voided ? '#7C8883' : '#01A99D' }}
        >
          {money(currencyOf(cur).symbol, fmt(e.price))}
        </span>
      </div>
    </div>
  );
});

// ---------------------------------------------------------------------------
// Demo mode: in-memory storage + generated mock data
// ---------------------------------------------------------------------------
const makeMemoryStorage = (seed) => {
  const store = new Map(Object.entries(seed));
  return {
    get: async (key) => (store.has(key) ? { key, value: store.get(key) } : null),
    set: async (key, value) => {
      store.set(key, value);
      return { key, value };
    },
    delete: async (key) => {
      store.delete(key);
      return { key, deleted: true };
    },
  };
};

// Small seeded RNG so the demo looks the same every time it is opened.
const seededRandom = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Entries run from the current year back two years. Every year has at least 6 months of
// entries and every month with entries has at least 5 different days.
const buildDemoEntries = ({ seed, catalog, fixedMonthly, fixedYearly, specials, days, perDay, skipPerPastYear, yearFactors, voidIndexes }) => {
  const rand = seededRandom(seed);
  const now = new Date();
  const thisYear = now.getFullYear();
  const usedIds = new Set();
  const out = [];

  const roundPrice = (n) => (n >= 10000 ? Math.round(n / 500) * 500 : n >= 1000 ? Math.round(n / 50) * 50 : Math.round(n / 10) * 10);

  const add = (date, name, quantity, price, currency) => {
    if (date.getTime() > now.getTime()) return;
    let id = date.getTime();
    while (usedIds.has(id)) id += 1;
    usedIds.add(id);
    out.push({ id, name, quantity, price, currency });
  };

  const totalWeight = catalog.reduce((sum, c) => sum + c.weight, 0);
  const pickCatalogItem = () => {
    let r = rand() * totalWeight;
    for (const c of catalog) {
      r -= c.weight;
      if (r <= 0) return c;
    }
    return catalog[0];
  };
  const priceFor = (unit, qty, yi) => roundPrice(unit * qty * yearFactors[yi] * (0.92 + rand() * 0.16));

  for (let offset = 2; offset >= 0; offset--) {
    const year = thisYear - offset;
    const yi = 2 - offset;
    const lastMonth = year === thisYear ? now.getMonth() : 11;

    let months = [];
    for (let m = 0; m <= lastMonth; m++) months.push(m);
    if (year !== thisYear) {
      for (let k = 0; k < skipPerPastYear && months.length > 7; k++) {
        months.splice(Math.floor(rand() * months.length), 1);
      }
    }

    months.forEach((month) => {
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const availableDays = year === thisYear && month === now.getMonth() ? now.getDate() : daysInMonth;
      if (availableDays < 5) return;

      const pool = Array.from({ length: availableDays }, (_, i) => i + 1);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const count = Math.min(availableDays, days[0] + Math.floor(rand() * (days[1] - days[0] + 1)));
      pool.slice(0, count).forEach((day) => {
        const n = perDay[0] + Math.floor(rand() * (perDay[1] - perDay[0] + 1));
        for (let k = 0; k < n; k++) {
          const item = pickCatalogItem();
          const qty = item.qty[Math.floor(rand() * item.qty.length)];
          const date = new Date(year, month, day, 7 + Math.floor(rand() * 13), Math.floor(rand() * 60));
          add(date, item.name, qty, priceFor(item.unit, qty, yi), 'NGN');
        }
      });

      fixedMonthly.forEach((f) => {
        const day = Math.min(availableDays, f.day[0] + Math.floor(rand() * (f.day[1] - f.day[0] + 1)));
        add(new Date(year, month, day, 9, 15), f.name, f.qty, priceFor(f.unit, f.qty, yi), 'NGN');
      });
    });

    fixedYearly.forEach((f) => {
      add(new Date(year, f.month, f.day, 10, 5), f.name, f.qty, roundPrice(f.unit * f.qty * f.factors[yi]), 'NGN');
    });

    specials
      .filter((sp) => sp.yearsAgo === offset)
      .forEach((sp) => add(new Date(year, sp.month, sp.day, 11, 30), sp.name, sp.qty, sp.price, sp.currency));
  }

  out.sort((a, b) => b.id - a.id);
  const reasons = ['Refunded', 'Transfer failed', 'Paid twice by mistake', 'Order cancelled'];
  voidIndexes.forEach((i, n) => {
    if (!out[i]) return;
    out[i].voided = true;
    out[i].voidReason = reasons[n % reasons.length];
  });
  return out;
};

const buildDemoSeed = () => {
  const shopEntries = buildDemoEntries({
    seed: 2024,
    yearFactors: [1, 1.28, 1.55],
    days: [8, 15],
    perDay: [1, 3],
    skipPerPastYear: 2,
    voidIndexes: [5, 19, 41, 133, 290],
    catalog: [
      { name: 'Rice', unit: 62000, qty: [1, 2, 3, 4], weight: 4 },
      { name: 'Beans', unit: 38000, qty: [1, 2], weight: 3 },
      { name: 'Garri', unit: 24000, qty: [1, 2, 3], weight: 4 },
      { name: 'Palm oil', unit: 9500, qty: [2, 4, 6], weight: 3 },
      { name: 'Vegetable oil', unit: 11000, qty: [2, 3, 4], weight: 3 },
      { name: 'Tomatoes', unit: 18000, qty: [1, 2, 3], weight: 4 },
      { name: 'Pepper', unit: 14000, qty: [1, 2], weight: 3 },
      { name: 'Onions', unit: 28000, qty: [1, 2], weight: 2 },
      { name: 'Eggs', unit: 3400, qty: [5, 10, 15, 20], weight: 4 },
      { name: 'Indomie', unit: 7800, qty: [2, 3, 5], weight: 4 },
      { name: 'Sugar', unit: 1300, qty: [12, 24], weight: 2 },
      { name: 'Bread', unit: 1000, qty: [10, 15, 20], weight: 3 },
      { name: 'Maggi', unit: 2200, qty: [2, 4, 6], weight: 3 },
      { name: 'Salt', unit: 350, qty: [20, 30, 50], weight: 1 },
      { name: 'Peak milk', unit: 1100, qty: [12, 24], weight: 2 },
      { name: 'Detergent', unit: 2400, qty: [6, 12], weight: 2 },
      { name: 'Bottled water', unit: 1800, qty: [5, 10, 20], weight: 2 },
      { name: 'Soft drinks', unit: 5500, qty: [2, 3, 5], weight: 2 },
      { name: 'Transport', unit: 3500, qty: [1, 1, 2], weight: 4 },
      { name: 'Generator fuel', unit: 650, qty: [10, 15, 20, 25], weight: 3 },
    ],
    fixedMonthly: [{ name: 'Electricity', unit: 18000, qty: 1, day: [4, 9] }],
    fixedYearly: [{ name: 'Shop rent', month: 0, day: 3, unit: 480000, qty: 1, factors: [1, 1.15, 1.3] }],
    specials: [
      { yearsAgo: 2, month: 8, day: 12, name: 'Receipt rolls', qty: 5, price: 18, currency: 'USD' },
      { yearsAgo: 2, month: 10, day: 3, name: 'POS software', qty: 1, price: 12, currency: 'USD' },
      { yearsAgo: 1, month: 3, day: 9, name: 'Barcode scanner', qty: 1, price: 45, currency: 'USD' },
      { yearsAgo: 1, month: 5, day: 21, name: 'POS software', qty: 1, price: 12, currency: 'USD' },
      { yearsAgo: 1, month: 7, day: 14, name: 'Detergent (Accra)', qty: 20, price: 1150, currency: 'GHS' },
      { yearsAgo: 1, month: 7, day: 15, name: 'Provisions (Accra)', qty: 1, price: 2400, currency: 'GHS' },
      { yearsAgo: 0, month: 1, day: 6, name: 'Receipt rolls', qty: 5, price: 18, currency: 'USD' },
      { yearsAgo: 0, month: 2, day: 17, name: 'POS software', qty: 1, price: 12, currency: 'USD' },
      { yearsAgo: 0, month: 4, day: 5, name: 'Detergent (Accra)', qty: 15, price: 980, currency: 'GHS' },
    ],
  });

  const homeEntries = buildDemoEntries({
    seed: 77,
    yearFactors: [1, 1.26, 1.5],
    days: [6, 11],
    perDay: [1, 2],
    skipPerPastYear: 2,
    voidIndexes: [7, 52],
    catalog: [
      { name: 'Supermarket', unit: 14000, qty: [1], weight: 5 },
      { name: 'Cooking gas', unit: 1100, qty: [3, 6, 12], weight: 1 },
      { name: 'Uber', unit: 4200, qty: [1, 2], weight: 4 },
      { name: 'Pharmacy', unit: 5500, qty: [1], weight: 2 },
      { name: 'Fuel', unit: 650, qty: [15, 20, 30], weight: 3 },
      { name: 'Eating out', unit: 7500, qty: [1, 2], weight: 4 },
      { name: 'Haircut', unit: 3000, qty: [1], weight: 1 },
      { name: 'Laundry', unit: 4500, qty: [1], weight: 2 },
      { name: 'Dispenser water', unit: 1500, qty: [1, 2], weight: 2 },
    ],
    fixedMonthly: [
      { name: 'Electricity token', unit: 12000, qty: 1, day: [5, 12] },
      { name: 'Data bundle', unit: 3500, qty: 1, day: [1, 4] },
    ],
    fixedYearly: [{ name: 'House rent', month: 1, day: 4, unit: 850000, qty: 1, factors: [1, 1.12, 1.25] }],
    specials: [
      { yearsAgo: 2, month: 2, day: 14, name: 'Domain renewal', qty: 1, price: 14, currency: 'USD' },
      { yearsAgo: 1, month: 2, day: 14, name: 'Domain renewal', qty: 1, price: 14, currency: 'USD' },
      { yearsAgo: 1, month: 10, day: 24, name: 'Amazon order', qty: 2, price: 38, currency: 'USD' },
      { yearsAgo: 0, month: 2, day: 14, name: 'Domain renewal', qty: 1, price: 15, currency: 'USD' },
      { yearsAgo: 0, month: 5, day: 8, name: 'Online course', qty: 1, price: 29, currency: 'USD' },
    ],
  });

  const itemsOf = (entries) => Array.from(new Set(entries.map((e) => e.name)));

  return {
    'ledgerly-seen-walkthrough': 'true',
    'ledgerly-loggers': JSON.stringify([
      { id: 'demo-shop', name: 'Provision Store' },
      { id: 'demo-home', name: 'Home & Personal' },
    ]),
    'ledgerly-active-logger': 'demo-shop',
    'ledgerly-items-demo-shop': JSON.stringify(itemsOf(shopEntries)),
    'ledgerly-entries-demo-shop': JSON.stringify(shopEntries),
    'ledgerly-currency-demo-shop': 'NGN',
    'ledgerly-items-demo-home': JSON.stringify(itemsOf(homeEntries)),
    'ledgerly-entries-demo-home': JSON.stringify(homeEntries),
    'ledgerly-currency-demo-home': 'NGN',
  };
};

function PerfEdge() {
  return (
    <div
      className="h-3 w-full shrink-0"
      style={{
        backgroundImage:
          'radial-gradient(circle at 6px 0px, transparent 6px, #0F1210 6.5px)',
        backgroundSize: '12px 12px',
        backgroundPosition: 'top',
      }}
    />
  );
}

function ConfirmCircle({ show, onClick, label, onDecrement, onIncrement, raised }) {
  const hasSteppers = onDecrement || onIncrement;
  return (
    <div
      className={`transition-all duration-300 ease-out ${hasSteppers ? 'flex items-center gap-4' : ''}`}
      style={{
        position: 'fixed', // stays in view even when the page behind it is long
        // Raised in the demo so it clears the Exit Demo pill; always clear of the home bar.
        bottom: `calc(${raised ? '60px' : '2rem'} + env(safe-area-inset-bottom))`,
        zIndex: 30,
        left: '50%',
        right: 'auto',
        margin: 0,
        width: 'max-content',
        opacity: show ? 1 : 0,
        transform: `translate(-50%, ${show ? '0' : '16px'}) scale(${show ? 1 : 0.85})`,
        pointerEvents: show ? 'auto' : 'none',
      }}
    >
      {onDecrement && (
        <button
          onClick={onDecrement}
          aria-label="Decrease by 1"
          className="w-12 h-12 rounded-full flex items-center justify-center shadow-xl active:scale-95 transition-transform"
          style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.15)' }}
        >
          <Minus size={18} color="#F5F3EE" strokeWidth={3} />
        </button>
      )}
      <button
        onClick={onClick}
        aria-label={label || 'Confirm'}
        className="w-20 h-20 rounded-full flex items-center justify-center shadow-2xl active:scale-95 transition-transform"
        style={{ background: '#01A99D', boxShadow: '0 8px 30px rgba(1,169,157,0.45)' }}
      >
        <Check size={34} color="#0F1210" strokeWidth={3} />
      </button>
      {onIncrement && (
        <button
          onClick={onIncrement}
          aria-label="Increase by 1"
          className="w-12 h-12 rounded-full flex items-center justify-center shadow-xl active:scale-95 transition-transform"
          style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.15)' }}
        >
          <Plus size={18} color="#F5F3EE" strokeWidth={3} />
        </button>
      )}
    </div>
  );
}

function TopBar({ title, step, stepLabel, onBack, right, left }) {
  return (
    <div className="flex items-center justify-between pt-5 pb-3">
      {left ? (
        left
      ) : (
        <button
          onClick={onBack}
          className="w-8 h-8 flex items-center justify-center rounded-full"
          style={{ background: onBack ? 'rgba(245,243,238,0.06)' : 'transparent', visibility: onBack ? 'visible' : 'hidden' }}
        >
          <ChevronLeft size={18} color="#F5F3EE" style={{ transform: 'translateX(-1px)' }} />
        </button>
      )}
      <div className="flex flex-col items-center">
        <span className="text-[10px] tracking-[0.2em] uppercase" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
          {stepLabel || `Step ${step} of 3`}
        </span>
        <span className="text-sm font-semibold text-center" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
          {title}
        </span>
      </div>
      {right ? right : <div className="w-8" />}
    </div>
  );
}

function MonthYearPicker({ open, availableMonths, onCancel, onSelect }) {
  const years = Array.from(new Set(Array.from(availableMonths).map((k) => k.split('-')[0]))).sort((a, b) => b - a);
  const [year, setYear] = useState(years[0] || new Date().getFullYear().toString());

  useEffect(() => {
    if (open && years.length && !years.includes(year)) {
      setYear(years[0]);
    }
  }, [open]);

  if (!open) return null;

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const yearIndex = years.indexOf(year);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-6"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xs rounded-2xl p-5"
        style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() => yearIndex < years.length - 1 && setYear(years[yearIndex + 1])}
            disabled={yearIndex >= years.length - 1}
            className="w-7 h-7 flex items-center justify-center rounded-full disabled:opacity-30"
            style={{ background: 'rgba(245,243,238,0.06)' }}
          >
            <ChevronLeft size={14} color="#F5F3EE" />
          </button>
          <span className="text-sm font-semibold mono-num" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
            {year}
          </span>
          <button
            onClick={() => yearIndex > 0 && setYear(years[yearIndex - 1])}
            disabled={yearIndex <= 0}
            className="w-7 h-7 flex items-center justify-center rounded-full disabled:opacity-30"
            style={{ background: 'rgba(245,243,238,0.06)' }}
          >
            <ChevronRight size={14} color="#F5F3EE" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {monthNames.map((name, i) => {
            const monthKey = `${year}-${String(i + 1).padStart(2, '0')}`;
            const enabled = availableMonths.has(monthKey);
            return (
              <button
                key={name}
                disabled={!enabled}
                onClick={() => onSelect(monthKey)}
                className="py-2 rounded-xl text-xs font-medium disabled:opacity-25"
                style={{
                  fontFamily: 'Manrope',
                  background: enabled ? 'rgba(1,169,157,0.12)' : 'rgba(245,243,238,0.04)',
                  color: enabled ? '#01A99D' : '#7C8883',
                }}
              >
                {name}
              </button>
            );
          })}
        </div>

        <button
          onClick={onCancel}
          className="w-full mt-4 py-2.5 rounded-xl text-sm font-medium"
          style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// What a ledger tracks, set in Settings. Ledgers without a type are expenses.
const LEDGER_TYPES = [
  { id: 'income', label: 'Income' },
  { id: 'expenses', label: 'Expenses' },
];
const ledgerTypeLabel = (ledger) => (LEDGER_TYPES.find((t) => t.id === (ledger.type || 'expenses')) || LEDGER_TYPES[1]).label;

// Ledger names must be unique, ignoring capitals and extra spaces. Returns the clashing ledger, if any.
const normaliseLedgerName = (name) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const ledgerWithName = (ledgers, name, exceptId) =>
  ledgers.find((l) => l.id !== exceptId && normaliseLedgerName(l.name) === normaliseLedgerName(name));

// Archived ledgers keep their names, so the clash message says when that's where the name is.
const nameClashMessage = (clash) => `You already have ${clash.archived ? 'an archived' : 'a'} ledger called '${clash.name}'.`;

// Create, switch and rename ledgers. Changing a ledger's type and archiving it only happen in Settings.
function LoggerSwitcher({
  open,
  loggers,
  activeLoggerId,
  onSelect,
  onCreate,
  newName,
  setNewName,
  error,
  onCancel,
  editingLoggerId,
  loggerNameDraft,
  setLoggerNameDraft,
  renameError,
  onStartRename,
  onSaveRename,
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-6"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xs rounded-2xl p-5"
        style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm font-semibold mb-3" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
          Create a new ledger
        </p>
        <div className={`flex gap-2 ${error ? 'mb-2' : 'mb-5'}`}>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onCreate()}
            placeholder="Name e.g. Business Expenses"
            className="flex-1 min-w-0 rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', color: '#F5F3EE' }}
          />
          <button onClick={onCreate} aria-label="Create ledger" className="px-3.5 rounded-xl flex items-center justify-center" style={{ background: '#01A99D' }}>
            <Plus size={16} color="#0F1210" strokeWidth={3} />
          </button>
        </div>
        {error && (
          <p className="text-xs mb-5" style={{ color: '#F87171', fontFamily: 'Manrope' }}>
            {error}
          </p>
        )}
        <p className="text-sm font-semibold mb-1" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
          Switch between ledgers
        </p>
        <p className="text-xs mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
          Tap a ledger to switch to it, or tap{' '}
          <Pencil size={10} color="#7C8883" aria-label="the pencil" className="inline-block align-[-0.5px]" /> to rename it. Archive or download ledgers in Settings.
        </p>
        <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto">
          {loggers.map((l) => {
            const active = l.id === activeLoggerId;
            return (
              <div key={l.id}>
                <div
                  className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                  style={{
                    background: active ? 'rgba(1,169,157,0.12)' : 'rgba(245,243,238,0.04)',
                    border: `1px solid ${active ? '#01A99D' : 'rgba(245,243,238,0.1)'}`,
                  }}
                >
                  {editingLoggerId === l.id ? (
                    <>
                      <input
                        value={loggerNameDraft}
                        onChange={(e) => setLoggerNameDraft(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && onSaveRename()}
                        autoFocus
                        aria-label={`New name for ${l.name}`}
                        className="flex-1 min-w-0 bg-transparent outline-none text-sm"
                        style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}
                      />
                      <button onClick={onSaveRename} className="text-xs font-semibold px-2.5 py-1 -my-0.5 rounded-full shrink-0" style={{ background: '#01A99D', color: '#0F1210' }}>
                        Save
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => onSelect(l.id)} className="flex-1 min-w-0 flex items-center gap-1.5 text-left">
                        <span className="text-sm break-words min-w-0" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
                          {l.name}
                        </span>
                        {active && <Check size={14} color="#01A99D" className="shrink-0" />}
                      </button>
                      <button onClick={() => onStartRename(l)} aria-label={`Rename ${l.name}`} className="shrink-0">
                        <Pencil size={14} color="#7C8883" />
                      </button>
                    </>
                  )}
                </div>
                {editingLoggerId === l.id && renameError && (
                  <p className="text-xs mt-1.5 px-1" style={{ color: '#F87171', fontFamily: 'Manrope' }}>
                    {renameError}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// confirmDanger styles the confirm button as destructive (red), for when it deletes something.
function ConfirmModal({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', confirmDanger = false, onCancel, onConfirm }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-6"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xs rounded-2xl p-5"
        style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm font-semibold mb-1" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
          {title}
        </p>
        <p className="text-xs mb-5" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
          {message}
        </p>
        <div className="flex gap-2.5">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium"
            style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' }}
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
            style={
              confirmDanger
                ? { background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.3)', color: '#F87171', fontFamily: 'Manrope' }
                : { background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' }
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

const MODAL_CARD_STYLE = { background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' };
const pad2 = (n) => String(n).padStart(2, '0');
const toDateInput = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

// Opens when an active entry is double-tapped (voided ones go to the Restore box instead).
// Void asks for an optional reason first, filled in with the last one if it was voided before.
// Voiding can be undone by restoring.
const VOID_REASON_MAX = 120;
const tidyReason = (text) => text.trim().replace(/\s+/g, ' ');
// The name and "3 units, ₦600" at the top of the Edit / Void and Restore boxes.
function EntrySummary({ entry, defaultCurrency }) {
  return (
    <>
      <p className="text-sm font-semibold mb-1 break-words" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
        {entry.name}
      </p>
      <p className="text-xs mb-4" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
        {fmtQty(entry.quantity)} {Number(entry.quantity) === 1 ? 'unit' : 'units'}, {currencyOf(entry.currency || defaultCurrency).symbol}
        {fmt(entry.price)}
      </p>
    </>
  );
}
function EntryActionsModal({ entry, defaultCurrency, onCancel, onEdit, onVoid }) {
  const [step, setStep] = useState('choose'); // 'choose' | 'void'
  const [reason, setReason] = useState('');
  useEffect(() => {
    setStep('choose');
    setReason((entry && entry.voidReason) || '');
  }, [entry]);
  if (!entry) return null;

  const submitVoid = () => onVoid(tidyReason(reason));
  const option = (Icon, title, text, onClick) => (
    <button
      onClick={onClick}
      className="w-full flex items-start gap-3 p-3.5 rounded-2xl text-left"
      style={{ background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', fontFamily: 'Manrope' }}
    >
      {/* The small offsets centre both icons on the title line. */}
      <Icon size={16} color="#01A99D" className="shrink-0 mt-0.5" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold" style={{ color: '#F5F3EE' }}>
          {title}
        </span>
        <span className="block text-xs mt-0.5 leading-snug" style={{ color: '#7C8883' }}>
          {text}
        </span>
      </span>
      <ChevronRight size={16} color="#7C8883" className="shrink-0 mt-0.5" />
    </button>
  );
  const secondaryBtn = 'flex-1 py-2.5 rounded-xl text-sm font-medium';
  const secondaryStyle = { background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={onCancel}>
      <div className="w-full max-w-xs rounded-2xl p-5" style={MODAL_CARD_STYLE} onClick={(e) => e.stopPropagation()}>
        <EntrySummary entry={entry} defaultCurrency={defaultCurrency} />
        {step === 'void' ? (
          <>
            <p className="text-sm font-semibold mb-1" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
              Void this entry?
            </p>
            <p className="text-xs mb-3 leading-snug" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
              It won’t count in totals but it will stay in the ledger for your records. You can restore it any time.
            </p>
            <label className="block text-[11px] uppercase tracking-[0.12em] font-semibold" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
              Reason (optional)
              <input
                autoFocus
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitVoid()}
                maxLength={VOID_REASON_MAX}
                enterKeyHint="done"
                placeholder="e.g. Refunded by the seller"
                aria-label="Reason for voiding"
                className="app-input w-full rounded-xl px-3 py-2.5 mt-1.5 text-sm outline-none normal-case tracking-normal font-normal"
                style={inputStyle}
              />
            </label>
            <div className="flex gap-2.5 mt-4">
              <button onClick={() => setStep('choose')} className={secondaryBtn} style={secondaryStyle}>
                Back
              </button>
              <button
                onClick={submitVoid}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' }}
              >
                Void
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {option(Pencil, 'Edit', 'For entries with mistakes in their name, quantity, price or date.', onEdit)}
              {option(
                Ban,
                <>
                  Void <span className="font-medium" style={{ color: '#7C8883' }}>(reversible)</span>
                </>,
                'For entries you don’t want counted but want to keep in the ledger for your records e.g. refunds, failed transactions.',
                () => setStep('void')
              )}
            </div>
            <button onClick={onCancel} className={`w-full mt-4 ${secondaryBtn}`} style={secondaryStyle}>
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// Opens when a voided entry is double-tapped. The reason for voiding can be added or changed here at any time.
function RestoreEntryModal({ entry, defaultCurrency, onCancel, onRestore, onSaveReason }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  useEffect(() => setEditing(false), [entry && entry.id]);
  if (!entry) return null;

  const startEditing = () => {
    setDraft(entry.voidReason || '');
    setEditing(true);
  };
  const save = () => {
    onSaveReason(tidyReason(draft));
    setEditing(false);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={onCancel}>
      <div className="w-full max-w-xs rounded-2xl p-5" style={MODAL_CARD_STYLE} onClick={(e) => e.stopPropagation()}>
        <EntrySummary entry={entry} defaultCurrency={defaultCurrency} />
        <p className="text-sm font-semibold mb-1" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
          Restore this entry?
        </p>
        <p className="text-xs mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
          It will count in totals again.
        </p>
        {/* The pencil opens a box under the line and hides while it's open: Save closes it. */}
        {entry.voidReason ? (
          <p className="text-xs break-words" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
            Reason for voiding: {entry.voidReason}
            {!editing && (
              <button
                onClick={startEditing}
                aria-label="Edit the reason for voiding"
                className="relative inline-flex align-middle ml-1.5 -mt-0.5 before:absolute before:-inset-2.5"
              >
                <Pencil size={12} color="#01A99D" />
              </button>
            )}
          </p>
        ) : editing ? (
          <p className="text-xs font-semibold" style={{ color: '#01A99D', fontFamily: 'Manrope' }}>
            Add a reason for voiding
          </p>
        ) : (
          <button onClick={startEditing} className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: '#01A99D', fontFamily: 'Manrope' }}>
            <Pencil size={12} /> Add a reason for voiding
          </button>
        )}
        {editing && (
          <div className="flex items-center gap-2 rounded-xl px-3 py-2 mt-2" style={inputStyle}>
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && save()}
              maxLength={VOID_REASON_MAX}
              enterKeyHint="done"
              placeholder="e.g. Refunded by the seller"
              aria-label="Reason for voiding"
              className="app-input flex-1 min-w-0 bg-transparent outline-none text-xs"
              style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}
            />
            <button onClick={save} className="text-xs font-semibold px-2.5 py-1 -my-0.5 rounded-full shrink-0" style={{ background: '#01A99D', color: '#0F1210' }}>
              Save
            </button>
          </div>
        )}
        <div className="flex gap-2.5 mt-5">
          <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' }}>
            Keep it void
          </button>
          <button onClick={onRestore} className="flex-1 py-2.5 rounded-xl text-sm font-semibold" style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' }}>
            Restore
          </button>
        </div>
      </div>
    </div>
  );
}

// Opens from Edit in the box above. Saving overwrites the entry (see saveEntryEdit in LedgerApp).
// onBack returns to the Edit / Void choices; onCancel (a tap outside, or Discard) closes it.
function EditEntryModal({ entry, defaultCurrency, onCancel, onBack, onSave }) {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [date, setDate] = useState('');
  const [pickingCurrency, setPickingCurrency] = useState(false);
  // What 'Discard' leads to once confirmed: onCancel (closed by a tap outside) or onBack. null when not asking.
  const [confirmDiscard, setConfirmDiscard] = useState(null);

  useEffect(() => {
    if (!entry) return;
    setName(entry.name);
    setQuantity(String(entry.quantity));
    setPrice(String(entry.price));
    setCurrency(entry.currency || defaultCurrency);
    setDate(toDateInput(new Date(entryTime(entry))));
    setPickingCurrency(false);
    setConfirmDiscard(null);
  }, [entry]);

  if (!entry) return null;

  const decimalOnly = (setter) => (ev) => {
    const v = ev.target.value.replace(',', '.');
    if (/^\d*\.?\d*$/.test(v) && v.length <= 12) setter(v);
  };
  const today = toDateInput(new Date());
  const qty = parseFloat(quantity);
  const amount = parseFloat(price);
  const rawName = name.trim();
  const trimmedName = rawName.charAt(0).toUpperCase() + rawName.slice(1); // capitalised like new items on step 1
  const changed =
    rawName !== entry.name ||
    qty !== parseFloat(entry.quantity) ||
    amount !== parseFloat(entry.price) ||
    currency !== (entry.currency || defaultCurrency) ||
    date !== toDateInput(new Date(entryTime(entry)));
  // What to fix before saving, shown above the buttons.
  const problem = !rawName
    ? 'Enter an item name.'
    : !(qty > 0)
    ? 'Quantity must be more than 0.'
    : !(amount > 0)
    ? 'Total price must be more than 0.'
    : !date
    ? 'Choose a date.'
    : date > today
    ? 'The date can’t be in the future.'
    : null;
  const canSave = !problem && changed;
  // Unsaved edits are never lost without asking, whether from a stray tap outside the box or from Back.
  const leaveVia = (leave) => (changed ? setConfirmDiscard(() => leave) : leave());
  const tapOutside = () => leaveVia(onCancel);
  const cur = currencyOf(currency);

  const labelCls = 'block text-[11px] uppercase tracking-[0.12em] font-semibold mb-1.5';
  const fieldStyle = { background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', color: '#F5F3EE', fontFamily: 'Manrope' };
  const fieldCls = 'w-full rounded-xl px-3 py-2.5 text-sm outline-none';

  // The scrollbar's space is always reserved (on both sides, to stay centred), so the box doesn't jump
  // sideways when its height changes and a scrollbar comes or goes.
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" style={{ background: 'rgba(0,0,0,0.6)', scrollbarGutter: 'stable both-edges' }} onClick={tapOutside}>
      <div className="min-h-full flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-xs rounded-2xl p-5" style={MODAL_CARD_STYLE} onClick={(e) => e.stopPropagation()}>
          <p className="text-sm font-semibold mb-4" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
            Edit entry
          </p>

          <label className={labelCls} style={{ color: '#7C8883' }}>
            Item
            <input value={name} onChange={(e) => setName(e.target.value)} className={`${fieldCls} mt-1.5 normal-case tracking-normal font-normal`} style={fieldStyle} />
          </label>

          <div className="flex gap-2.5 mt-3">
            <label className={`${labelCls} w-24 shrink-0`} style={{ color: '#7C8883' }}>
              Quantity
              <input
                value={quantity}
                onChange={decimalOnly(setQuantity)}
                inputMode="decimal"
                className={`${fieldCls} mt-1.5 mono-num normal-case tracking-normal font-normal`}
                style={fieldStyle}
              />
            </label>
            <div className={`${labelCls} flex-1 min-w-0`} style={{ color: '#7C8883' }}>
              Total price
              <div className="flex gap-1.5 mt-1.5">
                <button
                  type="button"
                  onClick={() => setPickingCurrency(true)}
                  aria-label={`Currency: ${cur.name}. Change`}
                  className="shrink-0 rounded-xl px-2.5 text-sm font-semibold normal-case tracking-normal"
                  style={{ ...fieldStyle, color: '#01A99D' }}
                >
                  {cur.symbol}
                </button>
                <input
                  value={price}
                  onChange={decimalOnly(setPrice)}
                  inputMode="decimal"
                  aria-label="Total price"
                  className={`${fieldCls} min-w-0 mono-num normal-case tracking-normal font-normal`}
                  style={fieldStyle}
                />
              </div>
            </div>
          </div>

          <label className={`${labelCls} mt-3`} style={{ color: '#7C8883' }}>
            Date
            <input
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
              className={`${fieldCls} mt-1.5 normal-case tracking-normal font-normal`}
              style={{ ...fieldStyle, colorScheme: 'dark' }}
            />
          </label>

          {/* Always one line tall, so the box doesn't change height as this comes and goes. */}
          <p role="status" className="text-xs mt-3" style={{ minHeight: 16, color: problem ? '#F87171' : '#7C8883', fontFamily: 'Manrope' }}>
            {problem || (changed ? '' : 'Nothing changed yet.')}
          </p>

          <div className="flex gap-2.5 mt-3">
            <button
              onClick={() => leaveVia(onBack)}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium"
              style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' }}
            >
              Back
            </button>
            <button
              onClick={() => canSave && onSave({ name: trimmedName, quantity: qty, price: amount, currency, date })}
              disabled={!canSave}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
              style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope', opacity: canSave ? 1 : 0.4 }}
            >
              Save
            </button>
          </div>
        </div>
      </div>

      <div onClick={(e) => e.stopPropagation()}>
        <CurrencyPicker
          open={pickingCurrency}
          value={currency}
          onCancel={() => setPickingCurrency(false)}
          onSelect={(code) => {
            setCurrency(code);
            setPickingCurrency(false);
          }}
        />
        <ConfirmModal
          open={!!confirmDiscard}
          title="Discard your changes?"
          message={`Your edits to '${entry.name}' haven’t been saved.`}
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          confirmDanger
          onCancel={() => setConfirmDiscard(null)}
          onConfirm={() => confirmDiscard && confirmDiscard()}
        />
      </div>
    </div>
  );
}

function CurrencyPicker({ open, value, onCancel, onSelect, title = 'Currency for this entry', intro }) {
  const [query, setQuery] = useState('');
  const selectedRef = useRef(null);

  // Start each opening with no search, scrolled to the selected currency.
  useEffect(() => {
    if (!open) return;
    setQuery('');
    if (selectedRef.current) selectedRef.current.scrollIntoView({ block: 'nearest' });
  }, [open]);

  if (!open) return null;
  const q = query.trim().toLowerCase();
  const shown = q
    ? CURRENCIES.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q))
    : CURRENCIES;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-6"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xs rounded-2xl p-5"
        style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className={`text-sm font-semibold ${intro ? 'mb-1' : 'mb-3'}`} style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
          {title}
        </p>
        {intro && (
          <p className="text-xs mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            {intro}
          </p>
        )}
        <div className="relative mb-2.5">
          <Search size={14} color="#7C8883" className="absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && shown.length === 1 && onSelect(shown[0].code)}
            enterKeyHint="search"
            placeholder="Search e.g. dollar, USD, $"
            aria-label="Search currencies"
            className="app-input w-full rounded-xl pl-8 pr-3 py-2 text-sm outline-none"
            style={inputStyle}
          />
        </div>
        <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto">
          {shown.length === 0 && (
            <p className="text-xs px-1 py-2" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
              No currency matches ‘{query.trim()}’.
            </p>
          )}
          {shown.map((c) => (
            <button
              key={c.code}
              ref={value === c.code ? selectedRef : undefined}
              onClick={() => onSelect(c.code)}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl text-left"
              style={{
                background: value === c.code ? 'rgba(1,169,157,0.12)' : 'rgba(245,243,238,0.04)',
                border: `1px solid ${value === c.code ? '#01A99D' : 'rgba(245,243,238,0.1)'}`,
              }}
            >
              <span className="text-sm" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
                {c.name}
              </span>
              <span className="text-xs" style={{ color: value === c.code ? '#01A99D' : '#7C8883', fontFamily: 'Manrope' }}>
                {c.symbol}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Shown once to brand-new users, after the walkthrough: name the first ledger, say what it tracks and choose a currency.
// It can't be dismissed without finishing, so nobody starts with an unnamed ledger.
function FirstLedgerSetup({ open, initialCurrency, onDone }) {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(initialCurrency);
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const [type, setType] = useState('expenses'); // ledgers track expenses unless set otherwise
  if (!open) return null;
  const ready = name.trim() !== '';
  const finish = () => ready && onDone(name.trim().replace(/\s+/g, ' '), currency, type);
  const c = currencyOf(currency);
  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.6)' }}>
        <div className="w-full max-w-xs rounded-2xl p-5" style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' }}>
          <p className="text-sm font-semibold mb-1" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
            Set up your first ledger
          </p>
          <p className="text-xs mb-4" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            Let’s start with one thing you want to track, like your business income, transport spend, or a savings goal. Give it a name below.
          </p>

          <label htmlFor="first-ledger-name" className="block text-[11px] uppercase tracking-[0.12em] font-semibold mb-1.5" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            Ledger name
          </label>
          <input
            id="first-ledger-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && finish()}
            enterKeyHint="done"
            placeholder="Name e.g. Business Expenses"
            className="app-input w-full rounded-xl px-3 py-2.5 text-sm outline-none mb-4"
            style={inputStyle}
          />

          <p className="block text-[11px] uppercase tracking-[0.12em] font-semibold mb-1.5" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            Ledger type
          </p>
          {/* The same Income / Expenses choice as each ledger has in Settings, full width here. */}
          <div role="radiogroup" aria-label="What this ledger tracks" className="flex rounded-xl p-1 mb-4" style={inputStyle}>
            {LEDGER_TYPES.map((t) => {
              const on = type === t.id;
              return (
                <button
                  key={t.id}
                  role="radio"
                  aria-checked={on}
                  onClick={() => setType(t.id)}
                  className="flex-1 py-1.5 rounded-lg text-sm font-medium"
                  style={{ background: on ? '#01A99D' : 'transparent', color: on ? '#0F1210' : '#7C8883', fontFamily: 'Manrope' }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <p className="block text-[11px] uppercase tracking-[0.12em] font-semibold mb-1.5" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            Default currency
          </p>
          <button
            onClick={() => setPickingCurrency(true)}
            className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 mb-5 text-sm text-left"
            style={inputStyle}
          >
            <span className="flex-1 min-w-0 truncate">{c.name}</span>
            <span className="text-xs shrink-0" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
              {c.symbol}
            </span>
            <ChevronRight size={15} color="#7C8883" className="shrink-0" />
          </button>

          <button
            onClick={finish}
            disabled={!ready}
            className="w-full py-2.5 rounded-xl text-sm font-semibold"
            style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope', opacity: ready ? 1 : 0.4 }}
          >
            Start
          </button>
        </div>
      </div>
      <CurrencyPicker
        open={pickingCurrency}
        value={currency}
        title="Default currency"
        onCancel={() => setPickingCurrency(false)}
        onSelect={(code) => {
          setCurrency(code);
          setPickingCurrency(false);
        }}
      />
    </>
  );
}

const WALKTHROUGH_SLIDES = [
  {
    title: 'One app, many ledgers',
    body: 'Each ledger can track either income or expenses. All currencies are supported. Switch between your ledgers at any time.',
  },
  {
    title: 'Fast entry, few taps',
    body: 'Built for quick, one-handed use. Select or add an item, then use the on-screen keypad to enter its price and quantity.',
  },
  {
    title: 'Your app, your data',
    body: 'Download ledgers as a spreadsheet (CSV) to analyse in Excel, Google Sheets, an AI assistant, or any way you like.',
  },
];

function Walkthrough({ open, step, setStep, onDismiss, doneLabel = 'Get started' }) {
  if (!open) return null;
  const slide = WALKTHROUGH_SLIDES[step];
  const isLast = step === WALKTHROUGH_SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: '#0F1210' }}>
      <div className="w-full max-w-xs flex flex-col items-center text-center">
        <span className="mono-num" style={{ fontSize: '2.5rem', lineHeight: 1, color: '#01A99D' }}>
          {step + 1}/{WALKTHROUGH_SLIDES.length}
        </span>
        <p className="text-lg font-bold mt-4 mb-2" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
          {slide.title}
        </p>
        <p className="text-sm leading-relaxed mb-8" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
          {slide.body}
        </p>

        <div className="flex items-center gap-1.5 mb-8">
          {WALKTHROUGH_SLIDES.map((_, i) => (
            <div
              key={i}
              className="rounded-full"
              style={{
                width: '6px',
                height: '6px',
                background: i === step ? '#01A99D' : 'rgba(245,243,238,0.15)',
                transition: 'background 200ms ease',
              }}
            />
          ))}
        </div>

        <div className="w-full flex gap-2.5">
          {step > 0 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="flex-1 py-3 rounded-2xl text-sm font-medium"
              style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' }}
            >
              Back
            </button>
          )}
          <button
            onClick={() => (isLast ? onDismiss() : setStep((s) => s + 1))}
            className="flex-1 py-3 rounded-2xl text-sm font-semibold"
            style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' }}
          >
            {isLast ? doneLabel : 'Next'}
          </button>
        </div>

        <button
          onClick={onDismiss}
          disabled={isLast}
          aria-hidden={isLast}
          tabIndex={isLast ? -1 : 0}
          className="mt-4 text-xs"
          style={{ color: '#7C8883', fontFamily: 'Manrope', visibility: isLast ? 'hidden' : 'visible' }}
        >
          Skip
        </button>
      </div>
    </div>
  );
}

// ---- Accounts (UI prototype: everything is stored on this device and no email is actually sent) ----
const MAX_EMAILS = 3;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// "oge@yahoo.com" -> "o•••@yahoo.com", used as a hint when signing in.
const maskEmail = (address) => {
  const [name, domain] = address.split('@');
  return `${name.charAt(0)}•••@${domain}`;
};

const inputStyle = { background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', color: '#F5F3EE', fontFamily: 'Manrope' };

// Two steps: enter an email, then the 6-digit code "sent" to it. Calls onVerified with the lower-cased email.
// Limits on the 6-digit codes (a real backend would enforce these too).
const RESEND_WAIT_MS = 60 * 1000; // between codes to the same email
const CODE_LIFETIME_MS = 10 * 60 * 1000;
const MAX_CODE_TRIES = 5; // wrong guesses before a new code is needed

// Two steps: enter an email, then the 6-digit code "sent" to it. Calls onVerified with the lower-cased email.
// neutral: never says whether the email has an account (used for signing in), so nobody can use the
// form to find out who uses the app. canReceiveCode says whether a code would really arrive.
function EmailCodeForm({ heading, intro, validateEmail, onVerified, onCancel, neutral = false, canReceiveCode = () => true }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeAddress, setCodeAddress] = useState(''); // where the current code went
  const [sentCode, setSentCode] = useState(null); // null when no code would arrive
  const [sentAt, setSentAt] = useState(0);
  const [wrongTries, setWrongTries] = useState(0);
  const [lastSent, setLastSent] = useState({}); // email -> when its last code was sent
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');

  const waitFor = (address, at) => Math.max(0, Math.ceil(((lastSent[address] || 0) + RESEND_WAIT_MS - at) / 1000));
  const resendWait = waitFor(codeAddress, now);
  const triesUsedUp = wrongTries >= MAX_CODE_TRIES;

  // Ticks the "Resend code (42s)" countdown.
  useEffect(() => {
    if (step !== 'code' || resendWait === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step, resendWait > 0]);

  const send = (address) => {
    const at = Date.now();
    setLastSent((prev) => ({ ...prev, [address]: at }));
    setNow(at);
    setSentCode(canReceiveCode(address) ? String(Math.floor(100000 + Math.random() * 900000)) : null);
    setSentAt(at);
    setWrongTries(0);
    setCode('');
    setCodeAddress(address);
    setError('');
    setStep('code');
  };

  const sendCode = () => {
    const address = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(address)) {
      setError('Enter a valid email address.');
      return;
    }
    const problem = validateEmail ? validateEmail(address) : null;
    if (problem) {
      setError(problem);
      return;
    }
    const wait = waitFor(address, Date.now());
    if (wait > 0) {
      if (address === codeAddress) {
        // Same email again within the wait: go back to its code rather than sending another.
        setError('');
        setStep('code');
      } else {
        setError(`Wait ${wait}s before requesting another code for this email.`);
      }
      return;
    }
    send(address);
  };

  const verify = () => {
    if (triesUsedUp) {
      setError('Too many wrong codes. Tap ‘Resend code’ to get a new one.');
      return;
    }
    if (sentCode && Date.now() - sentAt > CODE_LIFETIME_MS) {
      setError('That code has expired. Tap ‘Resend code’ to get a new one.');
      return;
    }
    if (!sentCode || code !== sentCode) {
      const tries = wrongTries + 1;
      setWrongTries(tries);
      setError(tries >= MAX_CODE_TRIES ? 'Too many wrong codes. Tap ‘Resend code’ to get a new one.' : 'That code isn’t right. Check it and try again.');
      return;
    }
    onVerified(codeAddress);
  };

  return (
    <div className="w-full">
      <p className="text-sm font-semibold mb-1" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
        {heading}
      </p>
      {step === 'email' ? (
        <>
          <p className="text-xs mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            {intro}
          </p>
          <input
            type="email"
            autoFocus
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && sendCode()}
            enterKeyHint="send"
            autoComplete="email"
            placeholder="you@example.com"
            className="app-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={inputStyle}
          />
        </>
      ) : (
        <>
          <p className="text-xs mb-2" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            {neutral ? (
              <>
                If <span style={{ color: '#F5F3EE' }}>{codeAddress}</span> is linked to an account, we have sent a 6-digit code to it.
              </>
            ) : (
              <>
                Enter the 6-digit code that was sent to <span style={{ color: '#F5F3EE' }}>{codeAddress}</span>.
              </>
            )}
          </p>
          <p className="text-[11px] mb-3 rounded-lg px-2.5 py-1.5" style={{ color: '#01A99D', background: 'rgba(1,169,157,0.08)', fontFamily: 'Manrope' }}>
            {sentCode ? (
              <>
                Prototype: no email is sent. Your code is <span className="mono-num font-bold">{sentCode}</span>.
              </>
            ) : (
              'Prototype: this email isn’t linked to an account, so no code would arrive.'
            )}
          </p>
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => e.key === 'Enter' && verify()}
            inputMode="numeric"
            autoComplete="one-time-code"
            enterKeyHint="done"
            placeholder="000000"
            className="app-input w-full rounded-xl px-3 py-2.5 text-lg outline-none mono-num tracking-[0.4em] text-center"
            style={inputStyle}
          />
          <div className="flex justify-between mt-2">
            <button
              onClick={() => {
                setStep('email');
                setError('');
              }}
              className="text-[11px] underline underline-offset-2"
              style={{ color: '#7C8883', fontFamily: 'Manrope' }}
            >
              Use a different email
            </button>
            <button
              onClick={() => send(codeAddress)}
              disabled={resendWait > 0}
              className="text-[11px] underline underline-offset-2 disabled:no-underline"
              style={{ color: resendWait > 0 ? 'rgba(124,136,131,0.6)' : '#7C8883', fontFamily: 'Manrope' }}
            >
              {resendWait > 0 ? `Resend code (${resendWait}s)` : 'Resend code'}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="text-xs mt-2" style={{ color: '#F87171', fontFamily: 'Manrope' }}>
          {error}
        </p>
      )}
      <div className="flex gap-2.5 mt-4">
        {onCancel && (
          <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' }}>
            Cancel
          </button>
        )}
        <button
          onClick={step === 'email' ? sendCode : verify}
          disabled={step === 'email' ? !email.trim() : code.length !== 6 || triesUsedUp}
          className="flex-1 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40"
          style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' }}
        >
          {step === 'email' ? 'Send code' : 'Verify'}
        </button>
      </div>
    </div>
  );
}

// hint: an optional small line under the form.
function EmailCodeModal({ open, onCancel, hint, ...formProps }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={onCancel}>
      <div className="w-full max-w-xs rounded-2xl p-5" style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' }} onClick={(e) => e.stopPropagation()}>
        <EmailCodeForm {...formProps} onCancel={onCancel} />
        {hint && (
          <p className="text-[11px] mt-3 text-center break-words" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

// Copies text to the clipboard, falling back to the older copy command where the Clipboard API is unavailable.
const copyToClipboard = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }
};

// The demo has no Settings screen; this explains what the real one offers instead.
function DemoSettingsModal({ open, onClose }) {
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef(null);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  if (!open) return null;

  const copyEmail = async () => {
    if (!(await copyToClipboard(FEEDBACK_EMAIL))) return;
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  const items = [
    <>
      Send feedback to the developer at{' '}
      <button onClick={copyEmail} className="underline underline-offset-2" style={{ color: '#01A99D' }}>
        {FEEDBACK_EMAIL}
      </button>
      <button
        onClick={copyEmail}
        aria-label={copied ? 'Email copied' : 'Copy email'}
        className="inline-flex align-middle ml-1 -mt-0.5"
      >
        {copied ? <Check size={12} color="#01A99D" strokeWidth={3} /> : <Copy size={12} color="#01A99D" />}
      </button>
      {copied && <span style={{ color: '#01A99D' }}> (copied)</span>}
    </>,
    `Sign up and link up to ${MAX_EMAILS} emails.`,
    'Archive ledgers, or download ledgers after choosing between the ‘income’ or ‘expenses’ type for each of them.',
    'Change your default currency.',
    'Revisit the intro screens or this walkthrough demo.',
    'Download your ledgers as a spreadsheet (CSV) to analyse them in Excel, Google Sheets, an AI assistant, or any way you like.',
    'Sign out or delete your account.',
  ];

  return (
    // Above every toast, including the demo's "can't add entries" toast (z-index 95).
    <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.6)', zIndex: 100 }} onClick={onClose}>
      <div
        className="w-full max-w-xs rounded-2xl p-5"
        style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)', fontFamily: 'Manrope' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <p className="text-xs mb-2" style={{ color: '#01A99D' }}>
          Settings isn’t available in the demo.
        </p>
        <p className="text-xs mb-2" style={{ color: '#F5F3EE' }}>
          In the real app’s Settings, you can:
        </p>
        <ul className="flex flex-col gap-1.5 mb-5 text-xs" style={{ color: '#7C8883', lineHeight: 1.45 }}>
          {items.map((item, i) => (
            <li key={i} className="flex gap-2">
              <span aria-hidden="true" className="shrink-0 rounded-full" style={{ width: 4, height: 4, marginTop: 6.7, background: '#01A99D' }} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <button onClick={onClose} className="w-full py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE' }}>
          Close
        </button>
      </div>
    </div>
  );
}

// A Settings section whose heading has a caret that hides and shows what's under it. Starts closed unless startOpen.
function CollapsibleSection({ title, startOpen = false, children }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex items-center gap-1 text-xs uppercase tracking-[0.15em] ${open ? 'mb-2' : 'mb-8'}`}
        style={{ color: '#7C8883', fontFamily: 'Manrope' }}
      >
        {title}
        <ChevronDown size={14} aria-hidden="true" style={{ transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform 200ms ease' }} />
      </button>
      {open && children}
    </>
  );
}

function SettingsScreen({
  onClose,
  loggers,
  archivedLoggers,
  onArchiveLedger,
  onUnarchiveLedger,
  onSetLedgerType,
  onReplayWalkthrough,
  onOpenLedgerDownload,
  onOpenDemo,
  onRequestDeleteAccount,
  onOpenFeedback,
  demo,
  account, // null when signed out
  onCreateAccount,
  onSignIn,
  onAddEmail,
  onMakePrimary,
  onRequestRemoveEmail,
  onRequestSignOut,
  userCurrency,
  onChangeUserCurrency,
}) {
  const rowStyle = { background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', color: '#F5F3EE', fontFamily: 'Manrope' };
  return (
    <div className="fixed inset-0 z-40 flex justify-center" style={{ background: '#0A0C0B' }}>
      <div
        className="w-full max-w-sm flex flex-col"
        style={{ background: '#0F1210', minHeight: '100dvh', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <PerfEdge />
        <div className="px-5">
          <TopBar
            title="Settings"
            stepLabel="Account"
            right={
              <button onClick={onClose} aria-label="Close settings" className="w-8 h-8 flex items-center justify-center rounded-full" style={{ background: 'rgba(245,243,238,0.06)' }}>
                <X size={16} color="#F5F3EE" />
              </button>
            }
          />
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-10">
          <fieldset className="min-w-0 m-0 p-0 border-0">
          {/* Account */}
          <p className="text-xs uppercase tracking-[0.15em] mb-2 mt-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>Account</p>
          {!account ? (
            <>
              <p className="text-[11.5px] mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
                You’re not signed in. You can use the app without an account. If you create one, your current ledgers will be moved into it.
              </p>
              <div className="flex flex-col gap-2 mb-8">
                <button onClick={onCreateAccount} className="w-full flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium" style={rowStyle}>
                  <UserPlus size={15} color="#01A99D" /> Create an account
                </button>
                <button onClick={onSignIn} className="w-full flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium" style={rowStyle}>
                  <LogIn size={15} color="#7C8883" /> Sign in
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[11.5px] mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
                In case you lose access to an email, you can link up to {MAX_EMAILS} emails (you can sign in with any of them).
              </p>
              <div className="flex flex-col gap-2 mb-8">
                {account.emails.map((e) => (
                  <div key={e.address} className="flex items-center gap-2 p-3 rounded-2xl" style={rowStyle}>
                    <span className="flex-1 min-w-0 text-sm truncate">{e.address}</span>
                    {e.primary ? (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full uppercase shrink-0" style={{ background: 'rgba(1,169,157,0.12)', color: '#01A99D' }}>
                        Primary
                      </span>
                    ) : (
                      <>
                        <button onClick={() => onMakePrimary(e.address)} className="text-[11px] underline underline-offset-2 shrink-0" style={{ color: '#7C8883' }}>
                          Make primary
                        </button>
                        <button onClick={() => onRequestRemoveEmail(e.address)} aria-label={`Remove ${e.address}`} className="shrink-0">
                          <Trash2 size={14} color="#7C8883" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
                {account.emails.length < MAX_EMAILS && (
                  <button onClick={onAddEmail} className="w-full flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium" style={rowStyle}>
                    <Plus size={15} color="#7C8883" /> Add another email ({account.emails.length} of {MAX_EMAILS})
                  </button>
                )}
              </div>
            </>
          )}

          {/* About */}
          <p className="text-xs uppercase tracking-[0.15em] mb-2" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>About</p>
          <div className="flex flex-col gap-2 mb-8">
            <button
              onClick={onReplayWalkthrough}
              className="w-full flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium"
              style={{ background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', color: '#F5F3EE', fontFamily: 'Manrope' }}
            >
              <RotateCcw size={15} color="#7C8883" /> Revisit introductory screens
            </button>
            {onOpenDemo && (
              <button
                onClick={onOpenDemo}
                className="w-full flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium"
                style={{ background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', color: '#F5F3EE', fontFamily: 'Manrope' }}
              >
                <Rocket size={15} color="#7C8883" /> View walkthrough demo
              </button>
            )}
          </div>

          {/* Feedback */}
          <p className="text-xs uppercase tracking-[0.15em] mb-2" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>Contact</p>
          <button
            onClick={onOpenFeedback}
            className="w-full flex items-center gap-2 rounded-2xl px-4 py-3 mb-8 text-sm font-medium"
            style={rowStyle}
          >
            <span aria-hidden="true" style={{ fontSize: '14px', lineHeight: 1 }}>🌷</span> Send feedback
          </button>

          {/* Currency */}
          <p className="text-xs uppercase tracking-[0.15em] mb-2" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>Default currency</p>
          <p className="text-[11.5px] mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            New ledgers start with this currency. Existing ledgers keep the currency that you have set for each of them.
          </p>
          <button
            onClick={onChangeUserCurrency}
            className="w-full flex items-center gap-2 rounded-2xl px-4 py-3 mb-8 text-sm font-medium text-left"
            style={rowStyle}
          >
            <span className="flex-1 min-w-0 truncate">{currencyOf(userCurrency).name}</span>
            <span className="text-xs shrink-0" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
              {currencyOf(userCurrency).symbol}
            </span>
            <ChevronRight size={15} color="#7C8883" className="shrink-0" />
          </button>

          {/* Active ledgers */}
          <CollapsibleSection title="Active ledgers" startOpen>
            <p className="text-[11.5px] mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
              <AlertTriangle size={12} color="#01A99D" className="inline-block align-[-1.5px] mr-1" aria-hidden="true" />
              Set each ledger to ‘Income’ or ‘Expenses’ before you download your data, so the right type shows in the file.
            </p>
            <div className="flex flex-col gap-2 mb-8">
              {loggers.map((l) => (
                <div key={l.id}>
                  <div className="flex items-center gap-2 p-3 rounded-2xl" style={{ background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)' }}>
                        <span className="flex-1 min-w-0 truncate text-sm" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>{l.name}</span>
                        {/* What the ledger tracks. Each option is the same size as the rename Save button in the ledger switcher. */}
                        <div
                          role="radiogroup"
                          aria-label={`What ${l.name} tracks`}
                          className="flex shrink-0 rounded-full -my-0.5"
                          style={{ background: 'rgba(245,243,238,0.06)' }}
                        >
                          {LEDGER_TYPES.map((t) => {
                            const on = (l.type || 'expenses') === t.id;
                            return (
                              <button
                                key={t.id}
                                role="radio"
                                aria-checked={on}
                                onClick={() => onSetLedgerType(l.id, t.id)}
                                className="text-xs font-semibold px-2.5 py-1 rounded-full"
                                style={{ background: on ? '#01A99D' : 'transparent', color: on ? '#0F1210' : '#7C8883', fontFamily: 'Manrope' }}
                              >
                                {t.label}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          onClick={() => onArchiveLedger(l.id)}
                          disabled={loggers.length === 1}
                          aria-label={`Archive ${l.name}`}
                          className="shrink-0 disabled:opacity-40"
                        >
                          <Archive size={14} color="#7C8883" />
                        </button>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>

          {/* Archived ledgers */}
          {archivedLoggers.length > 0 && (
            <CollapsibleSection title="Archived ledgers">
              <p className="text-[11.5px] mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
                These are hidden from the rest of the app, but nothing in them is deleted. Unarchive a ledger to use it again.
              </p>
              <div className="flex flex-col gap-2 mb-8">
                {archivedLoggers.map((l) => (
                  <div key={l.id} className="flex items-center gap-2 p-3 rounded-2xl" style={rowStyle}>
                    <span className="flex-1 min-w-0 truncate text-sm" style={{ color: '#7C8883' }}>{l.name}</span>
                    <button
                      onClick={() => onUnarchiveLedger(l.id)}
                      aria-label={`Unarchive ${l.name}`}
                      className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 -my-0.5 rounded-full shrink-0"
                      style={{ background: 'rgba(1,169,157,0.12)', color: '#01A99D' }}
                    >
                      <ArchiveRestore size={12} /> Unarchive
                    </button>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Data */}
          <p className="text-xs uppercase tracking-[0.15em] mb-2" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>Your data</p>
          <p className="text-[11.5px] mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
            Download your ledgers as a spreadsheet (CSV) to analyse them in Excel, Google Sheets, or an AI assistant.
          </p>
          <button
            onClick={onOpenLedgerDownload}
            className="w-full flex items-center gap-2 rounded-2xl px-4 py-3 mb-8 text-sm font-medium"
            style={{ background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', color: '#F5F3EE', fontFamily: 'Manrope' }}
          >
            <Download size={15} color="#7C8883" /> Download ledgers
          </button>

          {/* Danger zone: only when signed in, since its actions are about the account */}
          {account && (
            <>
              <p className="text-xs uppercase tracking-[0.15em] mb-2" style={{ color: '#F87171', fontFamily: 'Manrope' }}>Danger zone</p>
              <button onClick={onRequestSignOut} className="w-full flex items-center justify-center gap-2 rounded-2xl px-4 py-3 mb-2 text-sm font-medium" style={rowStyle}>
                <LogOut size={15} color="#7C8883" /> Sign out
              </button>
              <button
                onClick={onRequestDeleteAccount}
                className="w-full flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
                style={{ background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.3)', color: '#F87171', fontFamily: 'Manrope' }}
              >
                <AlertTriangle size={15} /> Delete account
              </button>
            </>
          )}
          </fieldset>
        </div>
      </div>
    </div>
  );
}

function Chip({ label, active, onClick, onDoubleClick }) {
  return (
    <button
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      className="px-4 py-2.5 rounded-full text-sm font-medium transition-all border"
      style={{
        fontFamily: 'Manrope',
        background: active ? '#01A99D' : 'rgba(245,243,238,0.04)',
        borderColor: active ? '#01A99D' : 'rgba(245,243,238,0.1)',
        color: active ? '#0F1210' : '#F5F3EE',
      }}
    >
      {label}
    </button>
  );
}

// ---- Toasts: one look for every message that pops up in the middle of the screen ----
// bullets: the lines, each shown with a teal dot. A line in `accent` is drawn in teal.
// onDismiss makes the toast tappable; withClose adds the ×. leaving plays the fade-out.
function Toast({ bullets, accent = [], onDismiss, withClose = false, leaving = false, zIndex = 95, label = 'Dismiss' }) {
  const Box = onDismiss ? 'button' : 'div';
  return (
    <div
      className={`fixed left-1/2 w-full max-w-xs px-4 tip-toast${leaving ? ' leaving' : ''}`}
      style={{ top: '50%', transform: 'translate(-50%, -50%)', zIndex }}
      role="status"
    >
      <Box
        {...(onDismiss ? { onClick: onDismiss, 'aria-label': label } : {})}
        className={`w-full rounded-2xl ${withClose ? 'pl-4 pr-9' : 'px-4'} py-3 text-[13px] text-left shadow-2xl relative block`}
        style={{ background: '#171C19', border: '1px solid rgba(1,169,157,0.4)', color: '#F5F3EE', fontFamily: 'Manrope', lineHeight: 1.45 }}
      >
        <ul className="flex flex-col gap-1.5">
          {bullets.map((s, i) => (
            <li key={i} className="flex gap-2" style={accent.includes(s) ? { color: '#01A99D' } : undefined}>
              <span aria-hidden="true" className="shrink-0 rounded-full" style={{ width: 4, height: 4, marginTop: 7.5, background: '#01A99D' }} />
              <span>{s}</span>
            </li>
          ))}
        </ul>
        {withClose && <X size={14} color="#7C8883" style={{ position: 'absolute', top: 12, right: 12 }} />}
      </Box>
    </div>
  );
}

// A toast that closes itself after `duration`, fading out the same way it faded in (0.25s).
// show(message) opens it, hide() fades it out now, clear() removes it instantly.
function useTimedToast(duration = 3500) {
  const [message, setMessage] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const hide = () => {
    clearTimeout(timer.current);
    setLeaving(true);
    timer.current = setTimeout(() => {
      setMessage(null);
      setLeaving(false);
    }, 250);
  };
  const show = (text) => {
    clearTimeout(timer.current);
    setMessage(text);
    setLeaving(false);
    timer.current = setTimeout(hide, duration);
  };
  const clear = () => {
    clearTimeout(timer.current);
    setMessage(null);
    setLeaving(false);
  };
  return { message, leaving, show, hide, clear };
}

function LedgerApp({ demo = false, onOpenDemo, onExitDemo, storage: accountStorage, accountApi }) {
  // In demo mode everything reads from / writes to a throwaway in-memory store, never the real data.
  // Otherwise the storage belongs to the signed-in account, or to this device when signed out (see Ledgerly at the bottom).
  const demoStorageRef = useRef(null);
  if (demo && !demoStorageRef.current) demoStorageRef.current = makeMemoryStorage(buildDemoSeed());
  const storage = demo ? demoStorageRef.current : accountStorage || window.storage;
  // In the demo, seen tips live in its throwaway store, so every fresh demo shows its tips again.
  const tipsKey = 'ledgerly-seen-tips';

  const demoToast = useTimedToast(); // the demo's "can't add entries" notice

  const [loaded, setLoaded] = useState(false);
  const [screen, setScreen] = useState(4); // the app opens on the ledger; 1-3 are the steps of a new entry, 5 is totals
  const [items, setItems] = useState([]);
  const [entries, setEntries] = useState([]);

  const [loggers, setLoggers] = useState([{ id: 'default', name: 'Ledger 1' }]); // every ledger; archived ones have archived: true
  const activeLoggers = loggers.filter((l) => !l.archived); // never empty: the last one can't be archived
  const archivedLoggers = loggers.filter((l) => l.archived);
  const [activeLoggerId, setActiveLoggerId] = useState('default');
  const [showLoggerSwitcher, setShowLoggerSwitcher] = useState(false);
  const [newLoggerName, setNewLoggerName] = useState('');
  const [newLoggerError, setNewLoggerError] = useState('');

  const [defaultCurrency, setDefaultCurrency] = useState('NGN'); // the open ledger's default
  const [userCurrency, setUserCurrency] = useState(null); // chosen on first use; new ledgers start with it
  const [setupPending, setSetupPending] = useState(false); // brand-new users name their first ledger and pick a currency
  const [entryCurrency, setEntryCurrency] = useState('NGN');
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);

  const [query1, setQuery1] = useState('');
  const itemSearchRef = useRef(null); // Step 1's search box
  const [selectedItem, setSelectedItem] = useState(null);
  const [itemPendingDelete, setItemPendingDelete] = useState(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [restoreEntryId, setRestoreEntryId] = useState(null);
  const [actionEntryId, setActionEntryId] = useState(null); // the entry whose Edit / Void box is open
  const [editEntryId, setEditEntryId] = useState(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false); // the feedback box shows its thank-you instead of the form
  const [totalsView, setTotalsView] = useState('daily'); // 'daily' | 'summary'
  const [searchOpen, setSearchOpen] = useState(false);
  const [voidedOnly, setVoidedOnly] = useState(false); // the 'Voided only' checkbox under the ledger's search box
  // Long lists render in chunks (more rows load as you scroll) so big ledgers stay snappy.
  const [rowLimit, setRowLimit] = useState(60);
  const totalsScrollRef = useRef(null);
  const [dailyLimit, setDailyLimit] = useState(45);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [scrollToMonth, setScrollToMonth] = useState(null);
  const monthRefs = useRef({});

  const [price, setPrice] = useState('');

  const [quantity, setQuantity] = useState('1');
  const [qtyIsDefault, setQtyIsDefault] = useState(true);

  const [lastEntryId, setLastEntryId] = useState(null);
  const [scrollToDay, setScrollToDay] = useState(null);
  const cursorRef = useRef(null);
  const dayRefs = useRef({});
  const logScrollRef = useRef(null);

  const loadLoggerData = async (id, fallbackCurrency = 'NGN') => {
    const fallback = fallbackCurrency;
    try {
      const res = await storage.get(`ledgerly-items-${id}`, false);
      if (res && res.value) {
        const parsed = JSON.parse(res.value);
        setItems(Array.isArray(parsed) ? parsed : []);
      } else {
        setItems([]);
      }
    } catch (e) {
      setItems([]);
    }

    try {
      const res2 = await storage.get(`ledgerly-entries-${id}`, false);
      if (res2 && res2.value) {
        const parsed2 = JSON.parse(res2.value);
        setEntries(Array.isArray(parsed2) ? parsed2 : []);
      } else {
        setEntries([]);
      }
    } catch (e) {
      setEntries([]);
    }

    try {
      const res3 = await storage.get(`ledgerly-currency-${id}`, false);
      const cur = res3 && res3.value ? res3.value : fallback;
      setDefaultCurrency(cur);
      setEntryCurrency(cur);
    } catch (e) {
      setDefaultCurrency(fallback);
      setEntryCurrency(fallback);
    }
  };

  useEffect(() => {
    (async () => {
      let seenWalkthrough = false;
      try {
        const resW = await storage.get('ledgerly-seen-walkthrough', false);
        seenWalkthrough = !!(resW && resW.value === 'true');
      } catch (e) {}
      if (!seenWalkthrough) {
        setShowWalkthrough(true);
      }

      let tipsSeen = null;
      try {
        const resT = await storage.get(tipsKey, false);
        if (resT && resT.value) tipsSeen = JSON.parse(resT.value);
      } catch (e) {}
      if (!Array.isArray(tipsSeen)) {
        // No record yet: brand-new users get every tip; people who used the app before tips existed get none.
        // Every demo session starts with no tips seen.
        tipsSeen = !demo && seenWalkthrough ? Object.keys(TIPS) : [];
        storage.set(tipsKey, JSON.stringify(tipsSeen), false).catch(() => {});
      }
      setSeenTips(tipsSeen);

      let loggersList = [{ id: 'default', name: 'Ledger 1' }];
      let activeId = 'default';
      let hadLedgers = false;

      try {
        const res = await storage.get('ledgerly-loggers', false);
        if (res && res.value) {
          const parsed = JSON.parse(res.value);
          if (Array.isArray(parsed) && parsed.length) {
            loggersList = parsed;
            hadLedgers = true;
          }
        }
      } catch (e) {}

      const usable = loggersList.filter((l) => !l.archived);
      try {
        const res2 = await storage.get('ledgerly-active-logger', false);
        activeId = res2 && res2.value && usable.some((l) => l.id === res2.value) ? res2.value : usable[0].id;
      } catch (e) {
        activeId = usable[0].id;
      }

      let savedUserCurrency = null;
      try {
        const resC = await storage.get('ledgerly-user-currency', false);
        if (resC && resC.value) savedUserCurrency = resC.value;
      } catch (e) {}
      setUserCurrency(savedUserCurrency);

      // First-ledger setup: 'pending' until done. With no record yet, only brand-new users get it
      // (no intro seen, no ledgers saved); people who used the app before it existed already have their ledgers.
      if (!demo) {
        let setup = null;
        try {
          const resS = await storage.get('ledgerly-setup', false);
          if (resS && resS.value) setup = resS.value;
        } catch (e) {}
        if (!setup) {
          setup = seenWalkthrough || hadLedgers ? 'done' : 'pending';
          storage.set('ledgerly-setup', setup, false).catch(() => {});
        }
        setSetupPending(setup === 'pending');
      }

      setLoggers(loggersList);
      setActiveLoggerId(activeId);
      await loadLoggerData(activeId, savedUserCurrency || 'NGN');
      setLoaded(true);
    })();
  }, []);

  const [isSwitchingLogger, setIsSwitchingLogger] = useState(false);

  // ---- App-level settings, walkthrough, data portability ----
  const [showSettings, setShowSettings] = useState(false);
  // The demo has no Settings page: the gear opens a box that explains what the real app's Settings offers.
  const [demoSettingsOpen, setDemoSettingsOpen] = useState(false);
  const openSettings = () => (demo ? setDemoSettingsOpen(true) : setShowSettings(true));

  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [walkthroughStep, setWalkthroughStep] = useState(0);

  const [editingLoggerId, setEditingLoggerId] = useState(null);
  const [loggerNameDraft, setLoggerNameDraft] = useState('');
  const [renameError, setRenameError] = useState('');

  const [showLedgerDownload, setShowLedgerDownload] = useState(false);
  const [downloadSelection, setDownloadSelection] = useState([]); // ids of ledgers ticked for download

  const [showDeleteAccount, setShowDeleteAccount] = useState(false);

  // ---- Account (prototype; real app only). The accounts themselves are managed by Ledgerly. ----
  const account = accountApi ? accountApi.account : null; // null when signed out
  const [emailFlow, setEmailFlow] = useState(null); // null | 'create' (an account) | 'signin' | 'add' (another email)
  const [emailPendingRemove, setEmailPendingRemove] = useState(null);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);

  // The current ledgers become the new account's, so Settings stays open and shows it.
  const createAccount = (address) => {
    setEmailFlow(null);
    accountApi.createAccount(address);
  };

  const addEmail = (address) => {
    setEmailFlow(null);
    accountApi.addEmail(address);
  };

  const removeEmail = () => {
    accountApi.removeEmail(emailPendingRemove);
    setEmailPendingRemove(null);
  };

  const signOut = () => {
    setShowSignOutConfirm(false);
    accountApi.signOut(); // the app reloads with this device's signed-out ledgers
  };

  // ---- First-time tips ----
  const [seenTips, setSeenTips] = useState(null); // null until loaded from storage
  const [activeTip, setActiveTip] = useState(null);

  const markTipsSeen = (list) => {
    setSeenTips(list);
    storage.set(tipsKey, JSON.stringify(list), false).catch(() => {});
  };

  // Shows a tip once ever; returns whether it was shown. The demo only shows its own subset.
  const showTip = (key) => {
    if (demo && !DEMO_TIPS.includes(key)) return false;
    if (!seenTips || seenTips.includes(key)) return false;
    setActiveTip(key);
    markTipsSeen([...seenTips, key]);
    return true;
  };

  // The first time someone reaches the price step, they pick their currency before anything else.
  // Only for people who haven't logged anything yet, and never in the demo. It's recorded with the tips.
  const [currencyPromptOpen, setCurrencyPromptOpen] = useState(false);
  const needsCurrencyPrompt = () => !demo && seenTips && !seenTips.includes('currencyPrompt') && entries.length === 0;
  const [showUserCurrencyPicker, setShowUserCurrencyPicker] = useState(false); // from Settings
  // The user's currency: new ledgers start with it. Choosing it in Settings also means they won't be asked later.
  const saveUserCurrency = (code) => {
    setUserCurrency(code);
    storage.set('ledgerly-user-currency', code, false).catch(() => {});
    if (seenTips && !seenTips.includes('currencyPrompt')) markTipsSeen([...seenTips, 'currencyPrompt']);
  };
  const closeCurrencyPrompt = (code) => {
    if (code) {
      saveUserCurrency(code);
      setDefaultCurrency(code); // and this ledger's default
      setEntryCurrency(code);
    }
    setCurrencyPromptOpen(false);
    showTip('price');
  };

  useEffect(() => {
    if (!loaded) return;
    // Leaving a screen closes its tip.
    setActiveTip((prev) => (prev && TIP_SCREEN[prev] === screen ? prev : null));
    if (showWalkthrough) return; // wait until the walkthrough is closed
    if (screen === 1) showTip('firstItem');
    else if (screen === 2) {
      if (needsCurrencyPrompt()) {
        markTipsSeen([...seenTips, 'currencyPrompt']);
        setCurrencyPromptOpen(true); // the price tip follows once a currency is chosen
      } else showTip('price');
    } else if (screen === 3) showTip('quantity');
    else if (screen === 4 && entries.length > 0) showTip('ledger');
    else if (screen === 5) showTip('totals');
  }, [screen, loaded, showWalkthrough]);

  useEffect(() => {
    if (!loaded) return;
    // Opening settings hides any screen tip (it would sit on top); closing it hides the settings tip.
    setActiveTip(null);
    if (showSettings) showTip('settings');
  }, [showSettings]);

  useEffect(() => {
    if (!loaded) return;
    storage.set('ledgerly-loggers', JSON.stringify(loggers), false).catch(() => {});
  }, [loggers, loaded]);

  useEffect(() => {
    if (!loaded) return;
    storage.set('ledgerly-active-logger', activeLoggerId, false).catch(() => {});
  }, [activeLoggerId, loaded]);

  useEffect(() => {
    if (!loaded || isSwitchingLogger) return;
    storage.set(`ledgerly-items-${activeLoggerId}`, JSON.stringify(items), false).catch(() => {});
  }, [items, loaded, activeLoggerId, isSwitchingLogger]);

  useEffect(() => {
    if (!loaded || isSwitchingLogger) return;
    storage.set(`ledgerly-entries-${activeLoggerId}`, JSON.stringify(entries), false).catch(() => {});
  }, [entries, loaded, activeLoggerId, isSwitchingLogger]);

  useEffect(() => {
    if (!loaded || isSwitchingLogger) return;
    storage.set(`ledgerly-currency-${activeLoggerId}`, defaultCurrency, false).catch(() => {});
  }, [defaultCurrency, loaded, activeLoggerId, isSwitchingLogger]);

  // Goes to Step 1 of the other ledger, or with stayOnLedger, to its entries.
  const switchLogger = async (id, fallbackCurrency = userCurrency || 'NGN', stayOnLedger = false) => {
    if (id === activeLoggerId) {
      setShowLoggerSwitcher(false);
      return;
    }
    setIsSwitchingLogger(true); // suppress the save effects below until the new logger's data has fully landed
    setActiveLoggerId(id);
    if (stayOnLedger) {
      // Start at the top of the new list, with no search left over from the last one.
      setSearchOpen(false);
      setSearchQuery('');
      setVoidedOnly(false);
      setRowLimit(60);
      if (logScrollRef.current) logScrollRef.current.scrollTop = 0;
    } else setScreen(1);
    setQuery1('');
    setSelectedItem(null);
    setPrice('');
    setQuantity('1');
    setQtyIsDefault(true);
    await loadLoggerData(id, fallbackCurrency);
    setIsSwitchingLogger(false);
    setShowLoggerSwitcher(false);
  };

  const createLogger = async () => {
    const name = newLoggerName.trim();
    if (!name) return;
    const clash = ledgerWithName(loggers, name);
    if (clash) {
      setNewLoggerError(nameClashMessage(clash));
      return;
    }
    const id = 'logger-' + Date.now();
    // New ledgers start with the user's currency, or the open ledger's for people who never chose one.
    const seedCurrency = userCurrency || defaultCurrency;
    setLoggers((prev) => [...prev, { id, name }]);
    setNewLoggerName('');
    await switchLogger(id, seedCurrency);
  };

  // The first ledger gets the user's name and type for it, and its currency becomes their default.
  const finishSetup = (name, code, type) => {
    setLoggers((prev) => prev.map((l) => (l.id === activeLoggerId ? { ...l, name, type } : l)));
    saveUserCurrency(code); // also means the price step won't ask for a currency
    setDefaultCurrency(code);
    setEntryCurrency(code);
    setSetupPending(false);
    storage.set('ledgerly-setup', 'done', false).catch(() => {});
  };

  // ---- Walkthrough ----
  const dismissWalkthrough = () => {
    setShowWalkthrough(false);
    setWalkthroughStep(0);
    storage.set('ledgerly-seen-walkthrough', 'true', false).catch(() => {});
  };

  const replayWalkthrough = () => {
    // Settings stays open underneath (the walkthrough covers it), so closing the walkthrough returns there.
    setWalkthroughStep(0);
    setShowWalkthrough(true);
  };

  // ---- Ledger type / archive (Settings) and rename (the ledger switcher) ----
  const setLedgerType = (id, type) => setLoggers((prev) => prev.map((l) => (l.id === id ? { ...l, type } : l)));

  const startRenameLedger = (l) => {
    setEditingLoggerId(l.id);
    setLoggerNameDraft(l.name);
    setRenameError('');
  };

  const saveRenameLedger = () => {
    const name = loggerNameDraft.trim();
    if (!name || !editingLoggerId) {
      setEditingLoggerId(null);
      return;
    }
    const clash = ledgerWithName(loggers, name, editingLoggerId); // renaming to its own name is fine
    if (clash) {
      setRenameError(nameClashMessage(clash));
      return;
    }
    setLoggers((prev) => prev.map((l) => (l.id === editingLoggerId ? { ...l, name } : l)));
    setEditingLoggerId(null);
  };

  const deleteLedgerKeys = async (id) => {
    try {
      await storage.delete(`ledgerly-items-${id}`, false);
    } catch (e) {}
    try {
      await storage.delete(`ledgerly-entries-${id}`, false);
    } catch (e) {}
    try {
      await storage.delete(`ledgerly-currency-${id}`, false);
    } catch (e) {}
  };

  // Archiving only hides a ledger: its items and entries stay in storage. One ledger always stays active.
  const archiveLedger = async (id) => {
    const next = activeLoggers.find((l) => l.id !== id);
    if (!next) return;
    setLoggers((prev) => prev.map((l) => (l.id === id ? { ...l, archived: true } : l)));
    if (id === activeLoggerId) await switchLogger(next.id, undefined, screen === 4);
  };

  const unarchiveLedger = (id) => setLoggers((prev) => prev.map((l) => (l.id === id ? { ...l, archived: false } : l)));

  // ---- Delete account (wipes everything in it) ----
  const confirmDeleteAccount = async () => {
    for (const l of loggers) {
      await deleteLedgerKeys(l.id);
    }
    const keysToClear = [
      'ledgerly-loggers',
      'ledgerly-active-logger',
      'ledgerly-seen-walkthrough',
      'ledgerly-user-currency',
    ];
    for (const key of keysToClear) {
      try {
        await storage.delete(key, false);
      } catch (e) {}
    }

    const freshId = 'default';
    setLoggers([{ id: freshId, name: 'Ledger 1' }]);
    setActiveLoggerId(freshId);
    setItems([]);
    setEntries([]);
    setDefaultCurrency('NGN');
    setEntryCurrency('NGN');
    setUserCurrency(null);
    setShowDeleteAccount(false);
    setShowSettings(false);
    setScreen(4);
    setQuery1('');
    setSelectedItem(null);
    setPrice('');
    setQuantity('1');
    setQtyIsDefault(true);
    setActiveTip(null);
    markTipsSeen([]); // a fresh start gets the tips again
    accountApi.deleteActive(); // forget the account too; the app reloads signed out
  };

  // ---- Download one ledger as a CSV spreadsheet, for analysis in a spreadsheet app or an AI assistant ----
  const csvCell = (value) => {
    const text = String(value ?? '');
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  // One spreadsheet row per entry, oldest first (the usual order for analysis).
  const ledgerCsvRows = async (ledger) => {
    // The open ledger's entries are already in memory; any other ledger's are read from storage.
    let ledgerEntries = ledger.id === activeLoggerId ? entries : [];
    let ledgerCurrency = ledger.id === activeLoggerId ? defaultCurrency : 'NGN';
    if (ledger.id !== activeLoggerId) {
      try {
        const r = await storage.get(`ledgerly-entries-${ledger.id}`, false);
        if (r && r.value) ledgerEntries = JSON.parse(r.value);
      } catch (e) {}
      try {
        const r = await storage.get(`ledgerly-currency-${ledger.id}`, false);
        if (r && r.value) ledgerCurrency = r.value;
      } catch (e) {}
    }

    const pad = (n) => String(n).padStart(2, '0');
    return [...ledgerEntries]
      .sort((a, b) => byNewest(b, a))
      .map((e) => {
        const d = new Date(entryTime(e));
        const qty = parseFloat(e.quantity) || 0;
        const total = parseFloat(e.price) || 0;
        return [
          ledger.name,
          ledgerTypeLabel(ledger),
          `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
          `${pad(d.getHours())}:${pad(d.getMinutes())}`,
          e.name,
          qty,
          qty ? Math.round((total / qty) * 100) / 100 : '',
          total,
          e.currency || ledgerCurrency,
          e.voided ? 'Yes' : 'No',
          e.voided ? e.voidReason || '' : '',
        ];
      });
  };

  // Several ledgers go into one file (with a Ledger column), since browsers often block a burst of separate downloads.
  const downloadLedgersCsv = async (ledgers) => {
    if (!ledgers.length) return;
    const header = ['Ledger', 'Type', 'Date', 'Time', 'Item', 'Quantity', 'Unit price', 'Total price', 'Currency', 'Void', 'Void reason'];
    const rows = [];
    for (const ledger of ledgers) rows.push(...(await ledgerCsvRows(ledger)));
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');

    // The byte-order mark makes Excel read the file as UTF-8, so non-English item names survive.
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const fileBase =
      ledgers.length === 1 ? ledgers[0].name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'ledger' : 'ledgers';
    link.href = url;
    link.download = `${fileBase}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setShowLedgerDownload(false);
  };

  const resetFlow = () => {
    setScreen(1);
    setQuery1('');
    setSelectedItem(null);
    setPrice('');
    setQuantity('1');
    setQtyIsDefault(true);
    setEntryCurrency(defaultCurrency);
  };

  const confirmCancelEntry = () => {
    setQuery1('');
    setSelectedItem(null);
    setPrice('');
    setQuantity('1');
    setQtyIsDefault(true);
    setEntryCurrency(defaultCurrency);
    setShowCancelConfirm(false);
    setScreen(4);
  };

  // ---- Screen 1: item select ----
  const filteredItems = items.filter((i) => i.toLowerCase().includes(query1.trim().toLowerCase()));
  const exactMatch = items.some((i) => i.toLowerCase() === query1.trim().toLowerCase());
  const showAddChip = query1.trim().length > 0 && !exactMatch;

  const chooseItem = (name) => {
    setSelectedItem(name);
  };

  const deleteItem = (name) => {
    setItems((prev) => prev.filter((i) => i !== name));
    setSelectedItem((prev) => (prev === name ? null : prev));
    setItemPendingDelete(null);
  };

  const addNewItem = () => {
    const raw = query1.trim();
    if (!raw) return;
    const name = raw.charAt(0).toUpperCase() + raw.slice(1);
    setItems((prev) => [name, ...prev]);
    setSelectedItem(name);
    setQuery1('');
  };

  const showDemoNotice = () => {
    setSelectedItem(null);
    setQuery1('');
    setScreen(4);
    demoToast.show(DEMO_NOTICE);
  };

  // The standalone "can't add entries" toast is cancelled outright (not just hidden) when the ledger tip is
  // already showing that message, or when the person leaves the ledger. Otherwise it would pop up later,
  // e.g. right after the ledger tip is dismissed, or on the Totals screen.
  useEffect(() => {
    if (!demoToast.message) return;
    if (activeTip === 'ledger' || screen !== 4) demoToast.clear();
  }, [demoToast.message, activeTip, screen]);

  const confirmScreen1 = () => {
    if (!selectedItem) return;
    if (demo) {
      showDemoNotice();
      return;
    }
    setScreen(2);
  };

  // ---- Screen 3: quantity keypad (submits the entry) ----
  const pressQtyKey = (k) => {
    if (k === 'back') {
      setQuantity((q) => q.slice(0, -1));
      setQtyIsDefault(false);
      return;
    }
    if (k === '.') {
      setQuantity((q) => {
        if (qtyIsDefault) return '0.';
        return q.includes('.') ? q : q === '' ? '0.' : q + '.';
      });
      setQtyIsDefault(false);
      return;
    }
    setQuantity((q) => {
      if (qtyIsDefault) return k; // replace the prefilled default of 1 on the very first press only
      if (q.length > 11) return q;
      return q + k;
    });
    setQtyIsDefault(false);
  };

  const qtyValid = quantity !== '' && parseFloat(quantity) > 0;

  const adjustQuantity = (delta) => {
    setQuantity((q) => {
      const current = parseFloat(q) || 0;
      const next = Math.max(0, Math.round((current + delta) * 100) / 100);
      return String(next);
    });
    setQtyIsDefault(false);
  };

  const confirmScreenQty = () => {
    if (!qtyValid) return;
    const entry = {
      id: Date.now(),
      name: selectedItem,
      quantity: parseFloat(quantity),
      price: parseFloat(price),
      currency: entryCurrency,
    };
    setEntries((prev) => [entry, ...prev]);
    setLastEntryId(entry.id);
    setEntryCurrency(defaultCurrency);
    setScreen(4);
  };

  // ---- Screen 2: total price keypad ----
  const pressKey = (k) => {
    if (k === 'back') {
      setPrice((p) => p.slice(0, -1));
      return;
    }
    if (k === '.') {
      setPrice((p) => (p.includes('.') ? p : (p === '' ? '0.' : p + '.')));
      return;
    }
    setPrice((p) => {
      if (p.length > 11) return p;
      if (p === '0') return k;
      return p + k;
    });
  };

  const priceValid = price !== '' && price !== '.' && parseFloat(price) > 0;

  const confirmScreenPrice = () => {
    if (!priceValid) return;
    setScreen(3);
  };

  const openFeedback = () => {
    setFeedbackSent(false);
    setShowFeedback(true);
  };
  const closeFeedback = () => setShowFeedback(false);

  const sendFeedback = () => {
    const text = feedbackText.trim();
    if (!text) return;
    // Feedback isn't sent anywhere yet. Post `text` to a form service (e.g. Formspree) here,
    // and show "couldn't send" in the box if that fails.
    setFeedbackText('');
    setFeedbackSent(true);
  };

  const searchTerm = searchQuery.trim().toLowerCase();
  const isSearching = searchOpen && searchTerm !== '';
  const showVoidedOnly = searchOpen && voidedOnly;
  const visibleEntries = useMemo(
    () =>
      isSearching || showVoidedOnly
        ? entries.filter(
            (e) =>
              (!showVoidedOnly || e.voided) &&
              (!isSearching || e.name.toLowerCase().includes(searchTerm) || (e.voided && (e.voidReason || '').toLowerCase().includes(searchTerm)))
          )
        : entries,
    [entries, isSearching, showVoidedOnly, searchTerm]
  );

  // Rows for the ledger list, with each row's day key and whether it starts a new day.
  const entryRows = useMemo(
    () =>
      visibleEntries.map((e, i) => {
        const dayKey = new Date(entryTime(e)).toDateString();
        const prevDayKey = i > 0 ? new Date(entryTime(visibleEntries[i - 1])).toDateString() : null;
        return { e, dayKey, showDay: dayKey !== prevDayKey };
      }),
    [visibleEntries]
  );

  // Sum of matching (non-voided) entries, per currency, default currency first.
  const searchSums = useMemo(() => {
    const sums = {};
    visibleEntries.forEach((e) => {
      if (e.voided) return;
      const cur = e.currency || defaultCurrency;
      sums[cur] = (sums[cur] || 0) + (parseFloat(e.price) || 0);
    });
    return Object.entries(sums).sort(([a], [b]) => (a === defaultCurrency ? -1 : b === defaultCurrency ? 1 : 0));
  }, [visibleEntries, defaultCurrency]);

  useEffect(() => {
    setRowLimit(60);
  }, [searchTerm, showVoidedOnly]);

  const loadMoreOnScroll = (ev, total, setLimit, step) => {
    const t = ev.currentTarget;
    if (t.scrollHeight - t.scrollTop - t.clientHeight < 400) setLimit((l) => (l < total ? l + step : l));
  };

  // The title of Step 1 and the ledger: the open ledger's name, which opens the ledger switcher.
  const ledgerName = loggers.find((l) => l.id === activeLoggerId)?.name || 'Ledger 1';
  const ledgerTitle = (
    <button
      onClick={() => setShowLoggerSwitcher(true)}
      aria-label={`Ledger: ${ledgerName}. Switch, create or rename ledgers`}
      className="flex items-center gap-1 px-2 py-1 -my-1"
      style={{ maxWidth: 'min(200px, calc(100vw - 120px))' }}
    >
      <span className="truncate">{ledgerName}</span>
      <ChevronDown size={16} color="#01A99D" strokeWidth={2.5} className="shrink-0" />
    </button>
  );

  // Closing search also unticks 'Voided only', so the list is never filtered without the search box showing.
  const toggleSearch = () => {
    setSearchOpen((o) => !o);
    setSearchQuery('');
    setVoidedOnly(false);
  };

  const restoreTarget = entries.find((e) => e.id === restoreEntryId) || null;

  // Active entries are voided from the box that double-tapping opens; this one only restores voided ones. Entries can't be deleted.
  const restoreEntry = () => {
    // The reason is kept (but not shown), so voiding it again starts from it.
    setEntries((prev) => prev.map((e) => (e.id === restoreEntryId ? { ...e, voided: false } : e)));
    setRestoreEntryId(null);
  };

  // Double-tap: voided entries go straight to the Restore box, others to the box with Edit and Void.
  // Reads entries through a ref so the callback stays the same and the memoised rows don't all re-render.
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const openEntry = useCallback((id) => {
    const entry = entriesRef.current.find((e) => e.id === id);
    if (entry && entry.voided) setRestoreEntryId(id);
    else setActionEntryId(id);
  }, []);

  const actionTarget = entries.find((e) => e.id === actionEntryId) || null;
  const editTarget = entries.find((e) => e.id === editEntryId) || null;

  // An empty reason isn't stored.
  const withVoidReason = (e, reason) => {
    const { voidReason, ...rest } = e;
    return reason ? { ...rest, voidReason: reason } : rest;
  };
  const saveVoidReason = (reason) => setEntries((prev) => prev.map((e) => (e.id === restoreEntryId ? withVoidReason(e, reason) : e)));

  const voidEntry = (reason) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === actionEntryId ? { ...withVoidReason(e, reason), voided: true } : e))
    );
    setActionEntryId(null);
  };

  // Saving overwrites the entry. A new date keeps the original's time of day (never later than now),
  // and the entry moves to its place in the list. A new name isn't added to Step 1's items.
  const saveEntryEdit = ({ name, quantity, price, currency, date }) => {
    const original = editTarget;
    if (!original) return;
    const was = new Date(entryTime(original));
    let at = entryTime(original);
    if (date !== toDateInput(was)) {
      const [y, m, d] = date.split('-').map(Number);
      at = Math.min(new Date(y, m - 1, d, was.getHours(), was.getMinutes(), was.getSeconds()).getTime(), Date.now());
    }
    setEntries((prev) => prev.map((e) => (e.id === original.id ? { ...e, at, name, quantity, price, currency } : e)).sort(byNewest));
    setEditEntryId(null);
  };

  const dailyTotals = useMemo(() => {
    const map = new Map();
    entries.forEach((e) => {
      if (e.voided) return; // voided entries don't count toward any totals
      const d = new Date(entryTime(e));
      const key = d.toDateString();
      const cur = e.currency || defaultCurrency;
      const amount = parseFloat(e.price) || 0;
      if (!map.has(key)) {
        map.set(key, { key, date: d, total: 0, count: 0, otherCurrencies: {} });
      }
      const bucket = map.get(key);
      bucket.count += 1; // every entry that day, regardless of currency
      if (cur === defaultCurrency) {
        bucket.total += amount;
      } else {
        if (!bucket.otherCurrencies[cur]) bucket.otherCurrencies[cur] = { total: 0, count: 0 };
        bucket.otherCurrencies[cur].total += amount;
        bucket.otherCurrencies[cur].count += 1;
      }
    });
    return Array.from(map.values()).sort((a, b) => b.date - a.date);
  }, [entries, defaultCurrency]);

  const availableMonths = useMemo(() => new Set(dailyTotals.map((d) => monthKeyOf(d.date))), [dailyTotals]);
  const monthlyTotals = useMemo(() => rollupOf(dailyTotals, (d) => monthKeyOf(d)), [dailyTotals]);
  const yearlyTotals = useMemo(() => rollupOf(dailyTotals, (d) => String(d.getFullYear())), [dailyTotals]);

  const backToTop = () => {
    const listRef = screen === 4 ? logScrollRef : totalsScrollRef;
    const list = listRef.current;
    if (list && list.scrollTo) list.scrollTo({ top: 0, behavior: 'smooth' });
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' });
    const dialog = list && list.closest ? list.closest('[role="dialog"]') : null;
    if (dialog && dialog.scrollTo) dialog.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (screen !== 4 || !scrollToDay) return;
    const idx = entryRows.findIndex((r) => r.dayKey === scrollToDay);
    if (idx >= rowLimit) {
      setRowLimit(idx + 40); // make sure the target row exists before scrolling to it
      return;
    }
    if (dayRefs.current[scrollToDay]) {
      dayRefs.current[scrollToDay].scrollIntoView({ behavior: 'smooth', block: 'start' });
      setScrollToDay(null);
    }
  }, [screen, scrollToDay, entries, rowLimit, entryRows]);

  useEffect(() => {
    if (screen !== 5 || !scrollToMonth) return;
    if (totalsView === 'daily') {
      const idx = dailyTotals.findIndex((d) => monthKeyOf(d.date) === scrollToMonth);
      if (idx >= dailyLimit) {
        setDailyLimit(idx + 30);
        return;
      }
    }
    if (monthRefs.current[scrollToMonth]) {
      monthRefs.current[scrollToMonth].scrollIntoView({ behavior: 'smooth', block: 'start' });
      setScrollToMonth(null);
    }
  }, [screen, scrollToMonth, entries, totalsView, dailyLimit, dailyTotals]);

  const dayLabel = dayLabelOf;

  return (
    <div
      className="w-full flex justify-center"
      style={{ background: '#0A0C0B', minHeight: '100dvh', fontFamily: 'Manrope' }}
    >
      <div
        className="w-full max-w-sm flex flex-col"
        // Ledger and Totals screens are locked to the viewport so their lists scroll inside the dashed box.
        // The safe-area padding keeps content clear of the notch and home bar when opened from the home screen
        // (it's zero in a normal browser tab).
        style={{
          background: '#0F1210',
          minHeight: '100dvh',
          height: screen >= 4 ? '100dvh' : undefined,
          position: 'relative',
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <PerfEdge />

        {/* SCREEN 1 */}
        {screen === 1 && (
          <div className="flex-1 flex flex-col px-5 pb-32">
            <TopBar
              title={ledgerTitle}
              step={1}
              left={
                <button
                  onClick={openSettings}
                  aria-label="Settings"
                  className="w-8 h-8 flex items-center justify-center rounded-full"
                  style={{ background: 'rgba(245,243,238,0.06)' }}
                >
                  <Settings size={16} color="#F5F3EE" />
                </button>
              }
              right={
                <button
                  onClick={confirmCancelEntry}
                  aria-label="Go to the ledger"
                  className="w-8 h-8 flex items-center justify-center rounded-full"
                  style={{ background: 'rgba(245,243,238,0.06)' }}
                >
                  <NotebookText size={16} color="#F5F3EE" />
                </button>
              }
            />

            <div
              className="flex items-center gap-2 rounded-2xl px-4 py-3"
              style={{ background: 'rgba(245,243,238,0.05)', border: '1px solid rgba(245,243,238,0.08)', marginTop: 8, marginBottom: 16 }}
            >
              <Search size={16} color="#F5F3EE" />
              <input
                ref={itemSearchRef}
                value={query1}
                onChange={(e) => setQuery1(e.target.value)}
                onKeyDown={(e) => {
                  // Enter adds the typed item, or selects it if it already exists.
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  const q = query1.trim().toLowerCase();
                  if (!q) return;
                  const match = items.find((i) => i.toLowerCase() === q);
                  if (match) chooseItem(match);
                  else addNewItem();
                }}
                enterKeyHint="done"
                placeholder="Type here to add/search an item"
                className="item-search flex-1 bg-transparent outline-none text-sm"
                style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Same height as the item chips. Items are added by typing in the search box, so this just goes there. */}
              <button
                onClick={() => itemSearchRef.current?.focus()}
                aria-label="Add an item"
                className="flex items-center justify-center rounded-full shrink-0"
                style={{ width: 42, height: 42, background: '#01A99D' }}
              >
                <Plus size={18} color="#0F1210" strokeWidth={2.5} />
              </button>
              {showAddChip && (
                <button
                  onClick={addNewItem}
                  className="px-4 py-2.5 rounded-full text-sm font-medium border"
                  style={{ borderColor: '#01A99D', color: '#01A99D', fontFamily: 'Manrope' }}
                >
                  Add "{query1.trim()}"
                </button>
              )}
              {filteredItems.map((name) => (
                <Chip
                  key={name}
                  label={name}
                  active={selectedItem === name}
                  onClick={() => chooseItem(name)}
                  onDoubleClick={() => setItemPendingDelete(name)}
                />
              ))}
              {filteredItems.length === 0 && !showAddChip && (
                <p className="text-sm" style={{ color: '#7C8883' }}>
                  No items yet
                </p>
              )}
            </div>
          </div>
        )}

        {/* SCREEN 3: quantity */}
        {screen === 3 && (
          <div className="flex-1 flex flex-col px-5 pb-28">
            <TopBar
              title={selectedItem}
              step={3}
              onBack={() => setScreen(2)}
              right={
                <button
                  onClick={() => setShowCancelConfirm(true)}
                  aria-label="Cancel entry"
                  className="w-8 h-8 flex items-center justify-center rounded-full"
                  style={{ background: 'rgba(245,243,238,0.06)' }}
                >
                  <NotebookText size={16} color="#F5F3EE" />
                </button>
              }
            />

            <div className="flex-1 flex flex-col items-center justify-center mb-6" style={{ containerType: 'inline-size' }}>
              <span className="text-xs uppercase tracking-[0.2em]" style={{ color: '#7C8883' }}>
                Quantity
              </span>
              <div
                className="mono-num mt-2 font-bold flex items-baseline gap-1"
                style={{ color: '#01A99D', minHeight: '3.5rem', fontSize: fitFontSize(quantity.length) }}
              >
                <span>{quantity}</span>
                <span className="inline-block w-0.5 ml-0.5 animate-pulse" style={{ height: '0.75em', background: '#01A99D' }} />
              </div>
              <div className="mt-4 h-7" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-4 gap-2.5 mb-2">
              <KeyBtn label="7" onPress={() => pressQtyKey('7')} />
              <KeyBtn label="8" onPress={() => pressQtyKey('8')} />
              <KeyBtn label="9" onPress={() => pressQtyKey('9')} />
              <KeyBtn icon onPress={() => pressQtyKey('back')} muted>
                <Delete size={18} />
              </KeyBtn>

              <KeyBtn label="4" onPress={() => pressQtyKey('4')} />
              <KeyBtn label="5" onPress={() => pressQtyKey('5')} />
              <KeyBtn label="6" onPress={() => pressQtyKey('6')} />
              <KeyBtn label="00" onPress={() => pressQtyKey('00')} muted small />

              <KeyBtn label="1" onPress={() => pressQtyKey('1')} />
              <KeyBtn label="2" onPress={() => pressQtyKey('2')} />
              <KeyBtn label="3" onPress={() => pressQtyKey('3')} />
              <KeyBtn label="000" onPress={() => pressQtyKey('000')} muted small />

              <KeyBtn label="." onPress={() => pressQtyKey('.')} />
              <div className="col-span-3">
                <KeyBtn label="0" onPress={() => pressQtyKey('0')} full />
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 2: total price */}
        {screen === 2 && (
          <div className="flex-1 flex flex-col px-5 pb-28">
            <TopBar
              title={selectedItem}
              step={2}
              onBack={() => setScreen(1)}
              right={
                <button
                  onClick={() => setShowCancelConfirm(true)}
                  aria-label="Cancel entry"
                  className="w-8 h-8 flex items-center justify-center rounded-full"
                  style={{ background: 'rgba(245,243,238,0.06)' }}
                >
                  <NotebookText size={16} color="#F5F3EE" />
                </button>
              }
            />

            <div className="flex-1 flex flex-col items-center justify-center mb-6" style={{ containerType: 'inline-size' }}>
              <span className="text-xs uppercase tracking-[0.2em]" style={{ color: '#7C8883' }}>
                Total price
              </span>
              <div
                ref={cursorRef}
                className="mono-num mt-2 font-bold flex items-baseline gap-1"
                style={{
                  color: '#01A99D',
                  minHeight: '3.5rem',
                  // The symbol is drawn at two thirds of the number's size.
                  fontSize: fitFontSize(price.length + (currencyOf(entryCurrency).symbol.length * 2) / 3),
                }}
              >
                <span className="cur-sym" style={{ fontSize: '0.667em' }}>{currencyOf(entryCurrency).symbol}</span>
                <span>{price}</span>
                <span className="inline-block w-0.5 ml-0.5 animate-pulse" style={{ height: '0.75em', background: '#01A99D' }} />
              </div>

              {/* The "set as default" link hangs below this button out of flow, so it never shifts the layout. */}
              <div className="mt-4 relative">
                <button
                  onClick={() => setShowCurrencyPicker(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium"
                  style={{ fontFamily: 'Manrope', background: 'rgba(245,243,238,0.05)', color: '#7C8883', border: '1px solid rgba(245,243,238,0.1)' }}
                >
                  {currencyOf(entryCurrency).symbol} - change currency
                </button>
                {entryCurrency !== defaultCurrency && (
                  <button
                    onClick={() => setDefaultCurrency(entryCurrency)}
                    className="absolute left-1/2 -translate-x-1/2 top-full mt-2 whitespace-nowrap text-[11px] underline underline-offset-2"
                    style={{ fontFamily: 'Manrope', color: '#7C8883' }}
                  >
                    Set {currencyOf(entryCurrency).symbol} as this ledger's default currency
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2.5 mb-2">
              <KeyBtn label="7" onPress={() => pressKey('7')} />
              <KeyBtn label="8" onPress={() => pressKey('8')} />
              <KeyBtn label="9" onPress={() => pressKey('9')} />
              <KeyBtn icon onPress={() => pressKey('back')} muted>
                <Delete size={18} />
              </KeyBtn>

              <KeyBtn label="4" onPress={() => pressKey('4')} />
              <KeyBtn label="5" onPress={() => pressKey('5')} />
              <KeyBtn label="6" onPress={() => pressKey('6')} />
              <KeyBtn label="00" onPress={() => pressKey('00')} muted small />

              <KeyBtn label="1" onPress={() => pressKey('1')} />
              <KeyBtn label="2" onPress={() => pressKey('2')} />
              <KeyBtn label="3" onPress={() => pressKey('3')} />
              <KeyBtn label="000" onPress={() => pressKey('000')} muted small />

              <KeyBtn label="." onPress={() => pressKey('.')} />
              <div className="col-span-3">
                <KeyBtn label="0" onPress={() => pressKey('0')} full />
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 4 */}
        {screen === 4 && (
          <div className="flex-1 min-h-0 flex flex-col px-5 pb-8">
            <TopBar
              title={ledgerTitle}
              stepLabel="Ledger"
              left={
                <button
                  onClick={openSettings}
                  aria-label="Settings"
                  className="w-8 h-8 flex items-center justify-center rounded-full"
                  style={{ background: 'rgba(245,243,238,0.06)' }}
                >
                  <Settings size={16} color="#F5F3EE" />
                </button>
              }
              right={
                <button
                  onClick={toggleSearch}
                  aria-label={searchOpen ? 'Close search' : 'Search entries'}
                  className="w-8 h-8 flex items-center justify-center rounded-full"
                  style={{ background: searchOpen ? 'rgba(1,169,157,0.18)' : 'rgba(245,243,238,0.06)' }}
                >
                  {searchOpen ? <X size={16} color="#01A99D" /> : <Search size={16} color="#F5F3EE" />}
                </button>
              }
            />

            {searchOpen && (
              <div className="mt-2 mb-3">
                <div
                  className="flex items-center gap-2 rounded-2xl px-4 py-3"
                  style={{ background: 'rgba(245,243,238,0.05)', border: '1px solid rgba(245,243,238,0.08)' }}
                >
                  <Search size={16} color="#F5F3EE" />
                  <input
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search entries"
                    className="item-search flex-1 bg-transparent outline-none text-sm"
                    style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}
                  />
                </div>
                {/* Match count on the left, the 'Voided only' checkbox at the end of the line. */}
                <div className="flex items-center gap-2.5 mt-2">
                  {(isSearching || showVoidedOnly) && (
                    <p className="flex-1 min-w-0 text-xs flex flex-wrap gap-x-1.5" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
                      <span>
                        {visibleEntries.length} {visibleEntries.length === 1 ? 'match' : 'matches'}
                      </span>
                      {searchSums.map(([code, total]) => (
                        <span key={code} className="mono-num" style={{ color: '#01A99D' }}>
                          {money(currencyOf(code).symbol, fmt(total))}
                        </span>
                      ))}
                    </p>
                  )}
                  <button
                    onClick={() => {
                      setVoidedOnly((on) => !on);
                      if (logScrollRef.current) logScrollRef.current.scrollTop = 0;
                    }}
                    role="checkbox"
                    aria-checked={voidedOnly}
                    className="ml-auto flex items-center gap-1.5 text-xs font-medium py-1 pl-1 shrink-0"
                    style={{ color: voidedOnly ? '#F5F3EE' : '#7C8883', fontFamily: 'Manrope' }}
                  >
                    {/* The same box as the Download ledgers checkboxes. */}
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                      style={{ background: voidedOnly ? '#01A99D' : 'transparent', border: `1.5px solid ${voidedOnly ? '#01A99D' : 'rgba(245,243,238,0.25)'}` }}
                    >
                      {voidedOnly && <Check size={11} color="#0F1210" strokeWidth={3.5} />}
                    </span>
                    Voided only
                  </button>
                </div>
              </div>
            )}

            <div className={`${searchOpen ? '' : 'mt-2 '}mb-5 flex gap-2.5`}>
              <button
                onClick={() => setScreen(5)}
                className="flex-1 py-3 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 border"
                style={{ borderColor: 'rgba(245,243,238,0.15)', color: '#F5F3EE', fontFamily: 'Manrope' }}
              >
                <Calendar size={16} /> View Totals
              </button>
              <button
                onClick={resetFlow}
                className="flex-1 py-3 rounded-2xl text-sm font-semibold flex items-center justify-center gap-1"
                style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' }}
              >
                Add Entry <ChevronRight size={16} />
              </button>
            </div>

            <div
              className="flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden"
              style={{ background: 'rgba(245,243,238,0.03)', border: '1px dashed rgba(245,243,238,0.15)' }}
            >
              <div className="px-4 py-3 flex text-[11px] uppercase tracking-[0.15em]" style={{ color: '#7C8883', borderBottom: '1px dashed rgba(245,243,238,0.1)' }}>
                <span className="flex-1">Item</span>
                <span className="w-16 text-center">Qty</span>
                <span className="w-24 text-right">Price</span>
              </div>

              {loaded && entries.length === 0 && (
                <p className="px-4 py-8 text-sm text-center" style={{ color: '#7C8883' }}>
                  No entries yet
                </p>
              )}

              {entries.length > 0 && visibleEntries.length === 0 && (
                <p className="px-4 py-8 text-sm text-center" style={{ color: '#7C8883' }}>
                  {showVoidedOnly && !isSearching ? 'No voided entries' : 'No entries match.'}
                </p>
              )}

              <div
                ref={logScrollRef}
                className="flex-1 min-h-0 overflow-y-auto"
                onScroll={(ev) => loadMoreOnScroll(ev, entryRows.length, setRowLimit, 60)}
              >
                {entryRows.slice(0, rowLimit).map((r) => (
                  <EntryRow
                    key={r.e.id}
                    e={r.e}
                    dayKey={r.dayKey}
                    showDay={r.showDay}
                    defaultCurrency={defaultCurrency}
                    dayRefs={dayRefs}
                    onOpenActions={openEntry}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 5 */}
        {screen === 5 && (
          <div className="flex-1 min-h-0 flex flex-col px-5 pb-8">
            <TopBar
              title={totalsView === 'daily' ? 'Daily Totals' : 'Monthly & Yearly Totals'}
              stepLabel="Totals"
              onBack={() => setScreen(4)}
              right={
                <button
                  onClick={() => setShowMonthPicker(true)}
                  aria-label="Jump to month"
                  className="w-8 h-8 flex items-center justify-center rounded-full"
                  style={{ background: 'rgba(245,243,238,0.06)' }}
                >
                  <CalendarSearch size={16} color="#F5F3EE" />
                </button>
              }
            />

            <div className="mt-2 mb-5 flex gap-2.5">
              <button
                onClick={() => setTotalsView('daily')}
                className={`flex-1 py-3 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 ${totalsView === 'daily' ? '' : 'border'}`}
                style={totalsView === 'daily' ? { background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' } : { borderColor: 'rgba(245,243,238,0.15)', color: '#F5F3EE', fontFamily: 'Manrope' }}
              >
                <CalendarDays size={16} /> Daily
              </button>
              <button
                onClick={() => setTotalsView('summary')}
                className={`flex-1 py-3 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 ${totalsView === 'summary' ? '' : 'border'}`}
                style={totalsView === 'summary' ? { background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' } : { borderColor: 'rgba(245,243,238,0.15)', color: '#F5F3EE', fontFamily: 'Manrope' }}
              >
                <CalendarRange size={16} /> Monthly &amp; Yearly
              </button>
            </div>

            <div
              className="flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden"
              style={{ background: 'rgba(245,243,238,0.03)', border: '1px dashed rgba(245,243,238,0.15)' }}
            >
              {dailyTotals.length === 0 && (
                <p className="px-4 py-8 text-sm text-center" style={{ color: '#7C8883' }}>
                  No entries yet
                </p>
              )}

              {totalsView === 'summary' && (
                <div ref={totalsScrollRef} className="flex-1 min-h-0 overflow-y-auto">
                  {yearlyTotals.map((y) => (
                    <div key={y.key}>
                      <div className="px-4 py-2 flex items-center justify-between gap-3" style={{ background: 'rgba(1,169,157,0.08)' }}>
                        <span className="shrink-0 text-[11px] uppercase tracking-[0.15em] font-semibold" style={{ color: '#01A99D' }}>
                          {y.key}
                        </span>
                        <div className="min-w-0 flex flex-col items-end text-right">
                          <span className="mono-num text-sm font-bold" style={{ color: '#01A99D' }}>
                            {money(currencyOf(defaultCurrency).symbol, fmt(y.total))}
                          </span>
                          {Object.entries(y.otherCurrencies).map(([code, o]) => (
                            <span key={code} className="mono-num text-xs font-semibold" style={{ color: '#01A99D' }}>
                              {money(currencyOf(code).symbol, fmt(o.total))}
                            </span>
                          ))}
                        </div>
                      </div>
                      {monthlyTotals
                        .filter((m) => m.key.startsWith(y.key + '-'))
                        .map((m) => (
                          <div
                            key={m.key}
                            ref={(el) => {
                              monthRefs.current[m.key] = el;
                            }}
                            className="px-4 py-4"
                            style={{ borderBottom: '1px dashed rgba(245,243,238,0.08)' }}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="shrink-0 flex flex-col">
                                <span className="text-sm font-semibold" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
                                  {monthLabelOf(m.date)}
                                </span>
                                <button
                                  onClick={() => {
                                    const first = entries.find((en) => monthKeyOf(new Date(entryTime(en))) === m.key);
                                    if (first) setScrollToDay(new Date(entryTime(first)).toDateString());
                                    setScreen(4);
                                  }}
                                  className="text-xs text-left underline underline-offset-2"
                                  style={{ color: '#7C8883' }}
                                >
                                  {m.count} {m.count === 1 ? 'entry' : 'entries'}
                                </button>
                              </div>
                              <span
                                className={`min-w-0 text-right mono-num font-bold ${sizeFor(currencyOf(defaultCurrency).symbol + fmt(m.total), TOTAL_SIZES)}`}
                                style={{ color: '#01A99D' }}
                              >
                                {money(currencyOf(defaultCurrency).symbol, fmt(m.total))}
                              </span>
                            </div>
                            {Object.keys(m.otherCurrencies).length > 0 && (
                              <div className="flex flex-col items-end mt-1">
                                {Object.entries(m.otherCurrencies).map(([code, o]) => (
                                  <span key={code} className="max-w-full text-right mono-num text-sm font-semibold" style={{ color: '#01A99D' }}>
                                    {money(currencyOf(code).symbol, fmt(o.total))}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
              )}

              {totalsView === 'daily' && (
              <div
                ref={totalsScrollRef}
                className="flex-1 min-h-0 overflow-y-auto"
                onScroll={(ev) => loadMoreOnScroll(ev, dailyTotals.length, setDailyLimit, 45)}
              >
                {dailyTotals.slice(0, dailyLimit).map((d, i) => {
                  const monthKey = monthKeyOf(d.date);
                  const prevMonthKey = i > 0 ? monthKeyOf(dailyTotals[i - 1].date) : null;
                  const isNewMonth = monthKey !== prevMonthKey;
                  return (
                    <div key={d.key}>
                      {isNewMonth && (
                        <div
                          ref={(el) => {
                            monthRefs.current[monthKey] = el;
                          }}
                          className="px-4 py-1 text-[10px] uppercase tracking-[0.15em] font-semibold"
                          style={{ background: 'rgba(1,169,157,0.08)', color: '#01A99D' }}
                        >
                          {monthLabelOf(d.date)}
                        </div>
                      )}
                      <div
                        className="px-4 py-4"
                        style={{ borderBottom: '1px dashed rgba(245,243,238,0.08)' }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="shrink-0 flex flex-col">
                            <span className="text-sm font-semibold" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
                              {dayLabel(d.date)}
                            </span>
                            <button
                              onClick={() => {
                                setScrollToDay(d.key);
                                setScreen(4);
                              }}
                              className="text-xs text-left underline underline-offset-2"
                              style={{ color: '#7C8883' }}
                            >
                              {d.count} {d.count === 1 ? 'entry' : 'entries'}
                            </button>
                          </div>
                          <span
                            className={`min-w-0 text-right mono-num font-bold ${sizeFor(currencyOf(defaultCurrency).symbol + fmt(d.total), TOTAL_SIZES)}`}
                            style={{ color: '#01A99D' }}
                          >
                            {money(currencyOf(defaultCurrency).symbol, fmt(d.total))}
                          </span>
                        </div>

                        {Object.keys(d.otherCurrencies).length > 0 && (
                          <div className="flex flex-col items-end mt-1">
                            {Object.entries(d.otherCurrencies).map(([code, o]) => (
                              <span key={code} className="max-w-full text-right mono-num text-sm font-semibold" style={{ color: '#01A99D' }}>
                                {money(currencyOf(code).symbol, fmt(o.total))}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          </div>
        )}

        {screen === 1 && <ConfirmCircle show={!!selectedItem} onClick={confirmScreen1} label="Confirm item" raised={demo} />}
        {screen === 3 && (
          <ConfirmCircle
            show={qtyValid}
            onClick={confirmScreenQty}
            label="Confirm quantity"
            raised={demo}
            onDecrement={() => adjustQuantity(-1)}
            onIncrement={() => adjustQuantity(1)}
          />
        )}
        {screen === 2 && <ConfirmCircle show={priceValid} onClick={confirmScreenPrice} label="Confirm price" raised={demo} />}

        <CurrencyPicker
          open={showCurrencyPicker}
          value={entryCurrency}
          onCancel={() => setShowCurrencyPicker(false)}
          onSelect={(code) => {
            setEntryCurrency(code);
            setShowCurrencyPicker(false);
          }}
        />

        <CurrencyPicker
          open={currencyPromptOpen}
          value={defaultCurrency}
          title="Choose your currency"
          intro="It will be the default for this ledger and any new ledgers. If you want to change the default currency later, you can do so in Settings."
          onCancel={() => closeCurrencyPrompt(null)}
          onSelect={closeCurrencyPrompt}
        />

        <LoggerSwitcher
          open={showLoggerSwitcher}
          loggers={activeLoggers}
          activeLoggerId={activeLoggerId}
          onSelect={(id) => switchLogger(id, undefined, screen === 4) /* switching from the ledger shows the other ledger */}
          onCreate={createLogger}
          newName={newLoggerName}
          setNewName={(value) => {
            setNewLoggerName(value);
            setNewLoggerError('');
          }}
          error={newLoggerError}
          onCancel={() => {
            setShowLoggerSwitcher(false);
            setNewLoggerName(''); // closing drops a half-typed new ledger name
            setNewLoggerError('');
            setEditingLoggerId(null); // drop an unsaved rename
            setRenameError('');
          }}
          editingLoggerId={editingLoggerId}
          loggerNameDraft={loggerNameDraft}
          setLoggerNameDraft={(value) => {
            setLoggerNameDraft(value);
            setRenameError('');
          }}
          renameError={renameError}
          onStartRename={startRenameLedger}
          onSaveRename={saveRenameLedger}
        />

        <MonthYearPicker
          open={showMonthPicker}
          availableMonths={availableMonths}
          onCancel={() => setShowMonthPicker(false)}
          onSelect={(monthKey) => {
            setScrollToMonth(monthKey);
            setShowMonthPicker(false);
          }}
        />

        {showFeedback && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={closeFeedback}>
            <div className="w-full max-w-xs rounded-2xl p-5" style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' }} onClick={(ev) => ev.stopPropagation()}>
              {feedbackSent ? (
                <div className="flex flex-col items-center text-center">
                  <div className="w-11 h-11 rounded-full flex items-center justify-center mb-3" style={{ background: 'rgba(1,169,157,0.12)' }}>
                    <Check size={20} color="#01A99D" strokeWidth={3} />
                  </div>
                  <p className="text-sm font-semibold mb-4" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
                    Thank you for your feedback 🌷
                  </p>
                  <button
                    onClick={closeFeedback}
                    className="w-full py-2.5 rounded-xl text-sm font-semibold"
                    style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' }}
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-sm font-semibold mb-1" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
                    Send feedback
                  </p>
                  <p className="text-xs mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
                    Tell us what would make Ledgerly better for you. (Note: The ‘Send’ button won’t work because this is a design demo. Send a direct email to {FEEDBACK_EMAIL} instead.)
                  </p>
                  <textarea
                    value={feedbackText}
                    onChange={(ev) => setFeedbackText(ev.target.value)}
                    placeholder={`Type your feedback here then hit ‘Send’ below (Note: The ‘Send’ button won’t work because this is a design demo. Send a direct email to ${FEEDBACK_EMAIL} instead.)`}
                    className="feedback-input w-full h-32 rounded-xl px-3 py-2.5 text-sm outline-none mb-3"
                    style={{ background: 'rgba(245,243,238,0.04)', border: '1px solid rgba(245,243,238,0.1)', color: '#F5F3EE', fontFamily: 'Manrope', resize: 'none' }}
                  />
                  <div className="flex gap-2.5">
                    <button onClick={closeFeedback} className="flex-1 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' }}>
                      Cancel
                    </button>
                    <button
                      onClick={sendFeedback}
                      disabled={!feedbackText.trim()}
                      className="flex-1 py-2.5 rounded-xl text-sm font-semibold"
                      style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope', opacity: feedbackText.trim() ? 1 : 0.4 }}
                    >
                      Send
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <EntryActionsModal
          entry={actionTarget}
          defaultCurrency={defaultCurrency}
          onCancel={() => setActionEntryId(null)}
          onEdit={() => {
            setEditEntryId(actionEntryId);
            setActionEntryId(null);
          }}
          onVoid={voidEntry}
        />

        <EditEntryModal
          entry={editTarget}
          defaultCurrency={defaultCurrency}
          onCancel={() => setEditEntryId(null)}
          onBack={() => {
            setActionEntryId(editEntryId);
            setEditEntryId(null);
          }}
          onSave={saveEntryEdit}
        />

        <RestoreEntryModal entry={restoreTarget} defaultCurrency={defaultCurrency} onCancel={() => setRestoreEntryId(null)} onRestore={restoreEntry} onSaveReason={saveVoidReason} />

        <ConfirmModal
          open={!!itemPendingDelete}
          title={`Remove ‘${itemPendingDelete}’?`}
          message={`It won’t show up in your items list or search anymore. Past entries that include ‘${itemPendingDelete}’ will not be deleted.`}
          confirmLabel="Remove"
          onCancel={() => setItemPendingDelete(null)}
          onConfirm={() => deleteItem(itemPendingDelete)}
        />

        <ConfirmModal
          open={showCancelConfirm}
          title="Skip to the ledger?"
          message="Your current entry will be cancelled."
          confirmLabel="Yes, skip"
          cancelLabel="Continue entry"
          onCancel={() => setShowCancelConfirm(false)}
          onConfirm={confirmCancelEntry}
        />

        {/* In the demo, Settings opens to look at, with this explanation on top. Closing it leaves Settings open. */}
        <DemoSettingsModal open={demoSettingsOpen} onClose={() => setDemoSettingsOpen(false)} />

        {showSettings && (
          <SettingsScreen
            onClose={() => setShowSettings(false)}
            loggers={activeLoggers}
            archivedLoggers={archivedLoggers}
            onArchiveLedger={archiveLedger}
            onUnarchiveLedger={unarchiveLedger}
            onSetLedgerType={setLedgerType}
            onReplayWalkthrough={replayWalkthrough}
            onOpenDemo={demo ? () => {} : onOpenDemo /* shown but disabled in the demo */}
            onOpenLedgerDownload={() => {
              setDownloadSelection([]); // start with nothing ticked each time
              setShowLedgerDownload(true);
            }}
            onRequestDeleteAccount={() => setShowDeleteAccount(true)}
            onOpenFeedback={openFeedback}
            demo={demo}
            account={demo ? DEMO_ACCOUNT : account}
            onCreateAccount={() => setEmailFlow('create')}
            onSignIn={() => setEmailFlow('signin')}
            onAddEmail={() => setEmailFlow('add')}
            onMakePrimary={(address) => accountApi.makePrimary(address)}
            onRequestRemoveEmail={(address) => setEmailPendingRemove(address)}
            onRequestSignOut={() => setShowSignOutConfirm(true)}
            userCurrency={userCurrency || defaultCurrency}
            onChangeUserCurrency={() => setShowUserCurrencyPicker(true)}
          />
        )}

        <CurrencyPicker
          open={showUserCurrencyPicker}
          value={userCurrency || defaultCurrency}
          title="Default currency"
          intro="New ledgers will start with it. Existing ledgers keep the currency that you have set for each of them."
          onCancel={() => setShowUserCurrencyPicker(false)}
          onSelect={(code) => {
            saveUserCurrency(code);
            setShowUserCurrencyPicker(false);
          }}
        />

        {!demo && (
          <button
            onClick={onOpenDemo}
            className="absolute text-[11px] underline underline-offset-2"
            style={{ bottom: 'calc(8px + env(safe-area-inset-bottom))', left: '50%', transform: 'translateX(-50%)', color: 'rgba(124,136,131,0.55)', fontFamily: 'Manrope', zIndex: 10 }}
          >
            Demo
          </button>
        )}

        {demo && (
          <>
            <button
              onClick={onExitDemo}
              className="fixed text-xs font-semibold underline underline-offset-2 px-3 py-1 rounded-full"
              style={{
                bottom: 'calc(3px + env(safe-area-inset-bottom))',
                left: '50%',
                transform: 'translateX(-50%)',
                color: '#01A99D',
                background: 'rgba(15,18,16,0.9)',
                border: '1px solid rgba(1,169,157,0.3)',
                fontFamily: 'Manrope',
                zIndex: 90,
              }}
            >
              Exit Demo
            </button>
            {demoToast.message && activeTip !== 'ledger' && (
              <Toast bullets={[demoToast.message]} accent={[DEMO_NOTICE]} leaving={demoToast.leaving} />
            )}
          </>
        )}

        {(screen === 4 || screen === 5) && !showSettings && (
          <button
            onClick={backToTop}
            className="fixed flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold shadow-xl"
            style={{
              bottom: 'calc(16px + env(safe-area-inset-bottom))',
              // Bottom-right of the app column (max-w-sm = 384px), or of the screen on phones.
              right: 'max(16px, calc(50% - 176px))',
              background: '#171C19',
              border: '1px solid rgba(245,243,238,0.15)',
              color: '#F5F3EE',
              fontFamily: 'Manrope',
              zIndex: 40,
            }}
          >
            <ArrowUp size={14} color="#01A99D" strokeWidth={3} /> Back to top
          </button>
        )}

        {activeTip && !(demo && demoToast.message && activeTip !== 'ledger') && (
          <Toast
            bullets={demo && activeTip === 'ledger' ? [...TIPS.ledger, DEMO_NOTICE] : TIPS[activeTip]}
            accent={[DEMO_NOTICE]}
            onDismiss={() => setActiveTip(null)}
            withClose
            label="Dismiss tip"
            zIndex={45}
          />
        )}

        <Walkthrough
          open={showWalkthrough}
          step={walkthroughStep}
          setStep={setWalkthroughStep}
          onDismiss={dismissWalkthrough}
        />

        <FirstLedgerSetup open={loaded && setupPending && !showWalkthrough} initialCurrency={userCurrency || defaultCurrency} onDone={finishSetup} />

        <EmailCodeModal
          key={emailFlow || 'none'}
          open={!!emailFlow}
          onCancel={() => setEmailFlow(null)}
          {...(emailFlow === 'create'
            ? {
                heading: 'Create an account',
                intro: 'Enter your email. A code will be sent to it.',
                validateEmail: (address) => (accountApi.emailInUse(address) ? 'That email is already linked to an account. Sign in with it instead.' : null),
                onVerified: createAccount,
              }
            : emailFlow === 'signin'
            ? {
                heading: 'Sign in',
                intro: 'Use any email that is linked to your account. The ledgers you’re using now will stay on this device, and you’ll see them again when you sign out.',
                neutral: true,
                canReceiveCode: accountApi.emailInUse,
                hint: accountApi.linkedHints.length ? `Linked: ${accountApi.linkedHints.join(', ')}` : null,
                onVerified: accountApi.signIn, // the app reloads with the account's ledgers
              }
            : {
                heading: 'Add another email',
                intro: 'Link another email that you can sign in with if you lose access to the other ones.',
                validateEmail: (address) => (accountApi && accountApi.emailInUse(address) ? 'That email is already linked to an account.' : null),
                onVerified: addEmail,
              })}
        />

        <ConfirmModal
          open={!!emailPendingRemove}
          title={`Remove ${emailPendingRemove || ''}?`}
          message="You will not be able to sign in with this email anymore (unless you link it again later)."
          confirmLabel="Remove"
          onCancel={() => setEmailPendingRemove(null)}
          onConfirm={removeEmail}
        />

        <ConfirmModal
          open={showSignOutConfirm}
          title="Are you sure?"
          message="You will be able to access your ledgers again when you sign in with any of your linked emails."
          confirmLabel="Sign out"
          onCancel={() => setShowSignOutConfirm(false)}
          onConfirm={signOut}
        />

        <ConfirmModal
          open={showDeleteAccount}
          title="Delete your account?"
          message="This permanently deletes every ledger in this account (including archived ones), everything in them and your linked emails. Consider downloading your ledgers first."
          confirmLabel="Delete everything"
          cancelLabel="Go back"
          confirmDanger
          onCancel={() => setShowDeleteAccount(false)}
          onConfirm={confirmDeleteAccount}
        />

        {showLedgerDownload && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.6)' }} onClick={() => setShowLedgerDownload(false)}>
            <div className="w-full max-w-xs rounded-2xl p-5" style={{ background: '#171C19', border: '1px solid rgba(245,243,238,0.1)' }} onClick={(e) => e.stopPropagation()}>
              <p className="text-sm font-semibold mb-1" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>Download ledgers</p>
              <p className="text-xs mb-3" style={{ color: '#7C8883', fontFamily: 'Manrope' }}>
                Choose one or more ledgers. Their entries download together as one spreadsheet.
              </p>
              {(() => {
                const allSelected = loggers.length > 0 && loggers.every((l) => downloadSelection.includes(l.id));
                const box = (on) => (
                  <span
                    aria-hidden="true"
                    className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                    style={{ background: on ? '#01A99D' : 'transparent', border: `1.5px solid ${on ? '#01A99D' : 'rgba(245,243,238,0.25)'}` }}
                  >
                    {on && <Check size={11} color="#0F1210" strokeWidth={3.5} />}
                  </span>
                );
                return (
                  <>
                    <button
                      onClick={() => setDownloadSelection(allSelected ? [] : loggers.map((l) => l.id))}
                      role="checkbox"
                      aria-checked={allSelected}
                      className="w-full flex items-center justify-between py-2 pr-[13px] mb-1.5 text-left"
                    >
                      <span className="text-xs font-semibold" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
                        Select all
                      </span>
                      {box(allSelected)}
                    </button>
                    <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto mb-4">
                      {[...activeLoggers, ...archivedLoggers].map((l) => {
                        const on = downloadSelection.includes(l.id);
                        return (
                          <button
                            key={l.id}
                            onClick={() => setDownloadSelection((prev) => (on ? prev.filter((id) => id !== l.id) : [...prev, l.id]))}
                            role="checkbox"
                            aria-checked={on}
                            className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left"
                            style={{
                              background: on ? 'rgba(1,169,157,0.12)' : 'rgba(245,243,238,0.04)',
                              border: `1px solid ${on ? '#01A99D' : 'rgba(245,243,238,0.1)'}`,
                            }}
                          >
                            {/* Long names wrap (breaking long words if they must) instead of pushing the box off screen. */}
                            <span className="flex-1 min-w-0 text-sm break-words" style={{ color: '#F5F3EE', fontFamily: 'Manrope' }}>
                              {l.name}
                              {l.archived && <span style={{ color: '#7C8883' }}> (archived)</span>}
                            </span>
                            {box(on)}
                          </button>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
              <div className="flex gap-2.5">
                <button
                  onClick={() => setShowLedgerDownload(false)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                  style={{ background: 'rgba(245,243,238,0.06)', color: '#F5F3EE', fontFamily: 'Manrope' }}
                >
                  Cancel
                </button>
                <button
                  onClick={() => downloadLedgersCsv(loggers.filter((l) => downloadSelection.includes(l.id)))}
                  disabled={!downloadSelection.length}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
                  style={{ background: '#01A99D', color: '#0F1210', fontFamily: 'Manrope' }}
                >
                  <Download size={14} /> Download{downloadSelection.length ? ` (${downloadSelection.length})` : ''}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KeyBtn({ label, onPress, icon, children, muted, small, full }) {
  return (
    <button
      onClick={onPress}
      className="rounded-2xl flex items-center justify-center active:scale-95 transition-transform mono-num"
      style={{
        height: full ? '3.5rem' : '3.5rem',
        width: '100%',
        background: muted ? 'rgba(245,243,238,0.04)' : 'rgba(245,243,238,0.07)',
        color: muted ? '#7C8883' : '#F5F3EE',
        fontSize: small ? '0.95rem' : '1.15rem',
        fontWeight: 600,
      }}
    >
      {icon ? children : label}
    </button>
  );
}

// App-wide styles.
const GLOBAL_STYLES = `
  .mono-num { font-family: 'Space Mono', monospace; }
  .item-search::placeholder, .feedback-input::placeholder, .app-input::placeholder { color: #7C8883; opacity: 1; }
  .item-search::placeholder { font-size: 13px; } /* as tall as the search icon beside it */
  .feedback-input::placeholder { font-size: 12px; } /* the demo note has to fit in the box at 320px */
  .item-search:placeholder-shown { text-overflow: ellipsis; }
  * { -webkit-tap-highlight-color: transparent; }
  @keyframes tipIn { from { opacity: 0; margin-top: -8px; } to { opacity: 1; margin-top: 0; } }
  .tip-toast { animation: tipIn 0.25s ease-out; }
  @keyframes tipOut { from { opacity: 1; margin-top: 0; } to { opacity: 0; margin-top: -8px; } }
  .tip-toast.leaving { animation: tipOut 0.25s ease-in forwards; pointer-events: none; }
`;

// Several accounts can live on one device (prototype), and the app also works signed out. Each account keeps
// its ledgers under its own key prefix, and so do the signed-out ledgers (guestPrefix). Creating an account
// hands it the signed-out ledgers by taking over their prefix; signed-out use then gets a new, empty one.
// The first prefix on a device is '' (none), so people who used the app before accounts existed keep their entries.
const makeAccountStorage = (prefix) =>
  !prefix
    ? window.storage
    : {
        get: (key, shared) => window.storage.get(prefix + key, shared),
        set: (key, value, shared) => window.storage.set(prefix + key, value, shared),
        delete: (key, shared) => window.storage.delete(prefix + key, shared),
      };

export default function Ledgerly() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [accounts, setAccounts] = useState([]); // [{ id, prefix, emails: [{ address, primary, addedAt }] }]
  const [sessionId, setSessionId] = useState(null); // id of the signed-in account
  const [guestPrefix, setGuestPrefix] = useState(''); // where the signed-out ledgers are kept

  // Sets up an empty space for signed-out use. Whoever gets one has used the app already, so it skips the intro.
  const newGuestSpace = () => {
    const next = `guest-${Date.now()}:`;
    setGuestPrefix(next);
    window.storage.set('ledgerly-guest-prefix', next, false).catch(() => {});
    makeAccountStorage(next).set('ledgerly-seen-walkthrough', 'true', false).catch(() => {});
  };

  useEffect(() => {
    (async () => {
      let savedAccounts = [];
      try {
        const res = await window.storage.get('ledgerly-accounts', false);
        const parsed = res && res.value ? JSON.parse(res.value) : [];
        if (Array.isArray(parsed)) savedAccounts = parsed;
      } catch (e) {}
      setAccounts(savedAccounts);
      try {
        const res = await window.storage.get('ledgerly-session', false);
        if (res && res.value) setSessionId(res.value);
      } catch (e) {}
      try {
        const res = await window.storage.get('ledgerly-guest-prefix', false);
        if (res && res.value) setGuestPrefix(res.value);
        // Accounts made before the app worked signed out: the first one owns the '' prefix.
        else if (savedAccounts.some((a) => a.prefix === '')) newGuestSpace();
      } catch (e) {}
      setReady(true);
    })();
  }, []);

  const saveAccounts = (next) => {
    setAccounts(next);
    window.storage.set('ledgerly-accounts', JSON.stringify(next), false).catch(() => {});
  };

  const startSession = (id) => {
    setSessionId(id);
    if (id) window.storage.set('ledgerly-session', id, false).catch(() => {});
    else window.storage.delete('ledgerly-session', false).catch(() => {});
  };

  const activeAccount = accounts.find((a) => a.id === sessionId) || null;
  const prefix = activeAccount ? activeAccount.prefix : guestPrefix;
  const storage = useMemo(() => makeAccountStorage(prefix), [prefix]);

  const emailInUse = (address) => accounts.some((a) => a.emails.some((e) => e.address === address));
  const accountWithEmail = (address) => accounts.find((a) => a.emails.some((e) => e.address === address));

  const createAccount = (address) => {
    const id = 'acct-' + Date.now();
    saveAccounts([...accounts, { id, prefix: guestPrefix, emails: [{ address, primary: true, addedAt: Date.now() }] }]);
    startSession(id);
    newGuestSpace();
  };

  const signIn = (address) => {
    startSession(accountWithEmail(address).id);
  };

  const updateActive = (change) => saveAccounts(accounts.map((a) => (a.id === activeAccount.id ? change(a) : a)));

  const accountApi = {
    account: activeAccount,
    emailInUse,
    linkedHints: accounts.flatMap((a) => a.emails.map((e) => maskEmail(e.address))),
    createAccount,
    signIn,
    addEmail: (address) => updateActive((a) => ({ ...a, emails: [...a.emails, { address, primary: false, addedAt: Date.now() }] })),
    makePrimary: (address) => updateActive((a) => ({ ...a, emails: a.emails.map((e) => ({ ...e, primary: e.address === address })) })),
    removeEmail: (address) => updateActive((a) => ({ ...a, emails: a.emails.filter((e) => e.address !== address) })),
    signOut: () => startSession(null),
    deleteActive: () => {
      const remaining = accounts.filter((a) => a.id !== activeAccount.id);
      saveAccounts(remaining);
      startSession(null);
      if (!remaining.length) {
        // A full fresh start: the intro screens come back.
        makeAccountStorage(guestPrefix).delete('ledgerly-seen-walkthrough', false).catch(() => {});
      }
    },
  };

  if (!ready) return <div style={{ background: '#0A0C0B', minHeight: '100dvh' }} />;

  return (
    <>
      <style>{GLOBAL_STYLES}</style>
      {/* Signing in or out means different ledgers, so the app remounts and loads them fresh. */}
      <LedgerApp key={prefix || 'root'} storage={storage} accountApi={accountApi} onOpenDemo={() => setDemoOpen(true)} />
      {demoOpen && (
        <div
          className="fixed inset-0 overflow-y-auto"
          style={{ background: '#0A0C0B', zIndex: 60 }}
          role="dialog"
          aria-modal="true"
          aria-label="Demo"
        >
          <LedgerApp demo onExitDemo={() => setDemoOpen(false)} />
        </div>
      )}
    </>
  );
}
