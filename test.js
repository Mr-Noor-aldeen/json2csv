/* Run with: node test.js */
const assert = require('assert');
const J = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

const ORDERS = JSON.stringify([
  { id: 1, customer: { name: 'Ana', city: 'Lisbon' }, total: 1240.5, tags: ['vip', 'repeat'] },
  { id: 2, customer: { name: 'Ben', city: 'Berlin' }, total: 980, tags: [] },
  { id: 3, customer: { name: 'Cara', address: { city: 'Milan', zip: '20121' } }, total: 500 }
]);

test('flattens nested objects into dot columns', () => {
  const out = J.jsonToCsv(ORDERS);
  assert.strictEqual(out.error, null);
  assert.deepStrictEqual(out.columns, [
    'id', 'customer.name', 'customer.city', 'total', 'tags', 'customer.address.city', 'customer.address.zip'
  ]);
});

test('writes one row per record with blanks where a field is missing', () => {
  const out = J.jsonToCsv(ORDERS);
  assert.strictEqual(out.rowCount, 3);
  const rows = out.rows;
  assert.deepStrictEqual(rows[1], ['1', 'Ana', 'Lisbon', '1240.5', 'vip; repeat', '', '']);
  assert.deepStrictEqual(rows[2], ['2', 'Ben', 'Berlin', '980', '', '', '']);
});

test('the header row comes first in the csv', () => {
  const out = J.jsonToCsv(ORDERS);
  assert.strictEqual(out.csv.split('\n')[0], 'id,customer.name,customer.city,total,tags,customer.address.city,customer.address.zip');
});

test('a list of plain values becomes one cell, joined', () => {
  const out = J.jsonToCsv(JSON.stringify([{ name: 'x', tags: ['a', 'b', 'c'] }]));
  assert.strictEqual(out.rows[1][1], 'a; b; c');
});

test('an empty list becomes an empty cell, not "undefined"', () => {
  const out = J.jsonToCsv(JSON.stringify([{ name: 'x', tags: [] }]));
  assert.strictEqual(out.rows[1][1], '');
});

test('a list of objects becomes numbered columns', () => {
  const out = J.jsonToCsv(JSON.stringify([{ id: 1, lines: [{ sku: 'a', qty: 2 }, { sku: 'b', qty: 1 }] }]));
  assert.deepStrictEqual(out.columns, ['id', 'lines.0.sku', 'lines.0.qty', 'lines.1.sku', 'lines.1.qty']);
  assert.deepStrictEqual(out.rows[1], ['1', 'a', '2', 'b', '1']);
});

test('finds the records inside an object that holds one list', () => {
  const out = J.jsonToCsv(JSON.stringify({ meta: 'x', data: [{ a: 1 }, { a: 2 }] }));
  assert.strictEqual(out.rowCount, 2);
  assert.ok(/data/.test(out.note));
});

test('a single object becomes a single row', () => {
  const out = J.jsonToCsv(JSON.stringify({ a: 1, b: { c: 2 } }));
  assert.strictEqual(out.rowCount, 1);
  assert.deepStrictEqual(out.columns, ['a', 'b.c']);
});

test('null becomes an empty cell and zero stays zero', () => {
  const out = J.jsonToCsv(JSON.stringify([{ a: null, c: 0 }]));
  assert.deepStrictEqual(out.rows[1], ['', '0']);
});

test('booleans keep their words', () => {
  const out = J.jsonToCsv(JSON.stringify([{ paid: true, refunded: false }]));
  assert.deepStrictEqual(out.rows[1], ['true', 'false']);
});

test('commas and quotes are quoted properly', () => {
  const out = J.jsonToCsv(JSON.stringify([{ note: 'said "hi", then left' }]));
  assert.strictEqual(out.csv.split('\n')[1], '"said ""hi"", then left"');
});

test('a semicolon delimiter can be chosen', () => {
  const out = J.jsonToCsv(JSON.stringify([{ a: 1, b: 2 }]), { delimiter: ';' });
  assert.strictEqual(out.csv, 'a;b\n1;2');
});

test('a tab delimiter can be chosen', () => {
  const out = J.jsonToCsv(JSON.stringify([{ a: 1, b: 2 }]), { delimiter: '\t' });
  assert.strictEqual(out.csv, 'a\tb\n1\t2');
});

test('the flatten separator can be changed', () => {
  const out = J.jsonToCsv(JSON.stringify([{ a: { b: 1 } }]), { separator: '_' });
  assert.deepStrictEqual(out.columns, ['a_b']);
});

test('broken JSON is reported, not guessed at', () => {
  const out = J.jsonToCsv('{"a": 1,}');
  assert.ok(out.error && /not valid JSON/.test(out.error));
  assert.strictEqual(out.rowCount, 0);
});

test('empty input says so', () => {
  const out = J.jsonToCsv('   ');
  assert.ok(out.error);
});

test('a single number is refused, because it is not a record', () => {
  const out = J.jsonToCsv('42');
  assert.ok(out.error && /single value/.test(out.error));
});

test('an empty list is reported rather than producing a bare header', () => {
  const out = J.jsonToCsv('[]');
  assert.ok(out.error && /empty/.test(out.error));
});

test('numbers keep full precision as text', () => {
  const out = J.jsonToCsv(JSON.stringify([{ big: 1234567890123, small: 0.000001 }]));
  assert.deepStrictEqual(out.rows[1], ['1234567890123', '0.000001']);
});

test('deep nesting is flattened all the way down', () => {
  const out = J.jsonToCsv(JSON.stringify([{ a: { b: { c: { d: 'deep' } } } }]));
  assert.deepStrictEqual(out.columns, ['a.b.c.d']);
  assert.deepStrictEqual(out.rows[1], ['deep']);
});

test('a field that is only sometimes present still gets a column', () => {
  const out = J.jsonToCsv(JSON.stringify([{ a: 1 }, { a: 2, extra: 'x' }]));
  assert.deepStrictEqual(out.columns, ['a', 'extra']);
  assert.deepStrictEqual(out.rows[1], ['1', '']);
  assert.deepStrictEqual(out.rows[2], ['2', 'x']);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = J.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = J.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
