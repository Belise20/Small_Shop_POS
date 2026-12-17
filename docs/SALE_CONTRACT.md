# Contract first: complete a sale

## Request

`POST /api/sales/`

Headers: `Authorization: Bearer <Supabase access token>`, `Content-Type: application/json`

```json
{
  "items": [
    { "product_id": 12, "qty": 2 },
    { "product_id": 4, "qty": 1 }
  ]
}
```

The client does **not** send price, total, or cashier id. Django derives the cashier from the verified token and prices from the locked product rows.

## Success — 201 Created

```json
{
  "id": 48,
  "total": "29.50",
  "cashier_id": "7d7a74f5-540a-44a7-a27c-86e8ab751de4",
  "created_at": "2026-12-16T12:30:00Z",
  "items": [
    {
      "product_id": 12,
      "name": "Example product",
      "qty": 2,
      "unit_price": "12.50",
      "subtotal": "25.00"
    }
  ]
}
```

## Failure contract

- **400 Bad Request:** malformed cart, non-positive quantity, or insufficient stock. Body: `{"error":"..."}`.
- **401 Unauthorized:** token missing, invalid, or expired.
- **403 Forbidden:** the signed-in role cannot perform the requested action.
- **404 Not Found:** a requested product or sale does not exist (or is not visible to this cashier).

The sale row, receipt lines, and stock decrements commit together or not at all. The client clears its cart and displays the receipt only after a 201 response.

## Mock-first comparison

| Before connecting the API | Live version |
|---|---|
| Cart displays a locally estimated total from product cards. | The estimate is informational only; the database price and server-computed total are authoritative. |
| A checkout can be treated as a local success. | The cart stays in place on error and clears only after the API returns 201. |
| Stock is static sample data. | Inventory is fetched from Django and refreshed after checkout. |
| Receipt lines are assembled in the browser. | Django returns saved receipt lines and the final total. |
