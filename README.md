# JSON to CSV

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

An API gives you JSON with objects inside objects and you need a spreadsheet. Flattening that by hand means guessing which keys exist across thousands of records, and one record with an extra field silently shifts every column after it.

https://mr-noor-aldeen.github.io/json2csv/

Going the other way, a CSV export into JSON: [csv2json](https://mr-noor-aldeen.github.io/csv2json/).

## What it does

- Reads an array of objects, a single object, or an object that holds one array (and says which key it used).
- Flattens nested objects into dot columns: `customer.address.city`.
- A list of plain values becomes one cell joined with `; `.
- A list of objects becomes numbered columns: `lines.0.sku`, `lines.1.sku`.
- Builds the column list from every record, so a field that appears once still gets a column, blank elsewhere.
- Delimiter: comma, semicolon, tab or pipe. Nested name separator: anything you type.
- The download is a CSV with a byte order mark, so Excel opens the accents correctly.

## What it refuses to guess

Broken JSON is reported with the parser's own message and nothing is written. A single number or a bare string is refused, because it is not a record. An empty list is reported as empty rather than producing a file with only a header.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-three checks: flattening nested objects, one row per record, blanks for missing fields, the header row, a list of values, an empty list, a list of objects as numbered columns, an object holding one array, a single object, null versus zero, booleans, quoting commas and quotes, semicolon and tab delimiters, a custom separator, broken JSON, empty input, a bare number, an empty list, precision of large and small numbers, deep nesting, and a field present in only one record.
