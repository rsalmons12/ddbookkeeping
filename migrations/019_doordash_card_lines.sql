-- The owner's bank prints DoorDash orders with only its own wording:
-- "DBCRD PUR AP, AUT 120525 VISA DDA PUR AP" or "DBCRD PMT AP, AUT 103025 VISA DDA PUR AP".
-- In business books these are Supplies. Only lines Ledger filed by itself move; big ones stay in Large items.
UPDATE transactions t SET category = 'Supplies', source = 'auto', guess = NULL
FROM books b
WHERE b.id = t.book_id AND b.kind = 'business' AND t.source = 'auto' AND t.amount < 0
  AND t.category IN ('Uncategorized', 'Checks & payments to review')
  AND t.description ~* '\mdbcrd\s+(pur|pmt)\M'
  AND t.description ~* '^(dbcrd|pur|pmt|ap|aut|visa|dda|pos|debit|[0-9]+|[\s,.*#/-])+$'
  AND EXISTS (SELECT 1 FROM categories c WHERE c.book_id = t.book_id AND c.name = 'Supplies');
